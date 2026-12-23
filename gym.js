/* Gym log, history and per-exercise progress, plus the backup tools in the Guide.
   Self-contained: renders into #s-gym and #data-tools and does nothing if both are missing.
   Storage: cut.gym.sets  [{id,d:'YYYY-MM-DD',ex,kg,reps,t}]   cut.gym.custom  [names]   cut.gym.lastex  name */
(function(){
  'use strict';
  const gymEl=document.getElementById('s-gym');
  const toolsEl=document.getElementById('data-tools');
  if(!gymEl&&!toolsEl)return;

  /* ---------- helpers ---------- */
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pad=n=>String(n).padStart(2,'0');
  const raw={
    get(k){try{return localStorage.getItem(k);}catch(e){return null;}},
    set(k,v){try{localStorage.setItem(k,v);return true;}catch(e){return false;}}
  };
  const json={
    get(k,d){const v=raw.get(k);if(v===null)return d;try{return JSON.parse(v);}catch(e){return d;}},
    set(k,v){return raw.set(k,JSON.stringify(v));}
  };
  const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const DOWL=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const todayIso=()=>iso(new Date());
  const parse=s=>{const p=String(s).split('-');return new Date(+p[0],+p[1]-1,+p[2]);};
  const validIso=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(parse(s).getTime());
  const yearTail=d=>d.getFullYear()===new Date().getFullYear()?'':' '+d.getFullYear();
  const dShort=s=>{const d=parse(s);return DOW[d.getDay()]+' '+d.getDate()+' '+MON[d.getMonth()].slice(0,3)+yearTail(d);};
  const dLong=s=>{const d=parse(s);return DOWL[d.getDay()]+' '+d.getDate()+' '+MON[d.getMonth()]+yearTail(d);};
  const dTiny=s=>{const d=parse(s);return d.getDate()+' '+MON[d.getMonth()].slice(0,3);};
  const num=n=>String(Math.round(n*100)/100);
  const half=n=>String(Math.round(n*2)/2);                 /* estimates shown to the nearest half kilo */
  const kgTxt=kg=>kg>0?num(kg)+' kg':'Bodyweight';
  const e1rm=(kg,reps)=>reps<=1?kg:kg*(1+reps/30);        /* Epley */
  const plural=(n,w)=>n+' '+w+(n===1?'':'s');

  const PRESETS=[
    ['Chest',['Bench press','Incline bench press','Incline dumbbell press','Dumbbell press','Chest fly','Dips']],
    ['Back',['Lat pulldown','Pull-up','Seated row','Barbell row','Dumbbell row','Deadlift']],
    ['Shoulders',['Overhead press','Dumbbell shoulder press','Lateral raise','Rear delt fly','Face pull']],
    ['Arms',['Barbell curl','Dumbbell curl','Hammer curl','Triceps pushdown','Skull crusher','Overhead triceps extension']],
    ['Legs',['Squat','Leg press','Romanian deadlift','Leg extension','Leg curl','Hip thrust','Calf raise']],
    ['Core',['Cable crunch','Hanging leg raise','Ab machine']]
  ];
  const PRESET_NAMES=PRESETS.reduce((a,g)=>a.concat(g[1]),[]);
  const NEW='__new__';

  /* ---------- data ---------- */
  function loadSets(){
    const v=json.get('cut.gym.sets',[]);
    if(!Array.isArray(v))return [];
    return v.filter(s=>s&&typeof s.ex==='string'&&s.ex&&validIso(s.d)&&isFinite(s.kg)&&s.kg>=0&&isFinite(s.reps)&&s.reps>=1)
            .map(s=>({id:String(s.id),d:s.d,ex:s.ex,kg:+s.kg,reps:Math.round(+s.reps),t:+s.t||0}));
  }
  function loadCustom(){
    const v=json.get('cut.gym.custom',[]);
    return Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()):[];
  }
  let sets=loadSets();
  let custom=loadCustom();
  const saveSets=()=>json.set('cut.gym.sets',sets);
  const byTime=(a,b)=>(a.t-b.t)||(a.id<b.id?-1:a.id>b.id?1:0);

  /* every name the picker should offer: presets, your own, and anything already in the log */
  function extraNames(){
    const seen=new Set(PRESET_NAMES.map(n=>n.toLowerCase()));
    const out=[];
    custom.concat(sets.map(s=>s.ex)).forEach(n=>{const k=n.toLowerCase();if(!seen.has(k)){seen.add(k);out.push(n);}});
    return out.sort((a,b)=>a.localeCompare(b));
  }
  function setsOn(d){return sets.filter(s=>s.d===d).sort(byTime);}
  function groupByEx(list){
    const order=[],map={};
    list.forEach(s=>{if(!map[s.ex]){map[s.ex]=[];order.push(s.ex);}map[s.ex].push(s);});
    return order.map(ex=>({ex,sets:map[ex]}));
  }
  /* sessions of one exercise, oldest first */
  function sessions(ex){
    const map={};
    sets.forEach(s=>{if(s.ex===ex)(map[s.d]=map[s.d]||[]).push(s);});
    return Object.keys(map).sort().map(d=>{
      const list=map[d].sort(byTime);
      let top=list[0],rm=0;
      list.forEach(s=>{if(s.kg>top.kg||(s.kg===top.kg&&s.reps>top.reps))top=s;rm=Math.max(rm,e1rm(s.kg,s.reps));});
      return {d,sets:list,top,rm};
    });
  }
  /* "60 kg × 8, 8, 7", with a middle dot between different weights */
  function setsTxt(list){
    const parts=[];let cur=null;
    list.forEach(s=>{if(cur&&cur.kg===s.kg)cur.reps.push(s.reps);else{cur={kg:s.kg,reps:[s.reps]};parts.push(cur);}});
    return parts.map(p=>kgTxt(p.kg)+' × '+p.reps.join(', ')).join(' · ');
  }

  /* ---------- state ---------- */
  const state={pane:'log',date:todayIso(),ex:'',month:todayIso().slice(0,7),sel:todayIso(),pex:''};
  (function(){
    const last=raw.get('cut.gym.lastex');
    const all=PRESET_NAMES.concat(extraNames());
    state.ex=(last&&all.indexOf(last)>=0)?last:PRESET_NAMES[0];
  })();

  const $=s=>gymEl?gymEl.querySelector(s):null;

  /* ---------- shell ---------- */
  function build(){
    gymEl.innerHTML=
      '<h1>Gym</h1>'+
      '<div class="seg g-seg" id="g-seg" role="group" aria-label="Gym section">'+
        '<button type="button" data-gp="log" aria-pressed="true">Log</button>'+
        '<button type="button" data-gp="hist" aria-pressed="false">History</button>'+
        '<button type="button" data-gp="prog" aria-pressed="false">Progress</button>'+
      '</div>'+
      '<div class="g-pane" id="g-log">'+
        '<div><label class="g-lab" for="g-date">Date</label><input class="g-in" id="g-date" type="date"></div>'+
        '<div><label class="g-lab" for="g-ex">Exercise</label><select class="g-sel" id="g-ex"></select></div>'+
        '<p class="quiet" id="g-last"></p>'+
        '<div class="g-entry">'+
          '<div><label class="g-lab" for="g-kg">Weight, kg</label>'+
            '<input class="g-in g-num cd" id="g-kg" type="number" inputmode="decimal" step="0.5" min="0" max="999" placeholder="0" autocomplete="off">'+
            '<div class="g-step"><button type="button" data-step="kg" data-by="-2.5" aria-label="2.5 kg less">−2.5</button><button type="button" data-step="kg" data-by="2.5" aria-label="2.5 kg more">+2.5</button></div></div>'+
          '<div><label class="g-lab" for="g-reps">Reps</label>'+
            '<input class="g-in g-num cd" id="g-reps" type="number" inputmode="numeric" step="1" min="1" max="200" placeholder="0" autocomplete="off">'+
            '<div class="g-step"><button type="button" data-step="reps" data-by="-1" aria-label="One rep less">−1</button><button type="button" data-step="reps" data-by="1" aria-label="One rep more">+1</button></div></div>'+
        '</div>'+
        '<button type="button" class="cta g-cta" id="g-add">Add set</button>'+
        '<p class="g-msg" id="g-msg" role="status" aria-live="polite"></p>'+
        '<div class="g-session" id="g-session"></div>'+
      '</div>'+
      '<div class="g-pane" id="g-hist" hidden></div>'+
      '<div class="g-pane" id="g-prog" hidden></div>';

    $('#g-seg').addEventListener('click',e=>{const b=e.target.closest('button[data-gp]');if(b)showPane(b.dataset.gp);});

    const dateIn=$('#g-date');
    dateIn.value=state.date;dateIn.max=todayIso();
    dateIn.addEventListener('change',()=>{
      const v=dateIn.value;
      state.date=validIso(v)?v:todayIso();
      if(dateIn.value!==state.date)dateIn.value=state.date;
      msg('');prefill();renderLast();renderSession();
    });

    $('#g-ex').addEventListener('change',e=>{
      const v=e.target.value;
      if(v===NEW){addOwn();return;}
      pickEx(v);
    });

    gymEl.addEventListener('click',e=>{
      const st=e.target.closest('button[data-step]');
      if(st){step(st.dataset.step,parseFloat(st.dataset.by));return;}
      const del=e.target.closest('button[data-del]');
      if(del){removeSet(del.dataset.del);return;}
      const bar=e.target.closest('button[data-ex]');
      if(bar){pickEx(bar.dataset.ex);const top=$('#g-ex');if(top&&top.scrollIntoView)top.scrollIntoView({block:'center'});return;}
      const cal=e.target.closest('button[data-day]');
      if(cal){state.sel=cal.dataset.day;renderHist();return;}
      const nav=e.target.closest('button[data-nav]');
      if(nav){moveMonth(+nav.dataset.nav);return;}
      if(e.target.closest('#g-logday')){state.date=state.sel>todayIso()?todayIso():state.sel;$('#g-date').value=state.date;showPane('log');return;}
    });
    $('#g-add').addEventListener('click',addSet);
    ['#g-kg','#g-reps'].forEach(id=>$(id).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addSet();}}));
    gymEl.addEventListener('change',e=>{if(e.target.id==='g-pex'){state.pex=e.target.value;renderProg();}});

    renderPicker();prefill();renderLast();renderSession();
  }

  function showPane(p){
    state.pane=p;
    ['log','hist','prog'].forEach(k=>{$('#g-'+k).hidden=(k!==p);});
    gymEl.querySelectorAll('#g-seg button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.gp===p)));
    if(p==='log'){$('#g-date').max=todayIso();renderPicker();prefill();renderLast();renderSession();}
    if(p==='hist')renderHist();
    if(p==='prog')renderProg();
    const sc=gymEl.parentElement;if(sc&&'scrollTop' in sc)sc.scrollTop=0;
  }

  /* ---------- log ---------- */
  function msg(text,kind){
    const m=$('#g-msg');if(!m)return;
    m.textContent=text||'';
    m.className='g-msg'+(text?(kind==='ok'?' g-ok':' g-bad'):'');
  }
  function renderPicker(){
    const sel=$('#g-ex');if(!sel)return;
    const extra=extraNames();
    if(PRESET_NAMES.indexOf(state.ex)<0&&extra.indexOf(state.ex)<0)state.ex=PRESET_NAMES[0];
    const opt=n=>'<option value="'+esc(n)+'"'+(n===state.ex?' selected':'')+'>'+esc(n)+'</option>';
    sel.innerHTML=PRESETS.map(g=>'<optgroup label="'+esc(g[0])+'">'+g[1].map(opt).join('')+'</optgroup>').join('')+
      (extra.length?'<optgroup label="Your own">'+extra.map(opt).join('')+'</optgroup>':'')+
      '<optgroup label="More"><option value="'+NEW+'">Add your own exercise</option></optgroup>';
    sel.value=state.ex;
  }
  function pickEx(name){
    state.ex=name;raw.set('cut.gym.lastex',name);
    msg('');renderPicker();prefill();renderLast();renderSession();
  }
  function addOwn(){
    let name=null;
    try{name=window.prompt('Name of the exercise','');}catch(e){name=null;}
    name=(name||'').replace(/\s+/g,' ').trim().slice(0,40);
    if(!name){renderPicker();return;}
    const all=PRESET_NAMES.concat(extraNames());
    const hit=all.find(n=>n.toLowerCase()===name.toLowerCase());
    if(hit){pickEx(hit);return;}
    custom.push(name);json.set('cut.gym.custom',custom);
    pickEx(name);
  }
  function lastSession(){
    const prev=sessions(state.ex).filter(s=>s.d<state.date);
    return prev.length?prev[prev.length-1]:null;
  }
  function prefill(){
    const kgIn=$('#g-kg'),repsIn=$('#g-reps');if(!kgIn)return;
    const mine=setsOn(state.date).filter(s=>s.ex===state.ex);
    const last=lastSession();
    const src=mine.length?mine[mine.length-1]:(last?last.sets[0]:null);
    kgIn.value=src?num(src.kg):'';
    repsIn.value=src?String(src.reps):'';
  }
  function renderLast(){
    const el=$('#g-last');if(!el)return;
    const last=lastSession();
    el.innerHTML=last?'Last time, <b>'+esc(dShort(last.d))+'</b>: '+esc(setsTxt(last.sets)):'First time logging this one.';
  }
  function step(which,by){
    const el=$(which==='kg'?'#g-kg':'#g-reps');
    let v=parseFloat(String(el.value).replace(',','.'));
    if(!isFinite(v))v=0;
    v=which==='kg'?Math.max(0,Math.round((v+by)*100)/100):Math.max(1,Math.round(v+by));
    el.value=which==='kg'?num(v):String(v);
  }
  function addSet(){
    const kg=parseFloat(String($('#g-kg').value).replace(',','.'));
    const reps=parseFloat(String($('#g-reps').value).replace(',','.'));
    if(!isFinite(kg)||kg<0||kg>999){msg('Enter the weight in kg first. Use 0 for bodyweight.');return;}
    if(!isFinite(reps)||reps<1||reps>200||Math.round(reps)!==reps){msg('Enter the reps as a whole number.');return;}
    const s={id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),d:state.date,ex:state.ex,kg:Math.round(kg*100)/100,reps:reps,t:Date.now()};
    sets.push(s);
    if(!saveSets()){sets.pop();msg('That set could not be saved. The storage on this phone is full or blocked.');return;}
    raw.set('cut.gym.lastex',state.ex);
    const n=setsOn(state.date).filter(x=>x.ex===state.ex).length;
    msg('Set '+n+' saved: '+kgTxt(s.kg)+' × '+s.reps+(isBest(s)?'. New best.':'.'),'ok');
    renderSession();renderTools();
  }
  function removeSet(id){
    const s=sets.find(x=>x.id===id);if(!s)return;
    let ok=true;
    try{ok=window.confirm('Delete this set? '+s.ex+', '+kgTxt(s.kg)+' × '+s.reps);}catch(e){ok=true;}
    if(!ok)return;
    sets=sets.filter(x=>x.id!==id);saveSets();
    msg('');renderPicker();renderLast();renderSession();renderTools();
  }
  /* a best is the day's heaviest set of an exercise when it beats every set from earlier days */
  function isBest(s){
    let prev=-1,day=-1;
    sets.forEach(x=>{if(x.ex!==s.ex)return;if(x.d<s.d)prev=Math.max(prev,x.kg);else if(x.d===s.d)day=Math.max(day,x.kg);});
    return prev>=0&&s.kg>prev&&s.kg===day;
  }
  function renderSession(){
    const el=$('#g-session');if(!el)return;
    const list=setsOn(state.date);
    const when=state.date===todayIso()?'Today':dShort(state.date);
    if(!list.length){el.innerHTML='<p class="quiet">Nothing logged for '+esc(when.toLowerCase()==='today'?'today':when)+' yet. Pick an exercise and add your first set.</p>';return;}
    const groups=groupByEx(list);
    el.innerHTML='<p class="quiet"><b>'+esc(when)+'</b>: '+plural(groups.length,'exercise')+', '+plural(list.length,'set')+'. Tap an exercise bar to add more sets to it.</p>'+
      groups.map(g=>
        '<button type="button" class="group g-exbar" data-ex="'+esc(g.ex)+'" aria-pressed="'+(g.ex===state.ex)+'"><span>'+esc(g.ex)+'</span><span class="g-exn">'+plural(g.sets.length,'set')+'</span></button>'+
        g.sets.map((s,i)=>
          '<div class="g-set"><span class="g-setn cd">'+(i+1)+'</span>'+
          '<span class="g-setv cd">'+esc(kgTxt(s.kg))+' × '+s.reps+(isBest(s)?'<span class="tag">best</span>':'')+'</span>'+
          '<button type="button" class="g-del" data-del="'+esc(s.id)+'" aria-label="Delete set '+(i+1)+' of '+esc(g.ex)+'">×</button></div>'
        ).join('')
      ).join('');
  }

  /* ---------- history ---------- */
  function moveMonth(by){
    const p=state.month.split('-');
    const d=new Date(+p[0],+p[1]-1+by,1);
    state.month=d.getFullYear()+'-'+pad(d.getMonth()+1);
    renderHist();
  }
  function renderHist(){
    const el=$('#g-hist');if(!el)return;
    const p=state.month.split('-'),y=+p[0],m=+p[1]-1;
    const first=new Date(y,m,1),days=new Date(y,m+1,0).getDate();
    const lead=(first.getDay()+6)%7;                          /* Monday first */
    const has={};sets.forEach(s=>{has[s.d]=(has[s.d]||0)+1;});
    const today=todayIso();
    let cells=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<span class="g-dow">'+d+'</span>').join('');
    for(let i=0;i<lead;i++)cells+='<span></span>';
    let trained=0;
    for(let d=1;d<=days;d++){
      const key=y+'-'+pad(m+1)+'-'+pad(d);
      if(has[key])trained++;
      cells+='<button type="button" data-day="'+key+'" aria-pressed="'+(key===state.sel)+'" class="'+(has[key]?'g-has':'')+(key===today?' g-today':'')+'" aria-label="'+esc(dLong(key))+(has[key]?', '+plural(has[key],'set')+' logged':', nothing logged')+'">'+d+'</button>';
    }
    const list=setsOn(state.sel);
    const groups=groupByEx(list);
    const detail=list.length
      ? '<p class="quiet">'+plural(groups.length,'exercise')+', '+plural(list.length,'set')+'.</p><div class="rows">'+groups.map(g=>{
          let top=g.sets[0];g.sets.forEach(s=>{if(s.kg>top.kg)top=s;});
          return '<div class="rowstat"><span class="a">'+esc(g.ex)+'</span><span class="b">'+esc(top.kg>0?num(top.kg)+' kg':'BW')+'</span><span class="c">'+esc(setsTxt(g.sets))+'</span></div>';
        }).join('')+'</div>'
      : '<p class="quiet">Nothing logged on this day.</p>';
    const future=state.sel>today;
    el.innerHTML=
      '<div class="g-calhead"><button type="button" data-nav="-1" aria-label="Previous month">‹</button><b>'+MON[m]+' '+y+'</b><button type="button" data-nav="1" aria-label="Next month">›</button></div>'+
      '<div class="g-cal">'+cells+'</div>'+
      '<p class="g-key"><span><i class="g-k1"></i>Trained</span><span><i class="g-k2"></i>Selected</span><span><i class="g-k3"></i>Today</span><span>'+plural(trained,'gym day')+' this month</span></p>'+
      '<h2>'+esc(dLong(state.sel))+'</h2>'+detail+
      (future?'':'<button type="button" class="cta g-cta" id="g-logday">Log on this day</button>');
  }

  /* ---------- progress ---------- */
  function exWithData(){
    const last={};
    sets.forEach(s=>{if(!last[s.ex]||s.d>last[s.ex])last[s.ex]=s.d;});
    return Object.keys(last).sort((a,b)=>last[a]<last[b]?1:last[a]>last[b]?-1:a.localeCompare(b));
  }
  function niceStep(span){
    const steps=[0.5,1,2.5,5,10,20,25,50,100,200];
    for(let i=0;i<steps.length;i++)if(span/steps[i]<=5)return steps[i];
    return 500;
  }
  function chart(ss,ex){
    const W=440,H=232,L=34,R=54,T=16,B=28;
    let lo=Infinity,hi=-Infinity;
    ss.forEach(s=>{lo=Math.min(lo,s.top.kg);hi=Math.max(hi,s.top.kg,s.rm);});
    if(hi-lo<1){lo-=2.5;hi+=2.5;}
    const st=niceStep(hi-lo);
    let yMin=Math.max(0,Math.floor(lo/st)*st),yMax=Math.ceil(hi/st)*st;
    if(yMax<=yMin)yMax=yMin+st;
    if(yMin===lo&&yMin>=st)yMin-=st;                            /* keep the lowest point off the axis */
    if(yMax===hi)yMax+=st;
    const t0=parse(ss[0].d).getTime(),t1=parse(ss[ss.length-1].d).getTime();
    const x=d=>t1===t0?(L+W-R)/2:L+(W-L-R)*(parse(d).getTime()-t0)/(t1-t0);
    const y=v=>T+(H-T-B)*(yMax-v)/(yMax-yMin);
    const f=n=>Math.round(n*10)/10;
    let g='';
    for(let v=yMin;v<=yMax+1e-9;v+=st){
      g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+f(y(v))+'" y2="'+f(y(v))+'" stroke="var(--line)" stroke-width="1"/><text x="'+(L-7)+'" y="'+f(y(v)+4)+'" text-anchor="end">'+num(v)+'</text>';
    }
    if(ss.length>1){
      g+='<text x="'+L+'" y="'+(H-7)+'" text-anchor="start">'+esc(dTiny(ss[0].d))+'</text><text x="'+(W-R)+'" y="'+(H-7)+'" text-anchor="end">'+esc(dTiny(ss[ss.length-1].d))+'</text>';
      g+='<polyline points="'+ss.map(s=>f(x(s.d))+','+f(y(s.rm))).join(' ')+'" fill="none" stroke="var(--blue)" stroke-width="2"/>';
      g+='<polyline points="'+ss.map(s=>f(x(s.d))+','+f(y(s.top.kg))).join(' ')+'" fill="none" stroke="var(--coral)" stroke-width="4" stroke-linejoin="miter"/>';
    }else{
      g+='<text x="'+f(x(ss[0].d))+'" y="'+(H-7)+'" text-anchor="middle">'+esc(dTiny(ss[0].d))+'</text>';
    }
    ss.forEach(s=>{
      g+='<circle cx="'+f(x(s.d))+'" cy="'+f(y(s.rm))+'" r="3.5" fill="var(--blue)"/>';
      g+='<rect x="'+f(x(s.d)-5)+'" y="'+f(y(s.top.kg)-5)+'" width="10" height="10" fill="var(--coral)"/>';
    });
    const last=ss[ss.length-1];
    const lx=f(x(last.d)+10);
    let ty=y(last.top.kg)+7,ry=y(last.rm)+4;
    if(ty-ry<17)ry=ty-17;                                       /* keep the two labels apart */
    if(ry<10){ry=10;ty=Math.max(ty,ry+17);}
    g+='<text class="lbl" x="'+lx+'" y="'+f(ty)+'">'+num(last.top.kg)+'</text>';
    if(Math.abs(last.rm-last.top.kg)>0.01)g+='<text x="'+lx+'" y="'+f(ry)+'" style="fill:var(--blue)">'+half(last.rm)+'</text>';
    const label='Progress on '+ex+': heaviest set '+num(ss[0].top.kg)+' kg on '+dShort(ss[0].d)+(ss.length>1?', '+num(last.top.kg)+' kg on '+dShort(last.d):'');
    return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(label)+'">'+g+'</svg>';
  }
  function renderProg(){
    const el=$('#g-prog');if(!el)return;
    const names=exWithData();
    if(!names.length){el.innerHTML='<p class="lede">Log your first sets and every exercise gets its own chart here.</p>';return;}
    if(names.indexOf(state.pex)<0)state.pex=names.indexOf(state.ex)>=0?state.ex:names[0];
    const ex=state.pex,ss=sessions(ex);
    let best=ss[0].top,rm=0;
    ss.forEach(s=>{if(s.top.kg>best.kg||(s.top.kg===best.kg&&s.top.reps>best.reps))best=s.top;rm=Math.max(rm,s.rm);});
    const diff=Math.round((ss[ss.length-1].top.kg-ss[0].top.kg)*100)/100;
    const diffTxt=diff>0?'+'+num(diff):diff<0?'−'+num(-diff):'0';
    el.innerHTML=
      '<div><label class="g-lab" for="g-pex">Exercise</label><select class="g-sel" id="g-pex">'+names.map(n=>'<option value="'+esc(n)+'"'+(n===ex?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>'+
      '<div class="mac">'+
        '<div><b>'+num(best.kg)+'</b><span>kg best set, '+plural(best.reps,'rep')+'</span></div>'+
        '<div><b>'+half(rm)+'</b><span>kg estimated one-rep max</span></div>'+
        '<div><b>'+diffTxt+'</b><span>kg since your first session</span></div>'+
      '</div>'+
      '<div class="chart g-chart">'+chart(ss,ex)+'</div>'+
      (ss.length<2?'<p class="quiet">Log a second session to see the line.</p>':'')+
      '<p class="quiet">Scarlet squares are the heaviest set of each session. The stone blue line is your estimated one-rep max, which also rises when you add reps at the same weight.</p>'+
      '<h2>'+plural(ss.length,'session')+'</h2>'+
      '<div class="rows">'+ss.slice().reverse().map(s=>
        '<div class="rowstat"><span class="a">'+esc(dShort(s.d))+(s.top===best?'<span class="tag">best</span>':'')+'</span><span class="b">'+esc(s.top.kg>0?num(s.top.kg)+' kg':'BW')+'</span><span class="c">'+esc(setsTxt(s.sets))+'</span></div>'
      ).join('')+'</div>';
  }

  /* ---------- backup tools in the Guide ---------- */
  function counts(){
    const days={};sets.forEach(s=>{days[s.d]=1;});
    let w=0;const wv=json.get('cut.weights',null);
    if(wv&&typeof wv==='object')w=Array.isArray(wv)?wv.length:Object.keys(wv).length;
    return {sets:sets.length,days:Object.keys(days).length,weigh:w};
  }
  let toolsMsg='',toolsKind='';
  function renderTools(){
    if(!toolsEl)return;
    const c=counts();
    toolsEl.innerHTML='<div class="g-tools">'+
      '<p>Everything you log lives on this phone only. It is never uploaded anywhere, and it is lost if you delete the app or clear its data. Export a backup now and then and keep the file somewhere safe.</p>'+
      '<div class="mac"><div><b>'+c.sets+'</b><span>'+(c.sets===1?'set':'sets')+' logged</span></div><div><b>'+c.days+'</b><span>gym '+(c.days===1?'day':'days')+'</span></div><div><b>'+c.weigh+'</b><span>'+(c.weigh===1?'weigh-in':'weigh-ins')+'</span></div></div>'+
      '<div class="g-btns"><button type="button" class="cta g-cta" id="g-export">Export backup</button><button type="button" class="g-ghost" id="g-import">Import backup</button></div>'+
      '<input type="file" id="g-file" accept=".json,application/json" hidden>'+
      '<p class="g-msg'+(toolsMsg?(toolsKind==='ok'?' g-ok':' g-bad'):'')+'" role="status" aria-live="polite">'+esc(toolsMsg)+'</p>'+
    '</div>';
  }
  function tmsg(t,k){toolsMsg=t;toolsKind=k||'';renderTools();}
  function exportBackup(){
    const data={};
    try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.indexOf('cut.')===0)data[k]=localStorage.getItem(k);}}
    catch(e){tmsg('The storage on this phone could not be read.');return;}
    const text=JSON.stringify({app:'cut-plan',v:1,exported:new Date().toISOString(),data:data},null,1);
    const name='cut-plan-backup-'+todayIso()+'.json';
    const download=()=>{
      try{
        const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
        const a=document.createElement('a');a.href=url;a.download=name;a.style.display='none';
        document.body.appendChild(a);a.click();
        setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},1500);
        tmsg('Backup saved as '+name+'.','ok');
      }catch(e){tmsg('The backup file could not be created.');}
    };
    let file=null;
    try{file=new File([text],name,{type:'application/json'});}catch(e){file=null;}
    if(file&&navigator.canShare&&navigator.share&&navigator.canShare({files:[file]})){
      navigator.share({files:[file],title:'Cut plan backup'})
        .then(()=>tmsg('Backup shared as '+name+'.','ok'))
        .catch(err=>{if(err&&err.name==='AbortError')return;download();});
    }else download();
  }
  function importBackup(file){
    const fail=()=>tmsg('That file is not a cut plan backup.');
    const rd=new FileReader();
    rd.onerror=fail;
    rd.onload=()=>{
      let obj=null;
      try{obj=JSON.parse(String(rd.result));}catch(e){fail();return;}
      if(!obj||obj.app!=='cut-plan'||!obj.data||typeof obj.data!=='object'||Array.isArray(obj.data)){fail();return;}
      const keys=Object.keys(obj.data).filter(k=>k.indexOf('cut.')===0&&typeof obj.data[k]==='string');
      if(!keys.length){tmsg('That backup is empty.');return;}
      const when=obj.exported&&!isNaN(new Date(obj.exported).getTime())?' from '+dShort(iso(new Date(obj.exported))):'';
      let ok=true;
      try{ok=window.confirm('Import the backup'+when+'? It replaces what is logged on this phone now.');}catch(e){ok=true;}
      if(!ok)return;
      let wrote=true;
      keys.forEach(k=>{if(!raw.set(k,obj.data[k]))wrote=false;});
      if(!wrote){tmsg('The backup could not be written. The storage on this phone is full or blocked.');return;}
      location.reload();
    };
    rd.readAsText(file);
  }
  if(toolsEl){
    toolsEl.addEventListener('click',e=>{
      if(e.target.closest('#g-export')){exportBackup();return;}
      if(e.target.closest('#g-import')){const f=toolsEl.querySelector('#g-file');if(f){f.value='';f.click();}}
    });
    toolsEl.addEventListener('change',e=>{if(e.target.id==='g-file'&&e.target.files&&e.target.files[0])importBackup(e.target.files[0]);});
  }

  /* ---------- start ---------- */
  if(gymEl)build();
  renderTools();

  /* weigh-ins are saved by the main script, so refresh the counts when the user moves around or comes back */
  const refresh=()=>setTimeout(renderTools,0);
  window.addEventListener('hashchange',refresh);
  const tabs=document.getElementById('tabs');if(tabs)tabs.addEventListener('click',refresh);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)return;
    refresh();
    const di=$('#g-date');if(di)di.max=todayIso();
  });
})();
