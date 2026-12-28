/* Backup tools in the Guide: counts, export and import of everything the app keeps on the phone.
   Fills #data-tools (in index.html). Reads the gym log through window.GymCore and does nothing where the container is missing. */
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
  const isLogged=s=>{const g=G();return g&&g.isLogged?g.isLogged(s):!!(s&&s.done&&s.reps>=1);};
  const doneSets=ex=>(ex&&Array.isArray(ex.sets)?ex.sets:[]).filter(isLogged);

  /* ---------- backup tools in the Guide ---------- */
  function counts(){
    const days={};let sets=0;
    const all=load().filter(w=>w.exercises.some(ex=>doneSets(ex).length));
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
      '<div class="mac gs-mac4">'+tile(c.workouts,'gym log','gym logs')+tile(c.sets,'set logged','sets logged')+tile(c.days,'gym day','gym days')+tile(c.weigh,'weigh-in','weigh-ins')+'</div>'+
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
      /* imported logs get the one-time tidy again (merging split sessions) unless the file says it was done */
      raw.del('cut.gym.v2');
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
    const tools=el('data-tools');
    if(!tools)return;
    wired=true;
    tools.addEventListener('click',e=>{
      if(e.target.closest('#gs-export')){exportBackup();return;}
      if(e.target.closest('#gs-import')){const f=tools.querySelector('#gs-file');if(f){f.value='';f.click();}}
    });
    tools.addEventListener('change',e=>{if(e.target.id==='gs-file'&&e.target.files&&e.target.files[0])importBackup(e.target.files[0]);});
  }
  function renderAll(){
    try{wire();renderTools();}catch(e){if(window.console&&console.warn)console.warn('gym-stats',e);}
  }
  /* the log saves on every keystroke: redraw the counts only when the Guide could be looked at */
  let due=null;
  const later=()=>{if(due)return;due=setTimeout(()=>{due=null;renderAll();},400);};
  document.addEventListener('gym:changed',later);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',renderAll);
  renderAll();
  window.addEventListener('hashchange',later);
  const tabs=el('tabs');if(tabs)tabs.addEventListener('click',later);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)later();});
})();
