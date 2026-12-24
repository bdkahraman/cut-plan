/* Gym history, per-exercise progress and the backup tools in the Guide.
   Fills #g-pane-history, #g-pane-progress (made by gym.js) and #data-tools (in index.html).
   Reads everything through window.GymCore and does nothing where a container or the core is missing. */
(function(){
  'use strict';
  const G=()=>window.GymCore||null;
  const el=id=>document.getElementById(id);

  /* ---------- helpers ---------- */
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pad=n=>String(n).padStart(2,'0');
  const raw={
    get(k){try{return localStorage.getItem(k);}catch(e){return null;}},
    set(k,v){try{localStorage.setItem(k,v);return true;}catch(e){return false;}},
    del(k){try{localStorage.removeItem(k);}catch(e){}}
  };
  const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const DOWL=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const todayIso=()=>iso(new Date());
  const parse=s=>{const p=String(s).split('-');return new Date(+p[0],+p[1]-1,+p[2]);};
  const yearTail=d=>d.getFullYear()===new Date().getFullYear()?'':' '+d.getFullYear();
  const dShort=s=>{const d=parse(s);return DOW[d.getDay()]+' '+d.getDate()+' '+MON[d.getMonth()].slice(0,3)+yearTail(d);};
  const dLong=s=>{const d=parse(s);return DOWL[d.getDay()]+' '+d.getDate()+' '+MON[d.getMonth()]+yearTail(d);};
  const dTiny=s=>{const d=parse(s);return d.getDate()+' '+MON[d.getMonth()].slice(0,3);};
  const plural=(n,w)=>n+' '+w+(n===1?'':'s');
  const num=n=>{const g=G();if(g&&g.fmtKg){try{return String(g.fmtKg(n));}catch(e){}}return String(Math.round(n*100)/100);};
  const half=n=>String(Math.round(n*2)/2);                    /* estimates to the nearest half kilo */
  const big=n=>{const r=Math.round(n);try{return r.toLocaleString('en-GB');}catch(e){return String(r);}};
  const kgTxt=kg=>kg>0?num(kg)+' kg':'Bodyweight';
  const kgShort=kg=>kg>0?num(kg)+' kg':'BW';
  const clock=ms=>{const d=new Date(ms);return isNaN(d.getTime())?'':pad(d.getHours())+':'+pad(d.getMinutes());};
  const dur=ms=>{const g=G();if(g&&g.fmtDuration){try{return String(g.fmtDuration(ms));}catch(e){}}const m=Math.round(ms/60000);return m>=60?Math.floor(m/60)+'h '+pad(m%60)+'m':m+'m';};
  const MARK={warmup:'W',failure:'F',drop:'D'};
  const MARKNAME={warmup:'warm-up',failure:'to failure',drop:'drop set'};

  function load(){
    const g=G();
    let s=null;
    if(g&&g.store&&g.store.load){try{s=g.store.load();}catch(e){s=null;}}
    const w=s&&Array.isArray(s.workouts)?s.workouts:[];
    return w.filter(x=>x&&typeof x.d==='string'&&Array.isArray(x.exercises));
  }
  const doneSets=ex=>(ex&&Array.isArray(ex.sets)?ex.sets:[]).filter(s=>s&&s.done!==false&&isFinite(s.kg)&&s.kg!==null&&isFinite(s.reps)&&s.reps>=1);
  function volume(w){
    const g=G();
    if(g&&g.workoutVolume){try{const v=g.workoutVolume(w);if(isFinite(v))return v;}catch(e){}}
    let v=0;w.exercises.forEach(ex=>doneSets(ex).forEach(s=>{if(s.type!=='warmup')v+=s.kg*s.reps;}));return v;
  }
  function stats(workouts,name){
    const g=G();if(!g||!g.exerciseStats)return null;
    try{const st=g.exerciseStats(workouts,name);return st&&Array.isArray(st.sessions)&&st.sessions.length?st:null;}catch(e){return null;}
  }
  /* "60 kg × 8, 8, 7", a middle dot between different weights, W F D after reps that were not normal sets */
  function setsHtml(list){
    const parts=[];let cur=null;
    list.forEach(s=>{
      const rep=String(s.reps)+(MARK[s.type]?'<abbr class="gs-mk" title="'+MARKNAME[s.type]+'">'+MARK[s.type]+'</abbr>':'');
      if(cur&&cur.kg===s.kg)cur.reps.push(rep);else{cur={kg:s.kg,reps:[rep]};parts.push(cur);}
    });
    return parts.map(p=>esc(kgTxt(p.kg))+' × '+p.reps.join(', ')).join(' · ');
  }
  function topOf(list){
    let top=null;
    list.forEach(s=>{if(s.type==='warmup')return;if(!top||s.kg>top.kg||(s.kg===top.kg&&s.reps>top.reps))top=s;});
    return top||list[0]||null;
  }

  /* ---------- state ---------- */
  const state={month:todayIso().slice(0,7),sel:todayIso(),pex:'',metric:'weight'};
  const METRICS=[
    {k:'weight',t:'Heaviest weight',unit:'kg',v:s=>s.top?s.top.kg:0,note:'The heaviest set of each session.'},
    {k:'e1rm',t:'Estimated max',unit:'kg',v:s=>s.e1rm,note:'Your estimated one-rep max. It also rises when you add reps at the same weight.'},
    {k:'setvol',t:'Best set volume',unit:'kg',v:s=>s.bestSetVol,note:'Weight times reps for the best single set of each session.'},
    {k:'sessvol',t:'Session volume',unit:'kg',v:s=>s.sessionVol,note:'Weight times reps added up over every working set of the session.'}
  ];
  const REPS={k:'reps',t:'Most reps',unit:'reps',v:s=>s.maxReps,note:'A bodyweight move, so the chart follows the most reps in one set.'};

  /* ---------- history ---------- */
  function moveMonth(by){
    const p=state.month.split('-');
    const d=new Date(+p[0],+p[1]-1+by,1);
    state.month=d.getFullYear()+'-'+pad(d.getMonth()+1);
    renderHist();
  }
  function workoutHtml(w,all){
    const exs=w.exercises.map(ex=>({name:String(ex.name||''),sets:doneSets(ex)})).filter(x=>x.sets.length);
    const nSets=exs.reduce((n,x)=>n+x.sets.length,0);
    const bits=[];
    const st=clock(w.start);if(st)bits.push(st);
    if(isFinite(w.end)&&w.end>w.start)bits.push(dur(w.end-w.start));
    bits.push(plural(nSets,'set'));
    const vol=volume(w);if(vol>0)bits.push(big(vol)+' kg lifted');
    const rows=exs.map(x=>{
      const top=topOf(x.sets);
      let rec=false;
      const s=stats(all,x.name);
      if(s){const mine=s.sessions.filter(q=>q.start===w.start&&q.d===w.d)[0];rec=!!(mine&&Array.isArray(mine.records)&&mine.records.length);}
      return '<div class="rowstat"><span class="a">'+esc(x.name)+(rec?'<span class="tag">best</span>':'')+'</span><span class="b">'+esc(top?kgShort(top.kg):'')+'</span><span class="c">'+setsHtml(x.sets)+'</span></div>';
    }).join('');
    return '<section class="gs-wo">'+
      '<div class="group gs-wohead">'+esc(w.title||'Workout')+'</div>'+
      '<p class="quiet gs-meta">'+esc(bits.join(' · '))+'</p>'+
      (w.notes?'<p class="quiet">'+esc(w.notes)+'</p>':'')+
      '<div class="rows">'+rows+'</div>'+
      '<button type="button" class="gs-ghost gs-delwo" data-delwo="'+esc(w.id)+'">Delete workout</button>'+
    '</section>';
  }
  function renderHist(){
    const box=el('g-pane-history');if(!box)return;
    if(!G()){box.innerHTML='<p class="quiet">The gym log could not be loaded. Close the app and open it again.</p>';return;}
    const all=load();
    let by={};
    try{by=G().workoutsByDate?G().workoutsByDate(all)||{}:{};}catch(e){by={};}
    if(!G().workoutsByDate)all.forEach(w=>{(by[w.d]=by[w.d]||[]).push(w);});
    const p=state.month.split('-'),y=+p[0],m=+p[1]-1;
    const first=new Date(y,m,1),days=new Date(y,m+1,0).getDate();
    const lead=(first.getDay()+6)%7;                           /* Monday first */
    const today=todayIso();
    let cells=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<span class="gs-dow">'+d+'</span>').join('');
    for(let i=0;i<lead;i++)cells+='<span></span>';
    let trained=0;
    for(let d=1;d<=days;d++){
      const key=y+'-'+pad(m+1)+'-'+pad(d);
      const n=by[key]?by[key].length:0;
      if(n)trained++;
      cells+='<button type="button" data-day="'+key+'" aria-pressed="'+(key===state.sel)+'" class="'+(n?'gs-has':'')+(key===today?' gs-today':'')+'" aria-label="'+esc(dLong(key))+(n?', '+plural(n,'workout')+' logged':', nothing logged')+'">'+d+'</button>';
    }
    const list=(by[state.sel]||[]).slice().sort((a,b)=>(a.start||0)-(b.start||0));
    const detail=list.length?list.map(w=>workoutHtml(w,all)).join(''):'<p class="quiet">Nothing logged on this day.</p>';
    box.innerHTML='<div class="gs-pane">'+
      '<div class="gs-calhead"><button type="button" data-nav="-1" aria-label="Previous month">‹</button><b>'+MON[m]+' '+y+'</b><button type="button" data-nav="1" aria-label="Next month">›</button></div>'+
      '<div class="gs-cal">'+cells+'</div>'+
      '<p class="gs-key"><span><i class="gs-k1"></i>Trained</span><span><i class="gs-k2"></i>Selected</span><span><i class="gs-k3"></i>Today</span><span class="gs-keyn">'+plural(trained,'gym day')+' this month</span></p>'+
      '<h2>'+esc(dLong(state.sel))+'</h2>'+detail+
      (state.sel>today?'':'<button type="button" class="cta gs-cta" id="gs-logday">Log on this day</button>')+
    '</div>';
  }
  function deleteWorkout(id){
    const g=G();if(!g||!g.store||!g.store.saveWorkouts)return;
    const all=load();
    const w=all.filter(x=>String(x.id)===String(id))[0];if(!w)return;
    let ok=true;
    try{ok=window.confirm('Delete this workout? '+(w.title||'Workout')+', '+dShort(w.d)+'. This cannot be undone.');}catch(e){ok=true;}
    if(!ok)return;
    let saved=false;try{saved=g.store.saveWorkouts(all.filter(x=>String(x.id)!==String(id)))!==false;}catch(e){}
    if(!saved){try{window.alert('Could not delete: the phone storage is blocked.');}catch(e){}return;}
    document.dispatchEvent(new CustomEvent('gym:changed'));
  }

  /* ---------- progress ---------- */
  function niceStep(span){
    const steps=[0.5,1,2.5,5,10,20,25,50,100,200,250,500,1000,2000,2500,5000,10000];
    for(let i=0;i<steps.length;i++)if(span/steps[i]<=5)return steps[i];
    return 20000;
  }
  function chart(ss,ex,mt){
    const W=440,H=232,L=44,R=58,T=16,B=28;
    const vals=ss.map(s=>{const v=+mt.v(s);return isFinite(v)?v:0;});
    let lo=Math.min.apply(null,vals),hi=Math.max.apply(null,vals);
    if(hi-lo<1){lo-=2.5;hi+=2.5;}
    const st=niceStep(hi-lo);
    let yMin=Math.max(0,Math.floor(lo/st)*st),yMax=Math.ceil(hi/st)*st;
    if(yMax<=yMin)yMax=yMin+st;
    if(yMin===lo&&yMin>=st)yMin-=st;                           /* keep the lowest point off the axis */
    if(yMax===hi)yMax+=st;
    const t0=parse(ss[0].d).getTime(),t1=parse(ss[ss.length-1].d).getTime();
    const x=d=>t1===t0?(L+W-R)/2:L+(W-L-R)*(parse(d).getTime()-t0)/(t1-t0);
    const yy=v=>T+(H-T-B)*(yMax-v)/(yMax-yMin);
    const f=n=>Math.round(n*10)/10;
    const lab=v=>v>=1000?big(v):(mt.k==='e1rm'?half(v):num(v));
    let g='';
    for(let v=yMin;v<=yMax+1e-9;v+=st){
      g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+f(yy(v))+'" y2="'+f(yy(v))+'" stroke="var(--line)" stroke-width="1"/><text x="'+(L-7)+'" y="'+f(yy(v)+4)+'" text-anchor="end">'+lab(v)+'</text>';
    }
    if(ss.length>1){
      g+='<text x="'+L+'" y="'+(H-7)+'" text-anchor="start">'+esc(dTiny(ss[0].d))+'</text><text x="'+(W-R)+'" y="'+(H-7)+'" text-anchor="end">'+esc(dTiny(ss[ss.length-1].d))+'</text>';
      g+='<polyline points="'+ss.map((s,i)=>f(x(s.d))+','+f(yy(vals[i]))).join(' ')+'" fill="none" stroke="var(--coral)" stroke-width="4" stroke-linejoin="miter"/>';
    }else{
      g+='<text x="'+f(x(ss[0].d))+'" y="'+(H-7)+'" text-anchor="middle">'+esc(dTiny(ss[0].d))+'</text>';
    }
    ss.forEach((s,i)=>{g+='<rect x="'+f(x(s.d)-5)+'" y="'+f(yy(vals[i])-5)+'" width="10" height="10" fill="var(--coral)"/>';});
    const last=ss[ss.length-1],lv=vals[vals.length-1];
    g+='<text class="lbl" x="'+f(x(last.d)+10)+'" y="'+f(Math.max(16,yy(lv)+7))+'">'+lab(lv)+'</text>';
    const label=mt.t+' for '+ex+': '+lab(vals[0])+' '+mt.unit+' on '+dShort(ss[0].d)+(ss.length>1?', '+lab(lv)+' '+mt.unit+' on '+dShort(last.d):'');
    return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(label)+'">'+g+'</svg>';
  }
  function renderProg(){
    const box=el('g-pane-progress');if(!box)return;
    const g=G();
    if(!g){box.innerHTML='<p class="quiet">The gym log could not be loaded. Close the app and open it again.</p>';return;}
    const all=load();
    let names=[];
    try{names=g.exercisesWithData?g.exercisesWithData(all)||[]:[];}catch(e){names=[];}
    names=names.filter(n=>stats(all,n));
    if(!names.length){box.innerHTML='<p class="lede">Finish your first workout and every exercise gets its own chart here.</p>';return;}
    if(names.indexOf(state.pex)<0)state.pex=names[0];
    const ex=state.pex,st=stats(all,ex),ss=st.sessions,best=st.best||{};
    const bw=ss.every(s=>!s.top||!(s.top.kg>0));               /* bodyweight only: follow reps instead */
    const mt=bw?REPS:(METRICS.filter(q=>q.k===state.metric)[0]||METRICS[0]);
    const firstS=ss[0],lastS=ss[ss.length-1];

    let tiles;
    if(bw){
      let mr=0,mrD='';ss.forEach(s=>{if(s.maxReps>mr){mr=s.maxReps;mrD=s.d;}});
      const diff=(lastS.maxReps||0)-(firstS.maxReps||0);
      tiles='<div><b>'+mr+'</b><span>most reps in a set</span></div>'+
        '<div><b>'+ss.length+'</b><span>'+(ss.length===1?'session':'sessions')+' logged</span></div>'+
        '<div><b>'+(diff>0?'+'+diff:diff<0?'−'+(-diff):'0')+'</b><span>reps since your first session</span></div>';
    }else{
      const bwt=best.weight||lastS.top;
      const brm=best.e1rm?best.e1rm.value:Math.max.apply(null,ss.map(s=>s.e1rm||0));
      const diff=Math.round(((lastS.top?lastS.top.kg:0)-(firstS.top?firstS.top.kg:0))*100)/100;
      tiles='<div><b>'+num(bwt.kg)+'</b><span>kg best set, '+plural(bwt.reps,'rep')+'</span></div>'+
        '<div><b>'+half(brm)+'</b><span>kg estimated one-rep max</span></div>'+
        '<div><b>'+(diff>0?'+'+num(diff):diff<0?'−'+num(-diff):'0')+'</b><span>kg top set, first to latest</span></div>';
    }

    const recs=[];
    if(!bw){
      if(best.weight)recs.push(['Heaviest weight',num(best.weight.kg)+' kg',plural(best.weight.reps,'rep')+', '+dShort(best.weight.d)]);
      if(best.e1rm)recs.push(['Best estimated max',half(best.e1rm.value)+' kg',dShort(best.e1rm.d)]);
      if(best.setVol)recs.push(['Best set volume',big(best.setVol.value)+' kg',dShort(best.setVol.d)]);
      if(best.sessionVol)recs.push(['Best session volume',big(best.sessionVol.value)+' kg',dShort(best.sessionVol.d)]);
    }else{
      let mr=0,mrD='';ss.forEach(s=>{if(s.maxReps>mr){mr=s.maxReps;mrD=s.d;}});
      if(mr)recs.push(['Most reps',String(mr),dShort(mrD)]);
    }

    box.innerHTML='<div class="gs-pane">'+
      '<div><label class="gs-lab" for="gs-pex">Exercise</label><select class="gs-sel" id="gs-pex">'+names.map(n=>'<option value="'+esc(n)+'"'+(n===ex?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>'+
      '<div class="mac gs-mac">'+tiles+'</div>'+
      (bw?'':'<div class="seg gs-seg" role="group" aria-label="What the chart shows">'+METRICS.map(q=>'<button type="button" data-metric="'+q.k+'" aria-pressed="'+(q.k===mt.k)+'">'+q.t+'</button>').join('')+'</div>')+
      '<div class="chart gs-chart">'+chart(ss,ex,mt)+'</div>'+
      (ss.length<2?'<p class="quiet">Log a second session to see the line.</p>':'')+
      '<p class="quiet">'+mt.note+'</p>'+
      (recs.length?'<h2>Records</h2><div class="rows">'+recs.map(r=>'<div class="rowstat"><span class="a">'+esc(r[0])+'</span><span class="b">'+esc(r[1])+'</span><span class="c">'+esc(r[2])+'</span></div>').join('')+'</div>':'')+
      '<h2>'+plural(ss.length,'session')+'</h2>'+
      '<div class="rows">'+ss.slice().reverse().map(s=>{
        const sets=doneSets(s);
        const rec=Array.isArray(s.records)&&s.records.length;
        return '<div class="rowstat"><span class="a">'+esc(dShort(s.d))+(rec?'<span class="tag">best</span>':'')+'</span><span class="b">'+esc(s.top?(s.top.kg>0?num(s.top.kg)+' × '+s.top.reps:'BW × '+s.top.reps):'')+'</span><span class="c">'+setsHtml(sets)+'</span></div>';
      }).join('')+'</div>'+
    '</div>';
  }

  /* ---------- backup tools in the Guide ---------- */
  function counts(){
    const all=load();
    const days={};let sets=0;
    all.forEach(w=>{days[w.d]=1;w.exercises.forEach(ex=>{sets+=doneSets(ex).length;});});
    let wi=0;
    try{const wv=JSON.parse(raw.get('cut.weights')||'null');if(wv&&typeof wv==='object')wi=Array.isArray(wv)?wv.length:Object.keys(wv).length;}catch(e){wi=0;}
    return {workouts:all.length,sets:sets,days:Object.keys(days).length,weigh:wi};
  }
  let toolsMsg='',toolsKind='';
  function renderTools(){
    const box=el('data-tools');if(!box)return;
    const c=counts();
    const tile=(n,one,many)=>'<div><b>'+n+'</b><span>'+(n===1?one:many)+'</span></div>';
    box.innerHTML='<div class="gs-tools">'+
      '<p>Everything you log lives on this phone only. It is never uploaded anywhere, and it is lost if you delete the app or clear its data. Export a backup now and then and keep the file somewhere safe.</p>'+
      '<div class="mac gs-mac4">'+tile(c.workouts,'workout','workouts')+tile(c.sets,'set logged','sets logged')+tile(c.days,'gym day','gym days')+tile(c.weigh,'weigh-in','weigh-ins')+'</div>'+
      '<div class="gs-btns"><button type="button" class="cta gs-cta" id="gs-export">Export backup</button><button type="button" class="gs-ghost" id="gs-import">Import backup</button></div>'+
      '<input type="file" id="gs-file" accept=".json,application/json" hidden>'+
      '<p class="gs-msg'+(toolsMsg?(toolsKind==='ok'?' gs-ok':' gs-bad'):'')+'" role="status" aria-live="polite">'+esc(toolsMsg)+'</p>'+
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
    let can=false;
    try{can=!!(file&&navigator.canShare&&navigator.share&&navigator.canShare({files:[file]}));}catch(e){can=false;}
    if(can){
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
      try{ok=window.confirm('Import the backup'+when+'? Importing replaces what is on this phone now.');}catch(e){ok=true;}
      if(!ok)return;
      /* a backup from before workouts existed: clear the converted copy so the old sets convert again on reload */
      if(keys.indexOf('cut.gym.workouts')<0){raw.del('cut.gym.migrated');raw.del('cut.gym.workouts');}
      /* a half-finished workout on the phone would not belong to the imported history */
      if(keys.indexOf('cut.gym.active')<0)raw.del('cut.gym.active');
      let wrote=true;
      keys.forEach(k=>{if(!raw.set(k,obj.data[k]))wrote=false;});
      if(!wrote){tmsg('The backup could not be written. The storage on this phone is full or blocked.');return;}
      location.reload();
    };
    rd.readAsText(file);
  }

  /* ---------- wiring ---------- */
  let wired=false;
  function wire(){
    if(wired)return;
    const hist=el('g-pane-history'),prog=el('g-pane-progress'),tools=el('data-tools');
    if(!hist&&!prog&&!tools)return;
    wired=true;
    if(hist)hist.addEventListener('click',e=>{
      const day=e.target.closest('button[data-day]');
      if(day){state.sel=day.dataset.day;renderHist();return;}
      const nav=e.target.closest('button[data-nav]');
      if(nav){moveMonth(+nav.dataset.nav);return;}
      const del=e.target.closest('button[data-delwo]');
      if(del){deleteWorkout(del.dataset.delwo);return;}
      if(e.target.closest('#gs-logday')){
        const d=state.sel>todayIso()?todayIso():state.sel;
        document.dispatchEvent(new CustomEvent('gym:logday',{detail:{d:d}}));
      }
    });
    if(prog){
      prog.addEventListener('change',e=>{if(e.target.id==='gs-pex'){state.pex=e.target.value;renderProg();}});
      prog.addEventListener('click',e=>{
        const b=e.target.closest('button[data-metric]');
        if(b){state.metric=b.dataset.metric;renderProg();}
      });
    }
    if(tools){
      tools.addEventListener('click',e=>{
        if(e.target.closest('#gs-export')){exportBackup();return;}
        if(e.target.closest('#gs-import')){const f=tools.querySelector('#gs-file');if(f){f.value='';f.click();}}
      });
      tools.addEventListener('change',e=>{if(e.target.id==='gs-file'&&e.target.files&&e.target.files[0])importBackup(e.target.files[0]);});
    }
  }
  function renderAll(){
    try{wire();renderHist();renderProg();renderTools();}catch(e){if(window.console&&console.warn)console.warn('gym-stats',e);}
  }

  document.addEventListener('gym:changed',renderAll);
  document.addEventListener('gym:pane',e=>{
    const p=e&&e.detail&&e.detail.pane;
    try{wire();if(p==='history')renderHist();else if(p==='progress')renderProg();else renderAll();}catch(err){}
  });
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',renderAll);
  renderAll();

  /* weigh-ins are saved by the main script, so refresh the counts when the user moves around or comes back */
  const refresh=()=>setTimeout(()=>{try{renderTools();}catch(e){}},0);
  window.addEventListener('hashchange',refresh);
  const tabs=el('tabs');if(tabs)tabs.addEventListener('click',refresh);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)renderAll();});
})();
