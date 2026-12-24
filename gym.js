/* Gym screen shell and the Workout pane (live logging).
   All logic and storage live in gym-core.js (window.GymCore). History, Progress and backup live in gym-stats.js. */
(function(){
  'use strict';
  var sec=document.getElementById('s-gym');
  if(!sec) return;
  var G=window.GymCore;

  var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
  var DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var pad2=function(n){return (n<10?'0':'')+n;};
  var uid=function(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7);};
  var HOUR=36e5;

  /* ---------- shell ---------- */
  sec.innerHTML=
    '<h1>Gym</h1>'+
    '<div class="seg g-seg" id="g-seg" role="group" aria-label="Gym section">'+
      '<button type="button" data-pane="workout" aria-pressed="true">Workout</button>'+
      '<button type="button" data-pane="history" aria-pressed="false">History</button>'+
      '<button type="button" data-pane="progress" aria-pressed="false">Progress</button>'+
    '</div>'+
    '<div id="g-pane-workout" class="g-pane"></div>'+
    '<div id="g-pane-history" class="g-pane" hidden></div>'+
    '<div id="g-pane-progress" class="g-pane" hidden></div>';
  var pane=document.getElementById('g-pane-workout');
  var PANES=['workout','history','progress'];
  var curPane='workout';

  function showPane(p,quiet){
    if(PANES.indexOf(p)<0) return;
    curPane=p;
    PANES.forEach(function(k){document.getElementById('g-pane-'+k).hidden=(k!==p);});
    Array.prototype.forEach.call(sec.querySelectorAll('#g-seg button'),function(b){b.setAttribute('aria-pressed',String(b.dataset.pane===p));});
    syncLiveClass();
    if(sec.parentElement) sec.parentElement.scrollTop=0;
    if(!quiet){try{document.dispatchEvent(new CustomEvent('gym:pane',{detail:{pane:p}}));}catch(e){}}
  }
  document.getElementById('g-seg').addEventListener('click',function(e){
    var b=e.target.closest('button[data-pane]');
    if(b) showPane(b.dataset.pane);
  });

  if(!G||!G.store){
    pane.innerHTML='<p class="note">The gym log could not load. Close the app fully and open it again.</p>';
    return;
  }

  /* ---------- state ---------- */
  var data=G.store.load()||{};
  var workouts=Array.isArray(data.workouts)?data.workouts:[];
  var routines=Array.isArray(data.routines)?data.routines:[];
  var custom=Array.isArray(data.custom)?data.custom:[];
  var active=(data.active&&Array.isArray(data.active.exercises))?data.active:null;

  var ui={
    view:active?'live':'idle',   /* idle | live | summary | routine */
    msg:'', msgBad:false,
    recs:{},          /* 'ex:set' -> Rec[] earned in this workout */
    rowMsg:null,      /* {ex,set,text} */
    menu:-1,          /* exercise index with its menu open */
    noteOpen:{},      /* exercise index -> true */
    result:null,      /* finishWorkout result while the summary shows */
    dropped:0,
    untimed:false,
    rtChoice:'keep',  /* keep | update */
    saveAs:false,
    draft:null,       /* routine being edited */
    draftNew:false,
    pendingDate:null  /* 'YYYY-MM-DD' when logging a past day */
  };

  function changed(){try{document.dispatchEvent(new CustomEvent('gym:changed'));}catch(e){}}
  function saveActive(){G.store.saveActive(active);}
  function todayIso(){return G.isoDate(Date.now());}
  function dayLabel(v){
    var d;
    if(typeof v==='string'){var p=v.split('-');d=new Date(+p[0],+p[1]-1,+p[2]);}
    else d=new Date(v);
    return DOW[d.getDay()]+' '+d.getDate()+' '+MON[d.getMonth()];
  }
  function noonOf(iso){var p=iso.split('-');return new Date(+p[0],+p[1]-1,+p[2],12,0,0,0).getTime();}
  function kgTxt(n){return G.fmtKg(n);}
  function setTxt(s){
    var t=G.TYPE_LABEL[s.type]||'';
    return (t?t+' ':'')+(s.kg===0?'BW':kgTxt(s.kg))+' × '+s.reps;
  }
  function lastLine(prev){
    if(!prev||!prev.sets||!prev.sets.length) return 'First time logging this one.';
    var parts=[],cur=null;
    prev.sets.forEach(function(s){
      if(!cur||cur.kg!==s.kg){cur={kg:s.kg,reps:[]};parts.push(cur);}
      cur.reps.push(s.reps);
    });
    return 'Last time, <b>'+esc(dayLabel(prev.start||prev.d))+'</b>: '+parts.map(function(p){
      return (p.kg===0?'bodyweight':kgTxt(p.kg)+' kg')+' × '+p.reps.join(', ');
    }).join('; ');
  }
  function prevOf(name){
    try{return G.previousFor(workouts,name,active?active.start:Date.now());}catch(e){return null;}
  }
  function isUntimed(){return active&&(Date.now()-active.start>6*HOUR);}
  function clockText(){
    if(!active) return '';
    if(isUntimed()) return dayLabel(active.start);
    var s=Math.max(0,Math.floor((Date.now()-active.start)/1000));
    var h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;
    return (h?h+':'+pad2(m):String(m))+':'+pad2(x);
  }
  function allNames(){
    var out=[];
    Object.keys(G.EXERCISES).forEach(function(g){G.EXERCISES[g].forEach(function(n){out.push(n);});});
    return out;
  }
  function syncLiveClass(){
    sec.classList.toggle('g-live',curPane==='workout'&&ui.view!=='idle');
  }
  function flash(text,bad){ui.msg=text||'';ui.msgBad=!!bad;}

  /* ---------- idle ---------- */
  function lastDone(rt){
    var best=0;
    workouts.forEach(function(w){if(w.routineId===rt.id&&w.start>best)best=w.start;});
    return best;
  }
  function idleHtml(){
    var h='';
    if(ui.msg) h+='<p class="g-msg '+(ui.msgBad?'g-bad':'g-ok')+'" role="status">'+esc(ui.msg)+'</p>';
    if(ui.pendingDate){
      h+='<p class="note">Logging for <b>'+esc(dayLabel(ui.pendingDate))+'</b>. Start empty or pick a routine. <button type="button" class="g-link" data-act="cancel-date">Cancel</button></p>';
    }
    h+='<button type="button" class="cta g-cta" data-act="start-empty">Start empty workout</button>';
    h+='<h2>Routines</h2>';
    if(routines.length){
      h+='<div class="g-rts">'+routines.map(function(r){
        var n=r.exercises.length, ld=lastDone(r);
        return '<div class="g-rt">'+
          '<button type="button" class="rowbtn g-rtgo" data-act="start-rt" data-id="'+esc(r.id)+'">'+
            '<span class="a">'+esc(r.title)+'</span><span class="b">'+n+(n===1?' move':' moves')+'</span>'+
            '<span class="c">'+esc(r.exercises.map(function(x){return x.name;}).join(', ')||'No exercises yet')+'. '+(ld?'Last done '+esc(dayLabel(ld))+'.':'Not done yet.')+'</span>'+
          '</button>'+
          '<button type="button" class="g-rtedit" data-act="edit-rt" data-id="'+esc(r.id)+'" aria-label="Edit routine '+esc(r.title)+'">Edit</button>'+
        '</div>';
      }).join('')+'</div>';
      h+='<p class="quiet">Tap a routine to start it. Every row comes filled in from the last time you did that move.</p>';
    } else {
      h+='<p class="quiet">No routines yet. Make one, or finish an empty workout and save it as a routine.</p>';
    }
    h+='<button type="button" class="g-ghost" data-act="new-rt">New routine</button>';
    return h;
  }

  /* ---------- live ---------- */
  var TICK='<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 12.5l5.2 5.2L20 6.5" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="square"/></svg>';
  function rowHtml(i,j,s,prev,num){
    var p=prev&&prev.sets?prev.sets[j]:null;
    var lab=G.TYPE_LABEL[s.type]||String(num);
    var recs=ui.recs[i+':'+j]||[];
    var rm=(ui.rowMsg&&ui.rowMsg.ex===i&&ui.rowMsg.set===j)?ui.rowMsg.text:'';
    var typeName={normal:'normal',warmup:'warm-up',failure:'failure',drop:'drop set'}[s.type]||'normal';
    var h='<div class="g-row'+(s.done?' g-done':'')+(s.type!=='normal'?' g-typed':'')+'" data-ex="'+i+'" data-set="'+j+'">';
    h+='<button type="button" class="cd g-setno" data-act="type" aria-label="Set '+(j+1)+', '+typeName+'. Change type or remove">'+esc(lab)+'</button>';
    h+=p?'<button type="button" class="g-prev" data-act="copy" aria-label="Copy last time: '+esc(setTxt(p))+'"'+(s.done?' disabled':'')+'>'+esc(setTxt(p))+'</button>':'<span class="g-prev g-none">none</span>';
    h+='<input class="cd g-num" data-f="kg" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" aria-label="Set '+(j+1)+' weight in kg" value="'+(s.kg==null?'':esc(kgTxt(s.kg)))+'"'+(s.done?' readonly':'')+'>';
    h+='<input class="cd g-num" data-f="reps" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" aria-label="Set '+(j+1)+' reps" value="'+(s.reps==null?'':esc(s.reps))+'"'+(s.done?' readonly':'')+'>';
    h+='<button type="button" class="g-tick" data-act="tick" aria-pressed="'+(s.done?'true':'false')+'" aria-label="'+(s.done?'Set '+(j+1)+' done. Tap to reopen':'Mark set '+(j+1)+' done')+'">'+TICK+'</button>';
    if(s.done&&recs.length) h+='<div class="g-recs">'+recs.map(function(r){return '<span class="tag">'+esc(r.label)+'</span>';}).join('')+'</div>';
    if(rm) h+='<div class="g-rowmsg" role="status">'+esc(rm)+'</div>';
    return h+'</div>';
  }
  function exHtml(ex,i,total){
    var prev=prevOf(ex.name);
    var done=ex.sets.filter(function(s){return s.done;}).length;
    var h='<section class="g-ex" data-ex="'+i+'">';
    h+='<div class="group g-exhead"><span class="g-exname">'+esc(ex.name)+'</span>'+
       '<span class="g-excount">'+done+' of '+ex.sets.length+'</span>'+
       '<button type="button" class="g-menu" data-act="menu" aria-expanded="'+(ui.menu===i)+'" aria-label="Options for '+esc(ex.name)+'"><i></i><i></i><i></i></button></div>';
    if(ui.menu===i){
      h+='<div class="g-menurow">'+
        '<button type="button" data-act="ex-up"'+(i===0?' disabled':'')+'>Move up</button>'+
        '<button type="button" data-act="ex-down"'+(i===total-1?' disabled':'')+'>Move down</button>'+
        '<button type="button" data-act="ex-note">Note</button>'+
        '<button type="button" data-act="ex-remove">Remove</button></div>';
    }
    if(ex.notes||ui.noteOpen[i]){
      h+='<textarea class="g-note" data-f="note" rows="2" aria-label="Note for '+esc(ex.name)+'" placeholder="Note for this exercise">'+esc(ex.notes||'')+'</textarea>';
    }
    h+='<p class="quiet g-last">'+lastLine(prev)+'</p>';
    h+='<div class="g-table"><div class="g-th" aria-hidden="true"><span>Set</span><span>Previous</span><span>kg</span><span>Reps</span><span>Done</span></div>';
    var num=0;
    ex.sets.forEach(function(s,j){if(s.type!=='warmup')num++;h+=rowHtml(i,j,s,prev,num);});
    h+='</div>';
    h+='<button type="button" class="g-addset" data-act="add-set">+ Add set</button>';
    return h+'</section>';
  }
  function liveHtml(){
    var h='<div class="g-bar">'+
      '<button type="button" class="cd g-title" data-act="rename" aria-label="Workout name: '+esc(active.title)+'. Tap to rename"><span>'+esc(active.title)+'</span></button>'+
      '<span class="cd g-clock" id="g-clock" aria-label="Time in workout">'+esc(clockText())+'</span>'+
      '<button type="button" class="cta g-finish" data-act="finish">Finish</button></div>';
    if(ui.msg) h+='<p class="g-msg '+(ui.msgBad?'g-bad':'g-ok')+'" role="status">'+esc(ui.msg)+'</p>';
    if(!active.exercises.length) h+='<p class="lede">Nothing in this workout yet. Add your first exercise.</p>';
    active.exercises.forEach(function(ex,i){h+=exHtml(ex,i,active.exercises.length);});
    h+='<button type="button" class="cta g-cta g-addex" data-act="add-ex">Add exercise</button>';
    h+='<button type="button" class="g-plain" data-act="discard">Discard workout</button>';
    return h;
  }

  /* ---------- summary ---------- */
  function summaryHtml(){
    var r=ui.result, s=r.summary, w=r.workout;
    var rt=active&&active.routineId?routines.filter(function(x){return x.id===active.routineId;})[0]:null;
    var rtChanged=false;
    if(rt){try{rtChanged=!!G.routineChanged(rt,w);}catch(e){rtChanged=false;}}
    var h='<h2>'+esc(w.title)+', done</h2>';
    h+='<div class="mac g-sum">'+
      '<div><b>'+(ui.untimed?'n/a':esc(G.fmtDuration(s.durationMs)))+'</b><span>'+(ui.untimed?'not timed':'duration')+'</span></div>'+
      '<div><b>'+esc(Math.round(s.volume).toLocaleString('en-GB'))+'</b><span>kg lifted</span></div>'+
      '<div><b>'+s.sets+'</b><span>'+(s.sets===1?'set':'sets')+'</span></div></div>';
    h+='<p class="quiet">'+s.exercises+(s.exercises===1?' exercise':' exercises')+' on '+esc(dayLabel(w.start))+'.'+(ui.dropped?' '+ui.dropped+(ui.dropped===1?' unticked set is':' unticked sets are')+' left out.':'')+'</p>';
    if(s.records&&s.records.length){
      h+='<p class="group">Records</p><div class="rows g-recrows">'+s.records.map(function(x){
        var val=x.type==='reps'?x.value+' reps':kgTxt(Math.round(x.value*10)/10)+' kg';
        return '<div class="rowstat"><span class="a">'+esc(x.name)+'</span><span class="b">'+esc(val)+'</span><span class="c">'+esc(x.label)+'</span></div>';
      }).join('')+'</div>';
    } else {
      h+='<p class="quiet">No records this time. Matching last time on a cut is a win.</p>';
    }
    if(rt&&rtChanged){
      h+='<p class="g-q">This was not quite the '+esc(rt.title)+' routine as saved. Change the routine to match?</p>'+
        '<div class="chips g-choice">'+
        '<button type="button" data-act="rt-choice" data-v="update" aria-pressed="'+(ui.rtChoice==='update')+'">Update routine</button>'+
        '<button type="button" data-act="rt-choice" data-v="keep" aria-pressed="'+(ui.rtChoice==='keep')+'">Keep routine as it was</button></div>';
    } else if(!rt){
      h+='<div class="chips g-choice"><button type="button" data-act="save-as" aria-pressed="'+ui.saveAs+'">Save as a routine</button></div>';
      if(ui.saveAs) h+='<label class="g-lab" for="g-rtname">Routine name</label><input class="g-in" id="g-rtname" type="text" maxlength="30" autocomplete="off" value="'+esc(w.title==='Workout'?'':w.title)+'" placeholder="For example Legs">';
    }
    if(ui.msg) h+='<p class="g-msg '+(ui.msgBad?'g-bad':'g-ok')+'" role="status">'+esc(ui.msg)+'</p>';
    h+='<button type="button" class="cta g-cta" data-act="save-workout">Save workout</button>';
    h+='<button type="button" class="g-ghost" data-act="back">Back</button>';
    return h;
  }

  /* ---------- routine editor ---------- */
  function routineHtml(){
    var d=ui.draft;
    var h='<h2>'+(ui.draftNew?'New routine':'Edit routine')+'</h2>';
    h+='<label class="g-lab" for="g-rttitle">Name</label><input class="g-in" id="g-rttitle" data-f="rt-title" type="text" maxlength="30" autocomplete="off" value="'+esc(d.title)+'" placeholder="For example Legs">';
    if(!d.exercises.length) h+='<p class="quiet">No exercises yet.</p>';
    h+='<div class="g-rtlist">'+d.exercises.map(function(x,i){
      return '<div class="g-rtex" data-i="'+i+'"><b>'+esc(x.name)+'</b><div class="g-rtctl">'+
        '<button type="button" data-act="rt-less" aria-label="One set fewer for '+esc(x.name)+'"'+(x.sets<=1?' disabled':'')+'>&minus;</button>'+
        '<span class="cd g-rtsets">'+(+x.sets||1)+(x.sets===1?' set':' sets')+'</span>'+
        '<button type="button" data-act="rt-more" aria-label="One set more for '+esc(x.name)+'"'+(x.sets>=10?' disabled':'')+'>+</button>'+
        '<button type="button" data-act="rt-up" aria-label="Move '+esc(x.name)+' up"'+(i===0?' disabled':'')+'>&uarr;</button>'+
        '<button type="button" data-act="rt-down" aria-label="Move '+esc(x.name)+' down"'+(i===d.exercises.length-1?' disabled':'')+'>&darr;</button>'+
        '<button type="button" data-act="rt-del" aria-label="Remove '+esc(x.name)+'">&times;</button>'+
      '</div></div>';
    }).join('')+'</div>';
    h+='<button type="button" class="g-ghost" data-act="rt-add">Add exercise</button>';
    if(ui.msg) h+='<p class="g-msg '+(ui.msgBad?'g-bad':'g-ok')+'" role="status">'+esc(ui.msg)+'</p>';
    h+='<button type="button" class="cta g-cta" data-act="rt-save">Save routine</button>';
    h+='<button type="button" class="g-ghost" data-act="rt-cancel">Cancel</button>';
    if(!ui.draftNew) h+='<button type="button" class="g-plain" data-act="rt-delete">Delete routine</button>';
    return h;
  }

  function render(){
    var sc=sec.parentElement, top=sc?sc.scrollTop:0;
    if(ui.view==='live'&&!active) ui.view='idle';
    pane.innerHTML=ui.view==='live'?liveHtml():ui.view==='summary'?summaryHtml():ui.view==='routine'?routineHtml():idleHtml();
    syncLiveClass();
    if(sc) sc.scrollTop=top;
  }
  function go(view){ui.view=view;render();if(sec.parentElement)sec.parentElement.scrollTop=0;}

  /* ---------- overlays (set type sheet, exercise picker) ---------- */
  var overlay=null;
  function closeOverlay(){if(overlay){overlay.remove();overlay=null;}}
  function openOverlay(cls,html){
    closeOverlay();
    overlay=document.createElement('div');
    overlay.className='g-overlay '+cls;
    overlay.innerHTML=html;
    document.body.appendChild(overlay);
    return overlay;
  }
  document.addEventListener('keydown',function(e){if(e.key==='Escape')closeOverlay();});

  function openTypeSheet(i,j){
    var s=active.exercises[i].sets[j];
    var names={normal:'Normal',warmup:'Warm-up (W)',failure:'Failure (F)',drop:'Drop set (D)'};
    var h='<div class="g-sheet" role="dialog" aria-label="Set type"><p class="cd g-sheethead">'+esc(active.exercises[i].name)+', set '+(j+1)+'</p>';
    G.SET_TYPES.forEach(function(t){
      h+='<button type="button" data-type="'+t+'" aria-pressed="'+(s.type===t)+'">'+names[t]+'</button>';
    });
    h+='<button type="button" class="g-danger" data-remove="1">Remove set</button><button type="button" class="g-cancel" data-close="1">Cancel</button></div>';
    var o=openOverlay('g-sheetwrap',h);
    o.addEventListener('click',function(e){
      if(e.target===o){closeOverlay();return;}
      var b=e.target.closest('button');if(!b)return;
      if(b.dataset.type){
        active=G.updateSet(active,i,j,{type:b.dataset.type});
        if(b.dataset.type==='warmup') delete ui.recs[i+':'+j];
      } else if(b.dataset.remove){
        if(active.exercises[i].sets[j].done&&!confirm('Remove this ticked set?')) return;
        active=G.removeSet(active,i,j);
        shiftRecsSet(i,j);
      }
      ui.rowMsg=null;
      closeOverlay();saveActive();render();
    });
  }

  function pickerList(q,inUse){
    var h='',ql=q.trim().toLowerCase(),any=false;
    var groups=Object.keys(G.EXERCISES).map(function(g){return [g,G.EXERCISES[g]];});
    if(custom.length) groups.push(['Your own',custom]);
    groups.forEach(function(g){
      var items=g[1].filter(function(n){return !ql||n.toLowerCase().indexOf(ql)>=0;});
      if(!items.length) return;
      any=true;
      h+='<p class="group">'+esc(g[0])+'</p>';
      items.forEach(function(n){
        h+='<button type="button" class="g-pick" data-name="'+esc(n)+'"><span>'+esc(n)+'</span>'+(inUse.indexOf(n)>=0?'<small>already in</small>':'')+'</button>';
      });
    });
    if(!any) h+='<p class="quiet g-pickempty">Nothing matches. Add it as your own below.</p>';
    var t=q.trim();
    h+='<button type="button" class="g-ghost g-pickown" data-own="1">'+(t?'Add "'+esc(t)+'" as your own':'Add your own exercise')+'</button>';
    return h;
  }
  function openPicker(onPick,inUse){
    var o=openOverlay('g-pickwrap',
      '<div class="g-picker" role="dialog" aria-label="Add exercise">'+
      '<div class="g-pickhead"><b class="cd">Add exercise</b><button type="button" class="g-pickclose" data-close="1">Close</button></div>'+
      '<div class="g-picksearch"><input class="g-in" id="g-search" type="search" autocomplete="off" autocapitalize="off" placeholder="Search exercises" aria-label="Search exercises"></div>'+
      '<div class="g-picklist" id="g-picklist">'+pickerList('',inUse)+'</div></div>');
    var inp=o.querySelector('#g-search'), list=o.querySelector('#g-picklist');
    inp.addEventListener('input',function(){list.innerHTML=pickerList(inp.value,inUse);list.scrollTop=0;});
    o.addEventListener('click',function(e){
      var b=e.target.closest('button');if(!b)return;
      if(b.dataset.close){closeOverlay();return;}
      var name=null;
      if(b.dataset.own){
        name=inp.value.trim()||(prompt('Name of the exercise')||'').trim();
        if(!name) return;
        name=name.replace(/\s+/g,' ').slice(0,40);
        var all=allNames().concat(custom), hit=all.filter(function(n){return n.toLowerCase()===name.toLowerCase();})[0];
        if(hit) name=hit;
        else {custom=custom.concat([name]);G.store.saveCustom(custom);}
      } else if(b.dataset.name){
        name=b.dataset.name;
      }
      if(name){closeOverlay();onPick(name);}
    });
  }

  /* records map upkeep when rows move */
  function shiftRecsSet(i,j){
    var out={};
    Object.keys(ui.recs).forEach(function(k){
      var p=k.split(':'),a=+p[0],b=+p[1];
      if(a!==i){out[k]=ui.recs[k];return;}
      if(b===j) return;
      out[a+':'+(b>j?b-1:b)]=ui.recs[k];
    });
    ui.recs=out;
  }
  function remapRecsEx(fn){
    var out={};
    Object.keys(ui.recs).forEach(function(k){
      var p=k.split(':'),a=fn(+p[0]);
      if(a!=null) out[a+':'+p[1]]=ui.recs[k];
    });
    ui.recs=out;
    var no={};
    Object.keys(ui.noteOpen).forEach(function(k){var a=fn(+k);if(a!=null)no[a]=true;});
    ui.noteOpen=no;
  }
  function rebuildRecs(){
    ui.recs={};
    if(!active) return;
    active.exercises.forEach(function(ex,i){ex.sets.forEach(function(s,j){
      if(!s.done) return;
      try{var r=G.recordsForSet(workouts,active,i,j);if(r&&r.length)ui.recs[i+':'+j]=r;}catch(e){}
    });});
  }

  /* ---------- starting, finishing ---------- */
  function begin(routine){
    var now=Date.now();
    if(ui.pendingDate&&ui.pendingDate!==todayIso()) now=noonOf(ui.pendingDate);
    active=G.startWorkout({routine:routine||null,workouts:workouts,now:now});
    ui.pendingDate=null;ui.recs={};ui.rowMsg=null;ui.menu=-1;ui.noteOpen={};
    flash('');
    saveActive();
    go('live');
  }
  function tryFinish(){
    var now=Date.now();
    ui.untimed=isUntimed();
    if(ui.untimed) now=active.start+HOUR;
    var res=null;
    try{res=G.finishWorkout(active,now,workouts);}catch(e){res=null;}
    if(!res){flash('Tick at least one set before you finish.',true);render();if(sec.parentElement)sec.parentElement.scrollTop=0;return;}
    var open=0;
    active.exercises.forEach(function(ex){ex.sets.forEach(function(s){if(!s.done)open++;});});
    ui.result=res;ui.dropped=open;ui.rtChoice='keep';ui.saveAs=false;
    flash('');
    go('summary');
  }
  function saveWorkout(){
    var res=ui.result,w=res.workout;
    if(active.routineId){
      var idx=-1;
      routines.forEach(function(r,i){if(r.id===active.routineId)idx=i;});
      if(idx>=0&&ui.rtChoice==='update'){
        var upd=G.routineFromWorkout(w,routines[idx].id,routines[idx].title);
        routines=routines.slice();routines[idx]=upd;
        G.store.saveRoutines(routines);
      }
    } else if(ui.saveAs){
      var el=document.getElementById('g-rtname'), name=el?el.value.trim().replace(/\s+/g,' '):'';
      if(!name){flash('Give the routine a name, or untick "Save as a routine".',true);render();return;}
      var id=uid();
      var rt=G.routineFromWorkout(w,id,name);
      routines=routines.concat([rt]);
      G.store.saveRoutines(routines);
      w=Object.assign({},w,{routineId:id,title:w.title==='Workout'?name:w.title});
    }
    /* read again first so a workout saved elsewhere is not overwritten, and keep the session if the phone refuses the write */
    var latest=G.store.load().workouts.filter(function(x){return x.id!==w.id;}).concat([w]);
    if(G.store.saveWorkouts(latest)===false){flash('Could not save: the phone storage is full or blocked. Your workout is still open, nothing is lost.',true);render();return;}
    workouts=latest;
    active=null;G.store.saveActive(null);
    var s=res.summary;
    flash('Saved: '+w.title+', '+s.sets+(s.sets===1?' set':' sets')+(ui.untimed?'':' in '+G.fmtDuration(s.durationMs))+(s.records&&s.records.length?', '+s.records.length+(s.records.length===1?' record':' records'):'')+'.');
    ui.result=null;ui.recs={};ui.rowMsg=null;ui.menu=-1;ui.noteOpen={};
    changed();
    go('idle');
  }

  /* ---------- events ---------- */
  function ctx(el){
    var row=el.closest('.g-row'), ex=el.closest('.g-ex');
    return {i:ex?+ex.dataset.ex:-1, j:row?+row.dataset.set:-1};
  }
  function setNotes(i,text){
    var exs=active.exercises.slice();
    exs[i]=Object.assign({},exs[i],{notes:text});
    active=Object.assign({},active,{exercises:exs});
  }

  pane.addEventListener('focusin',function(e){
    var t=e.target;
    if(t.classList&&t.classList.contains('g-num')&&!t.readOnly){
      setTimeout(function(){try{t.select();}catch(x){}},0);
    }
  });
  pane.addEventListener('keydown',function(e){
    if(e.key==='Enter'&&e.target.classList&&e.target.classList.contains('g-num')) e.target.blur();
  });
  pane.addEventListener('input',function(e){
    var t=e.target,f=t.dataset?t.dataset.f:null;
    if(!f) return;
    if(f==='rt-title'){ui.draft.title=t.value;return;}
    if(!active) return;
    var c=ctx(t);
    if(f==='note'){setNotes(c.i,t.value);saveActive();return;}
    if(c.i<0||c.j<0) return;
    var raw=t.value.replace(',','.').trim(), patch={};
    if(f==='kg'){
      var kg=parseFloat(raw);
      patch.kg=(raw===''||isNaN(kg)||kg<0)?null:Math.round(kg*100)/100;
    } else {
      var reps=parseInt(raw,10);
      patch.reps=(raw===''||isNaN(reps)||reps<0)?null:reps;
    }
    active=G.updateSet(active,c.i,c.j,patch);
    saveActive();
    if(ui.rowMsg&&ui.rowMsg.ex===c.i&&ui.rowMsg.set===c.j){
      ui.rowMsg=null;
      var m=t.closest('.g-row').querySelector('.g-rowmsg');if(m)m.remove();
    }
  });

  pane.addEventListener('click',function(e){
    var b=e.target.closest('[data-act]');
    if(!b||b.disabled) return;
    var act=b.dataset.act, c=ctx(b), i=c.i, j=c.j;
    switch(act){
      /* idle */
      case 'start-empty': begin(null); break;
      case 'start-rt': {
        var rt=routines.filter(function(r){return r.id===b.dataset.id;})[0];
        if(rt) begin(rt);
        break;
      }
      case 'cancel-date': ui.pendingDate=null;render(); break;
      case 'new-rt': ui.draft={id:uid(),title:'',exercises:[]};ui.draftNew=true;flash('');go('routine'); break;
      case 'edit-rt': {
        var r0=routines.filter(function(r){return r.id===b.dataset.id;})[0];
        if(!r0) break;
        ui.draft={id:r0.id,title:r0.title,exercises:r0.exercises.map(function(x){return {name:x.name,sets:x.sets};})};
        ui.draftNew=false;flash('');go('routine');
        break;
      }
      /* routine editor */
      case 'rt-less': case 'rt-more': case 'rt-up': case 'rt-down': case 'rt-del': {
        var k=+b.closest('.g-rtex').dataset.i, list=ui.draft.exercises;
        if(act==='rt-less') list[k].sets=Math.max(1,list[k].sets-1);
        if(act==='rt-more') list[k].sets=Math.min(10,list[k].sets+1);
        if(act==='rt-up'&&k>0){var a=list[k-1];list[k-1]=list[k];list[k]=a;}
        if(act==='rt-down'&&k<list.length-1){var z=list[k+1];list[k+1]=list[k];list[k]=z;}
        if(act==='rt-del') list.splice(k,1);
        render();
        break;
      }
      case 'rt-add':
        openPicker(function(name){ui.draft.exercises.push({name:name,sets:2});render();},ui.draft.exercises.map(function(x){return x.name;}));
        break;
      case 'rt-save': {
        var title=ui.draft.title.trim().replace(/\s+/g,' ');
        if(!title){flash('Give the routine a name.',true);render();break;}
        if(!ui.draft.exercises.length){flash('Add at least one exercise.',true);render();break;}
        var saved={id:ui.draft.id,title:title,exercises:ui.draft.exercises.map(function(x){return {name:x.name,sets:x.sets};})};
        var found=false;
        routines=routines.map(function(r){if(r.id===saved.id){found=true;return saved;}return r;});
        if(!found) routines=routines.concat([saved]);
        G.store.saveRoutines(routines);
        ui.draft=null;flash('Routine saved: '+title+'.');
        changed();go('idle');
        break;
      }
      case 'rt-cancel': ui.draft=null;flash('');go('idle'); break;
      case 'rt-delete':
        if(!confirm('Delete the routine "'+ui.draft.title+'"? Your logged workouts stay.')) break;
        routines=routines.filter(function(r){return r.id!==ui.draft.id;});
        G.store.saveRoutines(routines);
        ui.draft=null;flash('Routine deleted.');
        changed();go('idle');
        break;
      /* live */
      case 'rename': {
        var t=prompt('Workout name',active.title);
        if(t!=null&&t.trim()){active=Object.assign({},active,{title:t.trim().replace(/\s+/g,' ').slice(0,30)});saveActive();render();}
        break;
      }
      case 'finish': tryFinish(); break;
      case 'menu': ui.menu=(ui.menu===i?-1:i);render(); break;
      case 'ex-up': case 'ex-down': {
        var dir=act==='ex-up'?-1:1, to=i+dir;
        if(to<0||to>=active.exercises.length) break;
        active=G.moveExercise(active,i,dir);
        remapRecsEx(function(a){return a===i?to:a===to?i:a;});
        ui.menu=to;ui.rowMsg=null;saveActive();render();
        break;
      }
      case 'ex-note': {
        ui.noteOpen[i]=true;ui.menu=-1;render();
        var ta=pane.querySelector('.g-ex[data-ex="'+i+'"] .g-note');if(ta)ta.focus();
        break;
      }
      case 'ex-remove': {
        var ex=active.exercises[i];
        if(ex.sets.some(function(s){return s.done;})&&!confirm('Remove '+ex.name+' and its ticked sets from this workout?')) break;
        active=G.removeExercise(active,i);
        remapRecsEx(function(a){return a===i?null:a>i?a-1:a;});
        ui.menu=-1;ui.rowMsg=null;saveActive();render();
        break;
      }
      case 'type': openTypeSheet(i,j); break;
      case 'copy': {
        var prev=prevOf(active.exercises[i].name), p=prev&&prev.sets?prev.sets[j]:null;
        if(!p||active.exercises[i].sets[j].done) break;
        active=G.updateSet(active,i,j,{kg:p.kg,reps:p.reps});
        ui.rowMsg=null;saveActive();render();
        break;
      }
      case 'tick': {
        var was=active.exercises[i].sets[j].done;
        var res=G.toggleDone(active,i,j,workouts);
        var now=res.active.exercises[i].sets[j].done;
        active=res.active;
        if(!was&&!now){
          ui.rowMsg={ex:i,set:j,text:'Enter kg and reps first.'};
          render();
          var row=pane.querySelector('.g-ex[data-ex="'+i+'"] .g-row[data-set="'+j+'"]');
          if(row){row.classList.add('g-shake');}
          break;
        }
        ui.rowMsg=null;
        if(now&&res.records&&res.records.length) ui.recs[i+':'+j]=res.records;
        else delete ui.recs[i+':'+j];
        if(ui.msgBad) flash('');
        saveActive();render();
        break;
      }
      case 'add-set':
        active=G.addSet(active,i);ui.rowMsg=null;saveActive();render();
        break;
      case 'add-ex':
        openPicker(function(name){
          active=G.addExercise(active,name,workouts);
          ui.menu=-1;saveActive();render();
          var last=pane.querySelector('.g-ex:last-of-type');
          if(last&&last.scrollIntoView) last.scrollIntoView({block:'start'});
        },active.exercises.map(function(x){return x.name;}));
        break;
      case 'discard':
        if(!confirm('Discard this workout? Nothing from it is kept.')) break;
        active=null;G.store.saveActive(null);
        ui.recs={};ui.rowMsg=null;ui.menu=-1;ui.noteOpen={};
        flash('Workout discarded.');
        go('idle');
        break;
      /* summary */
      case 'rt-choice': ui.rtChoice=b.dataset.v;render(); break;
      case 'save-as': ui.saveAs=!ui.saveAs;flash('');render();if(ui.saveAs){var n=document.getElementById('g-rtname');if(n)n.focus();} break;
      case 'save-workout': saveWorkout(); break;
      case 'back': ui.result=null;flash('');go('live'); break;
    }
  });

  /* "Log on this day" from the History pane */
  document.addEventListener('gym:logday',function(e){
    var d=e&&e.detail?e.detail.d:null;
    if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    closeOverlay();
    showPane('workout');
    if(active&&d===todayIso()){ui.view=ui.view==='idle'?'live':ui.view;render();return;}
    if(active){
      if(!confirm('A workout is in progress. Discard it and log '+dayLabel(d)+' instead?')){ui.view=ui.view==='idle'?'live':ui.view;render();return;}
      active=null;G.store.saveActive(null);ui.recs={};ui.result=null;
    }
    ui.draft=null;
    ui.pendingDate=(d===todayIso())?null:d;
    flash('');
    go('idle');
  });

  /* if another part of the app changes the stored data (a backup import reloads the page, so this is only a safety net) */
  document.addEventListener('gym:changed',function(){
    try{
      var fresh=G.store.load();
      if(fresh&&Array.isArray(fresh.workouts)) workouts=fresh.workouts;
      if(fresh&&Array.isArray(fresh.routines)&&ui.view!=='routine') routines=fresh.routines;
      if(ui.view==='idle') render();
    }catch(x){}
  });

  setInterval(function(){
    if(!active||ui.view!=='live') return;
    var el=document.getElementById('g-clock');
    if(el){var t=clockText();if(el.textContent!==t)el.textContent=t;}
  },1000);

  rebuildRecs();
  render();
})();
