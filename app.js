(function(){
  const $=s=>document.querySelector(s);
  const fmt=n=>Math.round(n).toLocaleString('en-GB');
  const r1=n=>(Math.round(n*10)/10).toFixed(1);
  const store={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:v;}catch(e){return d;}},set(k,v){try{localStorage.setItem(k,v);}catch(e){}}};
  const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DAY=864e5;
  const pad=n=>String(n).padStart(2,'0');

  /* ---- dates (date-only maths in UTC to dodge clock changes) ---- */
  const now=new Date();
  const today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
  const todayIso=now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate());
  const startD=Date.UTC(...START), flyD=Date.UTC(...FLY);
  const dayNoOf=ts=>Math.round((ts-startD)/DAY);
  const dayNo=dayNoOf(today), left=Math.round((flyD-today)/DAY);
  const dow=(now.getDay()+6)%7;
  const monday=today-dow*DAY;
  const weekOf=dn=>dn<4?0:Math.min(8,Math.floor((dn-4)/7)+1);
  const weekNo=weekOf(dayNo);
  const phaseOf=dn=>PHASES.find(p=>dn>=p.from&&dn<=p.to)||(dn<0?PHASES[0]:PHASES[3]);

  /* the installed app can stay open for days: start fresh when the date has moved on */
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState!=='visible')return;
    const n=new Date();
    if(n.getFullYear()+'-'+pad(n.getMonth()+1)+'-'+pad(n.getDate())!==todayIso)location.reload();
  });

  /* ---- header ---- */
  if(left>1){$('#cd-n').textContent=left;}
  else if(left===1){$('#cd-n').textContent='1';$('#cd-unit').textContent='day to Thailand';$('#cd-sub').textContent='You fly tomorrow';}
  else if(left===0){$('#cd-n').textContent='0';$('#cd-unit').textContent='Fly day';$('#cd-sub').textContent='You did the work';}
  else {$('#cd-n').textContent='0';$('#cd-unit').textContent='You made it';$('#cd-sub').textContent='Hold about 2,600 kcal';}
  if(dayNo<0){$('#st-week').textContent='Starts '+(dayNo===-1?'tomorrow':'soon');$('#st-week-sub').textContent='Thu 17 Dec';}
  else if(left<0){$('#st-week').textContent='Complete';$('#st-week-sub').textContent='Eight weeks done';}
  else if(weekNo===0){$('#st-week').textContent='Kick-off';$('#st-week-sub').textContent='Day '+(dayNo+1)+' of 4';}
  else {$('#st-week').textContent='Week '+weekNo;$('#st-week-sub').textContent='of 8';}
  const frac=Math.max(0,Math.min(1,(dayNo+1)/60));
  requestAnimationFrame(()=>requestAnimationFrame(()=>{$('#rail').style.width=(frac*100)+'%';}));

  /* ---- state ---- */
  const MODES=['office','gym','rest'];
  const LABEL={office:'Office, lift at lunch',gym:'Gym',rest:'Rest, incline walk'};
  const state={sel:dow, gymTime:store.get('cut.mode','pm')==='am'?'am':'pm', open:null, dinners:{}, modes:{}, bf:{}};
  WEEK.forEach((w,i)=>{
    const v=store.get('cut.dinner.'+i,'');state.dinners[i]=DINNERS[v]?v:w.dinner;
    const m=store.get('cut.type.'+i,'');state.modes[i]=MODES.includes(m)?m:w.mode;
    state.bf[i]=store.get('cut.bf.'+i,'')==='shake'?'shake':'bowl';
  });

  const dateOf=i=>new Date(monday+i*DAY);
  function flagsOf(i){
    const d=dateOf(i), y=d.getUTCFullYear(), m=d.getUTCMonth()+1, dd=d.getUTCDate(), dn=dayNoOf(d.getTime());
    return {dn, before:dn<0, after:dn>59,
      maint:(y===2026&&m===12&&(dd===25||dd===31)),
      topup:(y===2027&&m===2&&(dd===12||dd===13)),
      fly:(y===2027&&m===2&&dd===14)};
  }
  function dinnerFor(i){const f=flagsOf(i);let d=state.dinners[i];if(f.topup&&d==='flex')d='chickpot';return d;}

  /* One place that works out a day: its slots, the items in each, and the totals. */
  function dayCalc(i){
    const f=flagsOf(i), mode=state.modes[i];
    const type=(mode==='rest'&&!f.topup)?'R':'T';
    const din=dinnerFor(i);
    const slots=SLOTS[mode==='gym'?'gym_'+state.gymTime:mode];
    const rows=slots.map(s=>{
      if(s.gym) return {s};
      const items=((s.key==='breakfast'&&state.bf[i]==='shake')?MEALS.shake[type]:slotItems(s,type,din)).map(x=>x.slice());
      if(f.topup){
        items.forEach(x=>{
          if(s.key==='breakfast'&&x[0]==='oats')x[1]=100;
          if(s.key==='lunch'&&x[0]==='rice')x[1]=125;
          if(x[0]==='banana')x[1]=240;
        });
        if(s.key==='pudding'&&mode==='rest')items.push(['banana',240]);
      }
      const t=sum(items);
      if(s.key==='dinner'&&DINNERS[din].fixed)Object.assign(t,DINNERS[din].fixed);
      return {s,items,t};
    });
    const tot={k:0,p:0,c:0,f:0};
    rows.forEach(r=>{if(r.t){tot.k+=r.t.k;tot.p+=r.t.p;tot.c+=r.t.c;tot.f+=r.t.f;}});
    return {f,mode,type,din,rows,tot};
  }

  /* ---- formatting ---- */
  function short(id,g){
    const f=FOODS[id];
    if(id==='wrap'){const n=Math.round(g/62);return n+(n>1?' wraps':' wrap');}
    if(id==='pudding')return '1 protein pudding';
    if(id==='banana'){const n=Math.round(g/120);return n>1?n+' bananas':'1 banana';}
    if(id==='salmon')return '1 salmon fillet';
    if(id==='milk')return g+' ml semi-skimmed milk';
    return (id==='rice'?Math.floor(g):g)+' g '+f.s;
  }
  function qty(id,g){
    const f=FOODS[id];
    if(f.unit){const n=Math.round(g/f.unit*10)/10;return n+' '+(n>1?f.us:f.u1);}
    return (id==='rice'?Math.floor(g):g)+(id==='milk'?' ml':' g');
  }
  function subline(id,g){
    if(id==='rice') return (g===62.5?'half a 125 g bag':g===125?'one full 125 g bag':r1(g/125)+' of a 125 g bag')+', about '+Math.round(g*2.5/5)*5+' g cooked';
    if(id==='banana'&&g>120) return 'about '+g+' g peeled';
    return FOODS[id].sub||'';
  }
  const ingRow=([id,g])=>{const f=FOODS[id],m=macro(id,g),sub=subline(id,g);
    return `<div class="ing"><span class="q">${qty(id,g)}</span><span>${f.n}${f.st?`<span class="tag">${f.st}</span>`:''}<em>${fmt(m.k)} kcal, ${fmt(m.p)} g protein${sub?'. '+sub.charAt(0).toUpperCase()+sub.slice(1):''}</em></span></div>`;};

  /* ---- Today ---- */
  function renderStrip(){
    $('#strip').innerHTML=WEEK.map((w,i)=>{const d=dateOf(i), mode=state.modes[i];
      return `<button type="button" data-i="${i}" aria-pressed="${i===state.sel}" class="${mode!=='rest'?'lift':''}${i===dow?' today':''}" aria-label="${w.d} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${LABEL[mode]}"><small>${w.d.slice(0,3)}</small><b>${d.getUTCDate()}</b><i></i></button>`;}).join('');
  }
  function renderDay(){
    const i=state.sel, w=WEEK[i], c=dayCalc(i), f=c.f, type=c.type, mode=c.mode, din=c.din, tot=c.tot;
    const d=dateOf(i), ph=phaseOf(f.dn), wk=weekOf(f.dn), g=TARGET[type];
    const title=mode==='office'?'Office day':mode==='gym'?'Gym day':'Rest day';
    const sub=mode==='office'?'You lift at lunch, one hour at work':mode==='gym'?(state.gymTime==='am'?'You lift before the day starts':'You lift in the evening'):'No weights. Incline walk and steps';
    let note='';
    if(f.fly) note='Fly day. Eat normally, drink water, enjoy it. You did the work.';
    else if(f.after) note='The plan is complete. Hold about 2,600 kcal and keep protein at 180 g.';
    else if(f.before) note='The plan starts on Thursday 17 December. Use today to shop and calibrate your oil spray.';
    else if(f.maint) note='Planned maintenance day. Keep the oats and one protein meal from the menu below, enjoy the rest, and return to the plan at the next meal.';
    else if(f.topup) note='Carb top-up day. The extra oats, the full bag of rice and the second banana are already in the menu below. No flex meal tonight.';

    const nowHM=pad(now.getHours())+':'+pad(now.getMinutes());
    const nextIdx=(i===dow)?c.rows.findIndex(r=>!r.s.gym&&r.s.t>=nowHM):-1;

    const menu=c.rows.map((r,si)=>{
      const s=r.s;
      if(s.gym){
        let label=s.gym;
        if(w.d==='Saturday'&&mode==='gym'&&wk>=3) label+=', then incline walk';
        return `<div class="gym"><span class="t">${s.t}</span><span>${label}</span></div>`;
      }
      const isDin=s.key==='dinner';
      const isBf=s.key==='breakfast', dn=DINNERS[din], m=isDin?dn:(isBf&&state.bf[i]==='shake')?MEALS.shake:MEALS[s.key];
      const items=r.items, t=r.t;
      let name=isDin?((type==='R'&&dn.titleR)?dn.titleR:dn.title):m.title;
      if(s.key==='pudding'&&items.length>1) name='Pudding and bananas';
      let desc;
      if(!items.length) desc='About 900 kcal, built around a protein';
      else if(items.length===1&&items[0][0]==='banana') desc=items[0][1]>120?'Two medium, about 240 g peeled':'One medium, about 120 g peeled';
      else if(items.length===1&&items[0][0]==='pudding') desc='One 200 g pot, 20 g protein';
      else desc=items.map(([id,gg])=>short(id,gg)).join(', ');
      const noteTxt=(type==='R'&&m.noteR)?m.noteR:(mode==='office'&&m.noteOffice)?m.noteOffice:m.note;
      const chips=isDin?`<p>Swap tonight's dinner:</p><div class="chips">${Object.keys(DINNERS).map(k=>`<button type="button" data-dinner="${k}" aria-pressed="${k===din}">${DINNERS[k].short}</button>`).join('')}</div>`:isBf?`<p>Bowl or shake today:</p><div class="chips"><button type="button" data-bf="bowl" aria-pressed="${state.bf[i]!=='shake'}">Oats bowl</button><button type="button" data-bf="shake" aria-pressed="${state.bf[i]==='shake'}">Shake</button></div>`:'';
      return `<details class="dish${si===nextIdx?' next':''}" name="dish" data-key="${s.key}"${state.open===s.key?' open':''}><summary><span class="t">${s.t}</span><span><span class="dish-line"><span class="dish-name">${name}</span><span class="leader"></span><span class="dish-k">${fmt(t.k)}</span></span><span class="dish-desc">${desc}</span></span></summary><div class="more"><div>${items.map(ingRow).join('')}</div><p>${noteTxt}</p>${chips}</div></details>`;
    }).join('');

    const kcalBlock=f.maint
      ? `<b>2,600</b><span>kcal, maintenance day</span>`
      : `<b>${fmt(tot.k)}</b><span>${f.topup?'kcal, top-up day':din==='flex'?'kcal with flex meal':'kcal, target '+fmt(g.k)}</span>`;
    const goal=(f.maint||f.topup)?''
      : `<p class="mline">Daily target: ${g.p} g protein, ${g.c} g carbs, ${g.f} g fat</p>`;
    const switcher=`<div class="inline"><div class="seg" id="modeseg" role="group" aria-label="Type of day">${MODES.map(m=>`<button type="button" data-m="${m}" aria-pressed="${m===mode}">${m==='office'?'Office':m==='gym'?'Gym':'Rest'}</button>`).join('')}</div>${mode==='gym'?`<div class="seg" role="group" aria-label="Gym time"><button type="button" data-g="am" aria-pressed="${state.gymTime==='am'}">Morning</button><button type="button" data-g="pm" aria-pressed="${state.gymTime==='pm'}">Evening</button></div>`:''}</div>`;

    $('#day').innerHTML=
      `<div class="hero"><div class="dayhead"><div><p class="date">${w.d} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}</p><h1>${title}</h1><p class="sub">${sub}</p></div><div class="kcal">${kcalBlock}</div></div>`+
      (f.maint?'':`<div class="mac"><div><b>${fmt(tot.p)}</b><span>g protein</span></div><div><b>${fmt(tot.c)}</b><span>g carbs</span></div><div><b>${fmt(tot.f)}</b><span>g fat</span></div></div>`)+goal+`</div>`+
      (note?`<p class="note">${note}</p>`:'')+
      switcher+
      `<div class="menu">${menu}</div>`+
      `<p class="quiet">${mode==='office'?'In your bag: lunch box, one banana, one protein pudding. ':''}All weights are raw or dry, straight from the packet. Tap a dish for the detail. Every day: weigh in on waking, ${fmt(ph.steps)} steps, 2.5 litres of water, creatine, 7.5 hours in bed.</p>`;
  }
  function renderToday(){renderStrip();renderDay();}
  function renderAll(){renderToday();renderWeek();renderShop();}
  $('#strip').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;state.sel=+b.dataset.i;state.open=null;renderToday();});
  $('#day').addEventListener('click',e=>{
    const d=e.target.closest('button[data-dinner]');
    if(d){state.dinners[state.sel]=d.dataset.dinner;store.set('cut.dinner.'+state.sel,d.dataset.dinner);state.open='dinner';renderAll();return;}
    const bfb=e.target.closest('button[data-bf]');
    if(bfb){state.bf[state.sel]=bfb.dataset.bf;store.set('cut.bf.'+state.sel,bfb.dataset.bf);state.open='breakfast';renderAll();return;}
    const m=e.target.closest('button[data-m]');
    if(m){state.modes[state.sel]=m.dataset.m;store.set('cut.type.'+state.sel,m.dataset.m);state.open=null;renderAll();return;}
    const g=e.target.closest('button[data-g]');
    if(g){state.gymTime=g.dataset.g;store.set('cut.mode',state.gymTime);renderDay();}
  });
  $('#day').addEventListener('toggle',e=>{const el=e.target;if(el.classList&&el.classList.contains('dish')){if(el.open)state.open=el.dataset.key;else if(state.open===el.dataset.key)state.open=null;}},true);

  /* ---- Week ---- */
  function renderWeek(){
    let k=0,p=0;
    $('#weeklist').innerHTML=WEEK.map((w,i)=>{const c=dayCalc(i),dn=DINNERS[c.din];k+=c.tot.k;p+=c.tot.p;
      const title=(c.type==='R'&&dn.titleR)?dn.titleR:dn.title;
      return `<button type="button" class="rowbtn${i===dow?' is-now':''}" data-i="${i}"><span class="a">${w.d}</span><span class="b">${c.f.maint?'about 2,600':fmt(c.tot.k)}</span><span class="c">${LABEL[c.mode]}. Dinner: ${title.toLowerCase()}.</span></button>`;}).join('');
    $('#week-avg').innerHTML=`Across the week your menus average <b>${fmt(k/7)} kcal</b> and <b>${fmt(p/7)} g of protein</b> a day, flex meal included. To change a day, open it and switch between Office, Gym and Rest.`;
  }
  $('#weeklist').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;state.sel=+b.dataset.i;state.open=null;renderToday();go('today');});
  const phNow=phaseOf(dayNo);
  $('#phases').innerHTML=PHASES.map(p=>`<div class="rowstat${p===phNow&&dayNo>=0&&left>=0?' is-now':''}"><span class="a">${p.name}</span><span class="b">${fmt(p.steps)} steps</span><span class="c">${p.dates}. ${p.walks} incline walks a week. ${p.txt}</span></div>`).join('');

  /* ---- Progress: targets and weigh-ins ---- */
  const startIn=$('#start-w');
  const saved=parseFloat(store.get('cut.start','82'));
  if(saved>=60&&saved<=120)startIn.value=saved.toFixed(1);
  const sunday=n=>new Date(startD+(3+7*n)*DAY);
  const dshort=d=>d.getUTCDate()+' '+MONTHS[d.getUTCMonth()].slice(0,3);
  const cpNotes={1:'Christmas Day at maintenance.',2:'New Year’s Eve at maintenance.',3:'Steps rise to 10,000 and the third walk starts.',8:'The carb top-up can add up to a kilo of water.'};

  /* weigh-ins live in one object: {"YYYY-MM-DD": kg} */
  let weights={};
  try{const w=JSON.parse(store.get('cut.weights','{}'));if(w&&typeof w==='object'&&!Array.isArray(w))weights=w;}catch(e){}
  const saveWeights=()=>store.set('cut.weights',JSON.stringify(weights));
  const isoToTs=s=>{const p=s.split('-').map(Number);return Date.UTC(p[0],p[1]-1,p[2]);};
  const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const isoNice=s=>{const d=new Date(isoToTs(s));return WD[d.getUTCDay()]+' '+d.getUTCDate()+' '+MONTHS[d.getUTCMonth()].slice(0,3);};
  /* every valid weigh-in with its plan day number, oldest first */
  function weighIns(){
    return Object.keys(weights).filter(k=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&weights[k]>=40&&weights[k]<=200)
      .sort().map(k=>({iso:k,kg:+weights[k],dn:dayNoOf(isoToTs(k))}));
  }
  /* plan week n covers day numbers 4+7(n-1) to 3+7n */
  function baseIsoOf(){const d=new Date(startD+4*DAY);return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate());}
  function weekStats(list,n){
    if(n<1||n>8)return null;
    const from=4+7*(n-1), to=3+7*n;
    const v=list.filter(x=>x.dn>=from&&x.dn<=to);
    if(!v.length)return null;
    return {avg:v.reduce((a,x)=>a+x.kg,0)/v.length,n:v.length};
  }
  const plural=n=>n===1?'1 weigh-in':n+' weigh-ins';

  function drawProgress(){
    let s=parseFloat(startIn.value);if(!(s>=60&&s<=120))s=82;
    const end=checkpoint(s,8);
    const list=weighIns();
    /* the starting weight is the first reading of week 1 unless that Monday has its own entry */
    const b0=isoToTs(baseIsoOf());
    if(b0<=today&&!list.some(x=>isoToTs(x.iso)===b0)){list.push({iso:baseIsoOf(),kg:s,dn:dayNoOf(b0)});list.sort((x,y)=>x.dn-y.dn);}
    const stats=Array.from({length:9},(_,n)=>weekStats(list,n));
    $('#goal-n').textContent=r1(end.mid);

    /* summary line */
    let sumTxt;
    if(!list.length) sumTxt='No weigh-ins yet. Weigh on waking, after the toilet, before food or drink, and save it here.';
    else if(weekNo>=1&&stats[weekNo]){
      const a=stats[weekNo];
      sumTxt=`Week ${weekNo} average so far: <b>${r1(a.avg)} kg</b> from ${plural(a.n)}.`;
      const prev=stats[weekNo-1];
      if(prev){const d=a.avg-prev.avg;sumTxt+=Math.abs(d)<0.05?' Level with last week.':` That is <b>${r1(Math.abs(d))} kg ${d<0?'down':'up'}</b> on last week's ${r1(prev.avg)} kg.`;}
    }
    else if(weekNo>=1&&left>=0) sumTxt=`No weigh-ins yet in week ${weekNo}. Latest: <b>${r1(list[list.length-1].kg)} kg</b> on ${isoNice(list[list.length-1].iso)}.`;
    else sumTxt=`Latest: <b>${r1(list[list.length-1].kg)} kg</b> on ${isoNice(list[list.length-1].iso)}. Weekly averages start with week 1 on Monday 21 December.`;
    $('#w-sum').innerHTML=sumTxt;

    /* weekly rows */
    $('#cps').innerHTML=Array.from({length:8},(_,i)=>{const n=i+1,c=checkpoint(s,n),mon=new Date(sunday(n).getTime()-6*DAY),a=stats[n];
      return `<div class="rowstat${n===weekNo&&left>=0?' is-now':''}"><span class="a">Week ${n}</span><span class="b">${r1(c.lo)} to ${r1(c.hi)}</span><span class="c">${dshort(mon)} to ${dshort(sunday(n))}. ${cpNotes[n]||''}${a?` <b class="w-avg">Your average: ${r1(a.avg)} kg from ${plural(a.n)}.</b>`:''}</span></div>`;}).join('');

    drawWeight(s);
  }
  startIn.addEventListener('input',()=>{const v=parseFloat(startIn.value);if(v>=60&&v<=120)store.set('cut.start',String(v));drawProgress();});

  /* ---- Weight screen: tiles, chart, calendar, lists ---- */
  const wDate=$('#w-date'), wKg=$('#w-kg');
  const tsIso=t=>{const d=new Date(t);return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate());};
  const baseIso=tsIso(startD+4*DAY);            /* Monday of week 1: the day the starting weight was read */
  const signed=d=>Math.abs(d)<0.05?'0.0':(d<0?'\u2212':'+')+r1(Math.abs(d));
  const chgCls=d=>Math.abs(d)<0.05?'':(d<0?' dn':' up');
  let wChart=null, calY=now.getFullYear(), calM=now.getMonth();
  wDate.value=todayIso;wDate.max=todayIso;

  /* every reading oldest first; the starting weight counts as the first one when its day has no entry */
  function readings(s){
    const list=weighIns().map(x=>({iso:x.iso,kg:x.kg,ts:isoToTs(x.iso),base:false}));
    if(baseIso<=todayIso&&!list.some(x=>x.iso===baseIso)){list.push({iso:baseIso,kg:s,ts:isoToTs(baseIso),base:true});list.sort((a,b)=>a.ts-b.ts);}
    return list;
  }
  function drawWeight(s){
    const all=readings(s), real=all.filter(x=>!x.base);
    const last=all[all.length-1];

    /* tiles */
    let t1='<b>\u2013</b><span>latest, kg</span>', t2='<b>\u2013</b><span>kg since the start</span>', t3='<b>\u2013</b><span>kg a week so far</span>';
    if(real.length){
      const l=real[real.length-1], d=l.kg-s, days=(l.ts-isoToTs(baseIso))/DAY;
      t1=`<b>${r1(l.kg)}</b><span>kg, ${isoNice(l.iso)}</span>`;
      t2=`<b>${signed(d)}</b><span>kg since ${r1(s)} at the start</span>`;
      if(days>=3)t3=`<b>${signed(d/(days/7))}</b><span>kg a week so far</span>`;
    }
    $('#w-tiles').innerHTML=`<div>${t1}</div><div>${t2}</div><div>${t3}</div>`;

    /* chart */
    const pts=all.map(x=>({t:x.iso,v:x.kg,note:x.base?'start':''}));
    const opts={points:pts,unit:'kg',decimals:1,label:'Each weigh-in',
      empty:'Your weigh-ins will draw a line here. Save the first one below.',
      one:'One reading so far. The line appears with the second.'};
    if(pts.length>=4&&window.CutChart){opts.avg=CutChart.rolling(pts,7);opts.avgLabel='7 day average';}
    const host=$('#chart');
    if(window.CutChart){if(wChart)wChart.update(opts);else wChart=CutChart.line(host,opts);}
    else host.innerHTML='<p class="quiet">The chart could not load. Your weigh-ins are safe and listed below.</p>';

    drawCal(all);

    /* week by week: Monday to Sunday, newest first */
    const wk={};
    all.forEach(x=>{const d=new Date(x.ts),m=x.ts-((d.getUTCDay()+6)%7)*DAY;(wk[m]=wk[m]||[]).push(x.kg);});
    const keys=Object.keys(wk).map(Number).sort((a,b)=>a-b);
    const rows=keys.map((m,i)=>{const v=wk[m],avg=v.reduce((a,k)=>a+k,0)/v.length;return {m,avg,n:v.length};});
    rows.forEach((r,i)=>{r.chg=i?r.avg-rows[i-1].avg:null;});
    $('#w-weeks').innerHTML=rows.length
      ? '<div class="w-wk head"><span>Week starting</span><span>Average</span><span class="chg">Change</span></div>'+
        rows.slice().reverse().map(r=>`<div class="w-wk"><span>Mon ${dshort(new Date(r.m))}<small>${r.n===1?'1 reading':r.n+' readings'}</small></span><b>${r1(r.avg)} kg</b><span class="chg${r.chg===null?'':chgCls(r.chg)}">${r.chg===null?'first week':signed(r.chg)+' kg'}</span></div>`).join('')
      : '<p class="quiet">Weekly averages appear once you have saved a weigh-in.</p>';

    /* full list, newest first, each with the change from the reading before it */
    $('#w-list').innerHTML=all.length
      ? all.map((x,i)=>{const d=i?x.kg-all[i-1].kg:null;
          return `<div class="w-row"><span>${isoNice(x.iso)}${x.base?', start':''}</span><b class="cd">${r1(x.kg)} kg</b><span class="chg${d===null?'':chgCls(d)}">${d===null?'':signed(d)}</span>${x.base?'<span></span>':`<button type="button" class="w-del" data-del="${x.iso}" aria-label="Delete the weigh-in of ${isoNice(x.iso)}">Delete</button>`}</div>`;}).reverse().join('')
      : '<p class="quiet">Nothing saved yet.</p>';
  }

  const MONTH_MAX=now.getFullYear()*12+now.getMonth();
  function drawCal(all){
    all=all||readings(parseFloat(startIn.value)||82);
    const by={};all.forEach(x=>{by[x.iso]=x;});
    const first=new Date(Date.UTC(calY,calM,1)), lead=(first.getUTCDay()+6)%7, days=new Date(Date.UTC(calY,calM+1,0)).getUTCDate();
    $('#w-month').textContent=MONTHS[calM]+' '+calY;
    $('#w-next').disabled=calY*12+calM>=MONTH_MAX;
    let h=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<div class="cal-wd">${d}</div>`).join('');
    for(let i=0;i<lead;i++)h+='<div class="cal-pad"></div>';
    for(let d=1;d<=days;d++){
      const iso=calY+'-'+pad(calM+1)+'-'+pad(d), x=by[iso], fut=iso>todayIso;
      const cls='cal-day'+(x?' has':'')+(iso===todayIso?' is-today':'')+(iso===wDate.value?' is-sel':'')+(fut?' is-future':'');
      h+=`<button type="button" class="${cls}" data-iso="${iso}"${fut?' disabled':''} aria-label="${isoNice(iso)}${x?', '+r1(x.kg)+' kg':', no weigh-in'}"${iso===wDate.value?' aria-pressed="true"':''}><span class="d">${d}</span><span class="v">${x?r1(x.kg):''}</span></button>`;
    }
    $('#w-cal').innerHTML=h;
    const sel=wDate.value, v=weights[sel], has=v>=40&&v<=200;
    $('#w-day').innerHTML=/^\d{4}-\d{2}-\d{2}$/.test(sel)
      ? (has?`${isoNice(sel)}: <b>${r1(v)} kg</b> saved. Change it below.`:(by[sel]&&by[sel].base?`${isoNice(sel)}: your starting weight, <b>${r1(by[sel].kg)} kg</b>.`:`${isoNice(sel)}: nothing saved yet.`))
      : '';
    $('#w-delday').hidden=!has;
  }
  function fillKg(){const v=weights[wDate.value];wKg.value=(v>=40&&v<=200)?r1(v):'';}
  function selectDay(iso){
    wDate.value=iso;const p=iso.split('-').map(Number);calY=p[0];calM=p[1]-1;fillKg();drawCal();
  }
  wDate.addEventListener('change',()=>{if(/^\d{4}-\d{2}-\d{2}$/.test(wDate.value))selectDay(wDate.value);});
  $('#w-cal').addEventListener('click',e=>{const b=e.target.closest('button[data-iso]');if(b&&!b.disabled)selectDay(b.dataset.iso);});
  $('#w-prev').addEventListener('click',()=>{calM--;if(calM<0){calM=11;calY--;}drawCal();});
  $('#w-next').addEventListener('click',()=>{if(calY*12+calM>=MONTH_MAX)return;calM++;if(calM>11){calM=0;calY++;}drawCal();});
  function saveWeighIn(){
    const d=wDate.value, v=parseFloat(String(wKg.value).replace(',','.'));
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||d>todayIso){wDate.focus();return;}
    if(!(v>=40&&v<=200)){wKg.focus();$('#w-day').textContent='Enter a weight between 40 and 200 kg.';return;}
    weights[d]=Math.round(v*10)/10;saveWeights();wKg.blur();drawProgress();
  }
  function removeWeighIn(k){
    if(!confirm('Delete the weigh-in of '+isoNice(k)+'?'))return;
    delete weights[k];saveWeights();fillKg();drawProgress();
  }
  $('#w-save').addEventListener('click',saveWeighIn);
  wKg.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();saveWeighIn();}});
  $('#w-delday').addEventListener('click',()=>removeWeighIn(wDate.value));
  $('#w-list').addEventListener('click',e=>{const b=e.target.closest('button[data-del]');if(b)removeWeighIn(b.dataset.del);});

  /* ---- Kitchen ---- */
  const aisles=['','Protein','Carbs','Dairy and snacks','Fruit and veg','Cupboard'];
  function renderShop(){
    const shop={};
    WEEK.forEach((w,i)=>dayCalc(i).rows.forEach(r=>(r.items||[]).forEach(([id,g])=>{shop[id]=(shop[id]||0)+g;})));
    let last=0, sh='';
    Object.keys(shop).sort((a,b)=>FOODS[a].aisle-FOODS[b].aisle).forEach(id=>{
      const f=FOODS[id], g=shop[id];
      if(f.aisle!==last){last=f.aisle;sh+=`<p class="group">${aisles[last]}</p>`;}
      let amount;
      if(f.unit){const n=Math.round(g/f.unit);amount=n+(id==='banana'?'':' '+(n>1?f.us:f.u1));}
      else if(id==='milk')amount=Math.round(g)+' ml';
      else amount=(g>=1000?String(Math.round(g/10)/100)+' kg':Math.round(g)+' g')+(f.st?' '+f.st:'');
      sh+=`<div class="rowstat" style="border-top:1px solid var(--line)"><span class="a">${f.n}</span><span class="b">${amount}</span><span class="c">${f.shop}</span></div>`;
    });
    $('#shoplist').innerHTML=sh;
  }
  $('#kseg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
    document.querySelectorAll('#kseg button').forEach(x=>x.setAttribute('aria-pressed',x===b));
    ['shop','prep','measure','swaps'].forEach(k=>{$('#k-'+k).hidden=(k!==b.dataset.k);});
    $('#screens').scrollTop=0;});

  /* ---- tabs, routed on a plain hash ---- */
  const TABS=['today','week','gym','progress','kitchen','guide'];
  function show(tab){
    TABS.forEach(t=>{$('#s-'+t).hidden=(t!==tab);});
    document.querySelectorAll('#tabs button').forEach(b=>{if(b.dataset.tab===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    $('#screens').scrollTop=0;
  }
  function go(tab){if(location.hash!=='#'+tab){try{location.hash=tab;}catch(e){}}show(tab);}
  $('#tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b)go(b.dataset.tab);});
  window.addEventListener('hashchange',()=>{const t=location.hash.slice(1);if(TABS.includes(t))show(t);});

  /* if the tab labels do not fit (web font missing), shrink them */
  function fitTabs(){const t=$('#tabs');t.classList.remove('tight');if([...t.children].some(b=>b.scrollWidth>b.clientWidth))t.classList.add('tight');}
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fitTabs);
  window.addEventListener('resize',fitTabs);
  renderAll();fillKg();drawProgress();fitTabs();
  const h0=location.hash.slice(1);show(TABS.includes(h0)?h0:'today');
})();
