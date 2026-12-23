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

    /* chart */
    const inPlan=list.filter(x=>x.dn>=0&&x.dn<=59);
    const W=440,H=210,L=30,R=52,T=14,B=26;
    let hi=s+0.4, lo=end.lo-0.4;
    inPlan.forEach(x=>{hi=Math.max(hi,x.kg+0.3);lo=Math.min(lo,x.kg-0.3);});
    const yMax=Math.ceil(hi), yMin=Math.floor(lo);
    const yStep=(yMax-yMin)>10?2:1;
    const x=n=>L+(W-L-R)*n/8, y=v=>T+(H-T-B)*(yMax-v)/(yMax-yMin);
    let g='';
    for(let v=yMin;v<=yMax;v+=yStep){g+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L-7}" y="${y(v)+4}" text-anchor="end">${v}</text>`;}
    for(let n=0;n<=8;n+=2){g+=`<text x="${x(n)}" y="${H-6}" text-anchor="middle">${n===0?'Start':'Week '+n}</text>`;}
    const top=Array.from({length:9},(_,n)=>`${x(n)},${y(checkpoint(s,n).hi)}`).join(' ');
    const bot=Array.from({length:9},(_,n)=>`${x(8-n)},${y(checkpoint(s,8-n).lo)}`).join(' ');
    const mid=Array.from({length:9},(_,n)=>`${x(n)},${y(checkpoint(s,n).mid)}`).join(' ');
    g+=`<polygon points="${top} ${bot}" fill="var(--blue)" opacity=".35"/><polyline points="${mid}" fill="none" stroke="var(--coral)" stroke-width="4" stroke-linecap="square"/>`;
    if(weekNo>=1&&left>=0)g+=`<line x1="${x(weekNo)}" x2="${x(weekNo)}" y1="${T}" y2="${H-B}" stroke="var(--blue)" stroke-width="1" stroke-dasharray="2 4"/>`;
    g+=`<circle cx="${x(0)}" cy="${y(s)}" r="4" fill="var(--blue)"/><text class="lbl" x="${x(0)+8}" y="${y(s)-8}">${r1(s)}</text>`;
    g+=`<rect x="${x(8)-6}" y="${y(end.mid)-6}" width="12" height="12" fill="var(--coral)"/><text class="lbl" x="${x(8)+9}" y="${y(end.mid)+5}">${r1(end.mid)}</text>`;
    inPlan.forEach(p=>{const xf=Math.max(0,Math.min(8,(p.dn-3)/7));
      g+=`<circle cx="${x(xf).toFixed(1)}" cy="${y(p.kg).toFixed(1)}" r="3" fill="var(--blue)" stroke="var(--navy)" stroke-width="1"/>`;});
    for(let n=1;n<=8;n++){const a=stats[n];if(a)g+=`<rect x="${x(n)-5}" y="${(y(a.avg)-5).toFixed(1)}" width="10" height="10" fill="var(--ink)" stroke="var(--navy)" stroke-width="1.5"/>`;}
    const have=inPlan.length?`, with ${plural(inPlan.length)} logged`:'';
    $('#chart').innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Target weekly average weight, from ${r1(s)} kg at the start to between ${r1(end.lo)} and ${r1(end.hi)} kg in week 8${have}">${g}</svg>`;

    /* full list, newest first */
    $('#w-list').innerHTML=list.length
      ? list.slice().reverse().map(x=>`<div class="w-row"><span>${isoNice(x.iso)}</span><b class="cd">${r1(x.kg)} kg</b><button type="button" class="w-del" data-del="${x.iso}" aria-label="Delete the weigh-in of ${isoNice(x.iso)}">Delete</button></div>`).join('')
      : '<p class="quiet">Nothing saved yet.</p>';
  }
  startIn.addEventListener('input',()=>{const v=parseFloat(startIn.value);if(v>=60&&v<=120)store.set('cut.start',String(v));drawProgress();});

  const wDate=$('#w-date'), wKg=$('#w-kg');
  wDate.value=todayIso;wDate.max=todayIso;
  function fillKg(){const v=weights[wDate.value];wKg.value=(v>=40&&v<=200)?r1(v):'';}
  wDate.addEventListener('change',fillKg);
  function saveWeighIn(){
    const d=wDate.value, v=parseFloat(String(wKg.value).replace(',','.'));
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d)){wDate.focus();return;}
    if(!(v>=40&&v<=200)){wKg.focus();$('#w-sum').innerHTML='Enter a weight between 40 and 200 kg.';return;}
    weights[d]=Math.round(v*10)/10;saveWeights();wKg.blur();drawProgress();
  }
  $('#w-save').addEventListener('click',saveWeighIn);
  wKg.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();saveWeighIn();}});
  $('#w-list').addEventListener('click',e=>{
    const b=e.target.closest('button[data-del]');if(!b)return;
    const k=b.dataset.del;
    if(!confirm('Delete the weigh-in of '+isoNice(k)+'?'))return;
    delete weights[k];saveWeights();fillKg();drawProgress();
  });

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
