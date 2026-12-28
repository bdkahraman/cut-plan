/* Gym screen: a log per day. Pick a day in the calendar, pick a routine, type kg and reps. Everything saves as you type.
   Fills #s-gym. All rules and storage go through window.GymCore; charts through window.CutChart when it is there. */
(function(){
  'use strict';
  var G=window.GymCore, host=document.getElementById('s-gym');
  if(!host) return;
  if(!G){host.innerHTML='<h1>Gym</h1><p class="quiet">The gym log could not be loaded. Close the app and open it again.</p>';return;}

  /* ---------- helpers ---------- */
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function pad(n){return (n<10?'0':'')+n;}
  var DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], DOWL=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  var MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
  function iso(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
  function today(){return iso(new Date());}
  function parse(s){var p=String(s).split('-');return new Date(+p[0],+p[1]-1,+p[2]);}
  function yearTail(d){return d.getFullYear()===new Date().getFullYear()?'':' '+d.getFullYear();}
  function dShort(s){var d=parse(s);return DOW[d.getDay()]+' '+d.getDate()+' '+MON[d.getMonth()].slice(0,3)+yearTail(d);}
  function dLong(s){var d=parse(s);return DOWL[d.getDay()]+' '+d.getDate()+' '+MON[d.getMonth()]+yearTail(d);}
  function num(n){return G.fmtKg(n);}
  function half(n){return String(Math.round(n*2)/2);}
  function big(n){var r=Math.round(n);try{return r.toLocaleString('en-GB');}catch(e){return String(r);}}
  function plural(n,w){return n+' '+w+(n===1?'':'s');}
  function logged(s){return G.isLogged(s);}
  function loggedSets(e){return (e.sets||[]).filter(logged);}
  /* "78 × 6, 73 × 6" and "30 × 8, 8" when the weight repeats; BW for bodyweight */
  function setsText(sets){
    var parts=[],cur=null;
    sets.forEach(function(s){
      if(cur&&cur.kg===s.kg) cur.reps.push(s.reps); else {cur={kg:s.kg,reps:[s.reps]};parts.push(cur);}
    });
    return parts.map(function(p){return (p.kg>0?num(p.kg):'BW')+' × '+p.reps.join(', ');}).join(', ');
  }
  function mondayOf(s){var d=parse(s),k=(d.getDay()+6)%7;d.setDate(d.getDate()-k);return iso(d);}

  /* ---------- state ---------- */
  var data=G.store.load()||{};
  var workouts=data.workouts||[], routines=data.routines||[], custom=data.custom||[];
  var t0=parse(today());
  var ui={pane:'log',view:'day',y:t0.getFullYear(),m:t0.getMonth(),sel:today(),choose:false,draft:null,pex:null,metric:'weight',msg:''};
  var charts=[];

  function changed(){try{document.dispatchEvent(new CustomEvent('gym:changed'));}catch(e){}}
  function saveW(){
    var ok=G.store.saveWorkouts(workouts)!==false;
    ui.msg=ok?'':'Could not save: the phone storage is full or blocked.';
    var m=document.getElementById('g-savemsg'); if(m){m.textContent=ui.msg;m.hidden=!ui.msg;}
    changed();
    return ok;
  }
  function saveR(){G.store.saveRoutines(routines);changed();}
  function dayLogs(d){return workouts.filter(function(w){return w.d===d;}).sort(function(a,b){return (a.start||0)-(b.start||0);});}
  /* a log that was opened and left empty is dropped once you move to another day */
  function prune(keepD){
    var before=workouts.length;
    workouts=workouts.filter(function(w){return w.d===keepD||G.loggedCount(w)>0;});
    if(workouts.length!==before) saveW();
  }
  function replaceW(w){workouts=workouts.map(function(x){return x.id===w.id?w:x;});}
  function findW(id){for(var i=0;i<workouts.length;i++) if(workouts[i].id===id) return workouts[i];return null;}

  /* ---------- routine colours ---------- */
  var PALETTE=[['var(--coral)','#fff'],['var(--blue)','#03203D'],['#fff','#03203D'],['#BCD6EA','#03203D'],['#F4A6A8','#03203D'],['#3E77A8','#fff']];
  var OTHER=['#7F97AE','#03203D'];
  function colourOf(w){
    for(var i=0;i<routines.length;i++) if(routines[i].id===w.routineId) return PALETTE[i%PALETTE.length];
    return OTHER;
  }
  function ownNames(){
    var seen={},out=[];
    Object.keys(G.EXERCISES).forEach(function(g){G.EXERCISES[g].forEach(function(n){seen[n.toLowerCase()]=1;});});
    custom.forEach(function(n){if(!seen[n.toLowerCase()]){seen[n.toLowerCase()]=1;out.push(n);}});
    return out;                                         /* the user's own names that are not in the library */
  }

  /* ---------- shell ---------- */
  host.innerHTML='<h1>Gym</h1>'+
    '<div class="seg g-seg" id="g-seg" role="group" aria-label="Gym views">'+
      '<button type="button" data-pane="log" aria-pressed="true">Log</button>'+
      '<button type="button" data-pane="progress" aria-pressed="false">Progress</button></div>'+
    '<div class="g-pane" id="g-pane-log"></div><div class="g-pane" id="g-pane-progress" hidden></div>';
  var pLog=document.getElementById('g-pane-log'), pProg=document.getElementById('g-pane-progress');

  function showPane(p){
    ui.pane=p;
    Array.prototype.forEach.call(document.querySelectorAll('#g-seg button'),function(b){b.setAttribute('aria-pressed',String(b.dataset.pane===p));});
    pLog.hidden=p!=='log'; pProg.hidden=p!=='progress';
    if(p==='log') renderLog(); else renderProg();
    try{document.dispatchEvent(new CustomEvent('gym:pane',{detail:{pane:p}}));}catch(e){}
  }

  /* ---------- calendar ---------- */
  function calHtml(){
    var first=new Date(ui.y,ui.m,1), lead=(first.getDay()+6)%7, n=new Date(ui.y,ui.m+1,0).getDate(), td=today();
    var h='<div class="g-calhead"><button type="button" data-nav="-1" aria-label="Previous month">‹</button><b class="cd">'+MON[ui.m]+' '+ui.y+'</b><button type="button" data-nav="1" aria-label="Next month">›</button></div>';
    h+='<div class="g-cal"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>';
    for(var i=0;i<lead;i++) h+='<i></i>';
    var other=false,count=0;
    for(var d=1;d<=n;d++){
      var s=ui.y+'-'+pad(ui.m+1)+'-'+pad(d);
      var logs=dayLogs(s).filter(function(w){return G.loggedCount(w)>0;});
      var st='',cls='',label=dLong(s);
      if(logs.length){
        count++;
        var c1=colourOf(logs[0]), c2=logs.length>1?colourOf(logs[logs.length-1]):c1;
        st=' style="background:'+(c1[0]===c2[0]?c1[0]:'linear-gradient(135deg,'+c1[0]+' 50%,'+c2[0]+' 50%)')+';color:'+c1[1]+'"';
        cls=' g-on';
        logs.forEach(function(w){if(colourOf(w)===OTHER) other=true;});
        label+=', '+logs.map(function(w){return w.title;}).join(' and ');
      }
      h+='<button type="button" class="cd'+cls+(s===td?' g-today':'')+(s===ui.sel?' g-sel':'')+'" data-day="'+s+'"'+st+' aria-label="'+esc(label)+'"'+(s===ui.sel?' aria-current="date"':'')+'>'+d+'</button>';
    }
    h+='</div>';
    var leg=routines.map(function(r,i){return '<span><i style="background:'+PALETTE[i%PALETTE.length][0]+'"></i>'+esc(r.title)+'</span>';});
    if(other) leg.push('<span><i style="background:'+OTHER[0]+'"></i>Other</span>');
    h+='<div class="g-legend">'+leg.join('')+'<span class="g-legn">'+plural(count,'gym day')+' this month</span></div>';
    return h;
  }
  function refreshCal(){var c=document.getElementById('g-calbox'); if(c) c.innerHTML=calHtml();}

  /* ---------- the selected day ---------- */
  function lastLine(name,d){
    var p=G.previousForDay(workouts,name,d);
    return {prev:p,html:p?'Last time, <b>'+esc(dShort(p.d))+'</b>: '+esc(setsText(p.sets)):'First time logging this one.'};
  }
  function recTags(w,ei,si){
    var r=[];
    try{r=G.recordsForSet(workouts,w,ei,si)||[];}catch(e){r=[];}
    return r.map(function(x){return '<span class="tag">'+esc(x.label)+'</span>';}).join('');
  }
  function rowHtml(w,ei,si,prev){
    var e=w.exercises[ei], s=e.sets[si];
    var p=prev&&prev.sets.length?prev.sets[Math.min(si,prev.sets.length-1)]:null;
    var bw=logged(s)&&s.kg===0;
    var kgVal=(typeof s.kg==='number'&&s.kg!==0)?num(s.kg):'';
    var kgPh=bw?'BW':(p?(p.kg>0?num(p.kg):'BW'):'');
    var repsVal=typeof s.reps==='number'?String(s.reps):'';
    var tags=logged(s)?recTags(w,ei,si):'';
    return '<div class="g-row'+(logged(s)?' g-logged':'')+'" data-w="'+esc(w.id)+'" data-ex="'+ei+'" data-set="'+si+'">'+
      '<span class="g-setno cd">'+(si+1)+'</span>'+
      '<input class="g-num cd" data-f="kg" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="next" maxlength="6" aria-label="'+esc(e.name)+', set '+(si+1)+', kilograms" placeholder="'+esc(kgPh)+'" value="'+esc(kgVal)+'">'+
      '<input class="g-num cd" data-f="reps" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="next" maxlength="3" aria-label="'+esc(e.name)+', set '+(si+1)+', reps" placeholder="'+(p?p.reps:'')+'" value="'+esc(repsVal)+'">'+
      '<button type="button" class="g-x" data-act="rm-set" aria-label="Remove set '+(si+1)+' of '+esc(e.name)+'">×</button>'+
      '<div class="g-recs">'+tags+'</div></div>';
  }
  function exHtml(w,ei){
    var e=w.exercises[ei], L=lastLine(e.name,w.d);
    var h='<div class="g-ex" data-w="'+esc(w.id)+'" data-ex="'+ei+'">'+
      '<div class="g-exhead"><button type="button" class="g-exname cd" data-act="hist" data-name="'+esc(e.name)+'"><span>'+esc(e.name)+'</span><small>History ›</small></button>'+
      '<button type="button" class="g-x g-exx" data-act="rm-ex" aria-label="Remove '+esc(e.name)+' from this day">×</button></div>'+
      '<p class="quiet g-last">'+L.html+'</p>'+
      '<div class="g-th"><span>Set</span><span>kg</span><span>Reps</span><span></span></div>';
    for(var si=0;si<e.sets.length;si++) h+=rowHtml(w,ei,si,L.prev);
    h+='<button type="button" class="g-addset" data-act="add-set">+ Set</button></div>';
    return h;
  }
  function chooserHtml(first){
    var h='<p class="g-q">'+(first?'What are you training?':'Add another routine to this day')+'</p><div class="g-choose">';
    routines.forEach(function(r,i){
      var names=r.exercises.map(function(x){return x.name;}).join(', ');
      h+='<button type="button" class="g-pickrt" data-act="start" data-rt="'+esc(r.id)+'"><i style="background:'+PALETTE[i%PALETTE.length][0]+'"></i><b class="cd">'+esc(r.title)+'</b><span>'+esc(names||'No exercises yet')+'</span></button>';
    });
    h+='<button type="button" class="g-pickrt" data-act="start" data-rt=""><i style="background:'+OTHER[0]+'"></i><b class="cd">Something else</b><span>A blank log. Add any exercise you like.</span></button></div>';
    if(!first) h+='<button type="button" class="g-plain" data-act="choose-cancel">Cancel</button>';
    return h;
  }
  function dayHtml(){
    var logs=dayLogs(ui.sel), td=today();
    var h='<h2 class="g-dayname">'+esc(dLong(ui.sel))+(ui.sel===td?' <span class="tag">today</span>':'')+'</h2>'+
      '<p class="g-msg g-bad" id="g-savemsg" role="status"'+(ui.msg?'':' hidden')+'>'+esc(ui.msg)+'</p>';
    if(!logs.length){
      h+=chooserHtml(true)+'<div class="g-foot"><button type="button" class="g-plain" data-act="routines">Edit routines</button></div>';
      return h;
    }
    logs.forEach(function(w){
      var c=colourOf(w);
      h+='<div class="g-log" data-w="'+esc(w.id)+'"><div class="group g-wtitle" style="background:'+c[0]+';color:'+c[1]+'">'+esc(w.title)+'</div>';
      if(!w.exercises.length) h+='<p class="quiet g-last">Nothing here yet. Add your first exercise.</p>';
      for(var ei=0;ei<w.exercises.length;ei++) h+=exHtml(w,ei);
      h+='<button type="button" class="g-ghost g-addex" data-act="add-ex">+ Add exercise</button></div>';
    });
    h+='<p class="quiet g-hint">It saves as you type. Reps with no kg counts as bodyweight.</p>';
    if(ui.choose) h+=chooserHtml(false);
    h+='<div class="g-foot">'+(ui.choose?'':'<button type="button" class="g-plain" data-act="choose">Add another routine to this day</button>')+
      '<button type="button" class="g-plain" data-act="routines">Edit routines</button>'+
      '<button type="button" class="g-plain g-del" data-act="del-day">Delete this day\'s log</button></div>';
    return h;
  }
  function renderDay(){var b=document.getElementById('g-daybox'); if(b) b.innerHTML=dayHtml();}
  function renderLog(){
    if(ui.view==='routines'){pLog.innerHTML=routinesHtml();return;}
    if(ui.view==='editor'){pLog.innerHTML=editorHtml();return;}
    pLog.innerHTML='<div id="g-calbox">'+calHtml()+'</div><div id="g-daybox" class="g-day">'+dayHtml()+'</div>';
  }
  function selectDay(d){
    prune(d);
    ui.sel=d; ui.choose=false;
    var p=parse(d); ui.y=p.getFullYear(); ui.m=p.getMonth();
    refreshCal(); renderDay();
  }

  /* ---------- typing into a row ---------- */
  function onInput(inp){
    var row=inp.closest('.g-row'); if(!row) return;
    var w=findW(row.dataset.w); if(!w) return;
    var ei=+row.dataset.ex, si=+row.dataset.set, f=inp.dataset.f, patch={};
    var txt=inp.value.trim().replace(',','.');
    if(f==='kg'){var k=parseFloat(txt); patch.kg=(txt!==''&&/^\d*\.?\d*$/.test(txt)&&isFinite(k))?k:null;}
    else {patch.reps=/^\d+$/.test(txt)?parseInt(txt,10):null;}
    var was=G.loggedCount(w);
    w=G.setField(w,ei,si,patch);
    replaceW(w); saveW();
    var s=w.exercises[ei].sets[si], isL=logged(s);
    row.classList.toggle('g-logged',isL);
    var kgI=row.querySelector('[data-f="kg"]');
    if(kgI&&isL&&s.kg===0&&kgI.value.trim()==='') kgI.placeholder='BW';
    /* records can move between the rows of this exercise as numbers change */
    var ex=row.closest('.g-ex');
    if(ex) Array.prototype.forEach.call(ex.querySelectorAll('.g-row'),function(r){
      var j=+r.dataset.set, sj=w.exercises[ei].sets[j], box=r.querySelector('.g-recs');
      if(box) box.innerHTML=sj&&logged(sj)?recTags(w,ei,j):'';
    });
    if((was>0)!==(G.loggedCount(w)>0)) refreshCal();
  }

  /* ---------- overlays: exercise picker and exercise history ---------- */
  var overlay=null, onPick=null;
  function closeOverlay(){
    charts.forEach(function(c){try{c.destroy();}catch(e){}}); charts=[];
    if(overlay){overlay.remove();overlay=null;} onPick=null;
  }
  function pickList(q){
    var ql=q.trim().replace(/\s+/g,' ').toLowerCase(), h='', exact=false, any=false;
    var groups=[['Your own',ownNames()]].concat(Object.keys(G.EXERCISES).map(function(g){return [g,G.EXERCISES[g]];}));
    var seen={};
    groups.forEach(function(gr){
      var items=gr[1].filter(function(n){
        var l=n.toLowerCase(); if(seen[l]) return false; seen[l]=1;
        if(l===ql) exact=true;
        return !ql||l.indexOf(ql)>=0;
      });
      if(!items.length) return;
      any=true;
      h+='<div class="group">'+esc(gr[0])+'</div>'+items.map(function(n){
        var p=G.previousForDay(workouts,n,'9999-12-31');
        return '<button type="button" class="g-pick" data-name="'+esc(n)+'"><span>'+esc(n)+'</span>'+(p?'<small>'+esc(dShort(p.d))+'</small>':'')+'</button>';
      }).join('');
    });
    var name=q.trim().replace(/\s+/g,' ');
    var add=name&&!exact?'<button type="button" class="g-pick g-picknew" data-name="'+esc(name)+'" data-new="1"><span>Add “'+esc(name)+'”</span><small>new</small></button>':'';
    if(!any&&!add) h='<p class="quiet g-pickempty">Type a name to add your own exercise.</p>';
    return add+h;
  }
  function openPicker(title,cb){
    closeOverlay(); onPick=cb;
    overlay=document.createElement('div'); overlay.className='g-overlay g-pickwrap';
    overlay.innerHTML='<div class="g-picker" role="dialog" aria-label="'+esc(title)+'"><div class="g-pickhead"><b class="cd">'+esc(title)+'</b><button type="button" class="g-pickclose" data-act="close">Close</button></div>'+
      '<div class="g-picksearch"><input class="g-in" id="g-search" type="text" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" maxlength="60" placeholder="Search, or type a new name" aria-label="Search exercises or type a new name"></div>'+
      '<div class="g-picklist" id="g-picklist">'+pickList('')+'</div></div>';
    document.body.appendChild(overlay);
    var inp=overlay.querySelector('#g-search');
    inp.addEventListener('input',function(){overlay.querySelector('#g-picklist').innerHTML=pickList(inp.value);});
    inp.addEventListener('keydown',function(e){
      if(e.key!=='Enter'||!inp.value.trim()) return;
      var first=overlay.querySelector('.g-pick'); if(first) first.click();
    });
    overlay.addEventListener('click',function(e){
      if(e.target.closest('[data-act="close"]')){closeOverlay();return;}
      var b=e.target.closest('.g-pick'); if(!b) return;
      var name=b.dataset.name, cb2=onPick;
      if(b.dataset.new&&custom.map(function(x){return x.toLowerCase();}).indexOf(name.toLowerCase())<0){custom=custom.concat([name]);G.store.saveCustom(custom);}
      closeOverlay(); if(cb2) cb2(name);
    });
  }
  /* one value per day for a chart */
  var METRICS=[
    {k:'weight',t:'Heaviest weight',unit:'kg',v:function(s){return s.top?s.top.kg:0;},sum:false,note:'The heaviest set of each day.'},
    {k:'e1rm',t:'Estimated max',unit:'kg',v:function(s){return s.e1rm;},sum:false,note:'An estimate of the most you could lift once, worked out from weight and reps.'},
    {k:'setvol',t:'Best set volume',unit:'kg',v:function(s){return s.bestSetVol;},sum:false,note:'Weight times reps for your best single set.'},
    {k:'sessvol',t:'Session volume',unit:'kg',v:function(s){return s.sessionVol;},sum:true,note:'Weight times reps added up over every set that day.'}
  ];
  var REPS={k:'reps',t:'Most reps',unit:'reps',v:function(s){return s.maxReps;},sum:false,note:'The most reps in one set each day.'};
  function points(ss,mt){
    var by={},order=[];
    ss.forEach(function(s){
      var v=+mt.v(s); if(!isFinite(v)) return;
      if(by[s.d]===undefined){by[s.d]=v;order.push(s.d);} else by[s.d]=mt.sum?by[s.d]+v:Math.max(by[s.d],v);
    });
    return order.sort().map(function(d){return {t:d,v:Math.round(by[d]*100)/100};});
  }
  function drawChart(el,ss,mt){
    if(!el) return;
    var pts=points(ss,mt);
    if(window.CutChart&&typeof window.CutChart.line==='function'){
      try{
        charts.push(window.CutChart.line(el,{points:pts,unit:mt.unit,label:mt.t,decimals:mt.k==='reps'?0:1,
          empty:'Nothing logged yet.',one:'Log this on a second day to see the line.'}));
        return;
      }catch(e){}
    }
    el.innerHTML='<div class="rows">'+pts.slice().reverse().map(function(p){return '<div class="rowstat"><span class="a">'+esc(dShort(p.t))+'</span><span class="b">'+esc(num(p.v))+'</span></div>';}).join('')+'</div>';
  }
  function sessionRows(ss){
    return '<div class="rows">'+ss.slice().reverse().map(function(s){
      var rec=s.records&&s.records.length;
      return '<div class="rowstat"><span class="a">'+esc(dShort(s.d))+(rec?'<span class="tag">best</span>':'')+'</span><span class="b">'+esc(s.top.kg>0?num(s.top.kg)+' × '+s.top.reps:'BW × '+s.top.reps)+'</span><span class="c">'+esc(setsText(s.sets))+'</span></div>';
    }).join('')+'</div>';
  }
  function openHistory(name){
    closeOverlay();
    var st=G.exerciseStats(workouts,name), ss=st?st.sessions:[];
    var bw=ss.length&&ss.every(function(s){return !(s.top.kg>0);});
    overlay=document.createElement('div'); overlay.className='g-overlay g-pickwrap';
    overlay.innerHTML='<div class="g-picker" role="dialog" aria-label="'+esc(name)+' history"><div class="g-pickhead"><b class="cd">'+esc(name)+'</b><button type="button" class="g-pickclose" data-act="close">Close</button></div>'+
      '<div class="g-picklist g-histlist">'+(ss.length?
        '<div class="chart g-chart" id="g-hchart"></div><p class="quiet">'+(bw?REPS.note:METRICS[0].note)+'</p><h2>'+plural(ss.length,'session')+'</h2>'+sessionRows(ss)
        :'<p class="lede">Nothing logged for this one yet. Once you log it, every session shows up here.</p>')+'</div></div>';
    document.body.appendChild(overlay);
    overlay.addEventListener('click',function(e){if(e.target.closest('[data-act="close"]')) closeOverlay();});
    if(ss.length) drawChart(overlay.querySelector('#g-hchart'),ss,bw?REPS:METRICS[0]);
  }

  /* ---------- routines ---------- */
  function routinesHtml(){
    var h='<h2>Routines</h2><p class="quiet">A routine is the list of exercises you get when you pick it for a day.</p><div class="g-choose">';
    routines.forEach(function(r,i){
      h+='<button type="button" class="g-pickrt" data-act="edit-rt" data-rt="'+esc(r.id)+'"><i style="background:'+PALETTE[i%PALETTE.length][0]+'"></i><b class="cd">'+esc(r.title)+'</b><span>'+esc(r.exercises.map(function(x){return x.name;}).join(', ')||'No exercises yet')+'</span></button>';
    });
    h+='</div><button type="button" class="cta g-cta" data-act="new-rt">New routine</button><button type="button" class="g-ghost" data-act="rt-back">Back to the log</button>';
    return h;
  }
  function editorHtml(){
    var d=ui.draft;
    var h='<h2>'+(d.isNew?'New routine':'Edit routine')+'</h2>'+
      '<label class="g-lab" for="g-rtname">Name</label><input class="g-in" id="g-rtname" type="text" maxlength="30" autocomplete="off" placeholder="Legs" value="'+esc(d.title)+'">'+
      (d.err?'<p class="g-msg g-bad" role="alert">'+esc(d.err)+'</p>':'')+
      '<div class="g-rtlist">'+(d.exercises.length?'':'<p class="quiet">No exercises yet.</p>')+d.exercises.map(function(x,i){
        return '<div class="g-rtex" data-i="'+i+'"><b>'+esc(x.name)+'</b><div class="g-rtctl">'+
          '<button type="button" data-act="rt-less" aria-label="One set fewer for '+esc(x.name)+'"'+(x.sets<=1?' disabled':'')+'>&minus;</button>'+
          '<span class="cd g-rtsets">'+(+x.sets||1)+(x.sets===1?' set':' sets')+'</span>'+
          '<button type="button" data-act="rt-more" aria-label="One set more for '+esc(x.name)+'"'+(x.sets>=10?' disabled':'')+'>+</button>'+
          '<button type="button" data-act="rt-up" aria-label="Move '+esc(x.name)+' up"'+(i===0?' disabled':'')+'>&uarr;</button>'+
          '<button type="button" data-act="rt-down" aria-label="Move '+esc(x.name)+' down"'+(i===d.exercises.length-1?' disabled':'')+'>&darr;</button>'+
          '<button type="button" data-act="rt-del" aria-label="Remove '+esc(x.name)+'">×</button></div></div>';
      }).join('')+'</div>'+
      '<button type="button" class="g-ghost" data-act="rt-add">+ Add exercise</button>'+
      '<button type="button" class="cta g-cta" data-act="rt-save">Save routine</button>'+
      '<button type="button" class="g-ghost" data-act="rt-cancel">Cancel</button>'+
      (d.isNew?'':'<button type="button" class="g-plain g-del" data-act="rt-delete">Delete this routine</button>');
    return h;
  }
  function keepName(){var n=document.getElementById('g-rtname'); if(n&&ui.draft) ui.draft.title=n.value;}

  /* ---------- progress ---------- */
  function weeksHtml(ss,bw){
    var by={},order=[];
    ss.forEach(function(s){var m=mondayOf(s.d); if(!by[m]){by[m]=[];order.push(m);} by[m].push(s);});
    order.sort();
    var tops=order.map(function(m){
      var t=null; by[m].forEach(function(s){var v=bw?s.maxReps:s.top.kg; if(t===null||v>t) t=v;}); return t;
    });
    var h='<div class="rows">';
    for(var i=order.length-1;i>=0;i--){
      var m=order[i], diff=i>0?Math.round((tops[i]-tops[i-1])*100)/100:null, unit=bw?(Math.abs(diff)===1?' rep':' reps'):' kg';
      var ch=diff===null?'first week':diff>0?'+'+num(diff)+unit:diff<0?'−'+num(-diff)+unit:'same';
      h+='<div class="rowstat g-week"><span class="a">Week of '+esc(dShort(m).replace(/^\w+ /,''))+'</span><span class="b'+(diff>0?' g-up':diff<0?' g-down':'')+'">'+esc(ch)+'</span>'+
        by[m].map(function(s){return '<span class="c"><b>'+esc(dShort(s.d))+'</b> '+esc(setsText(s.sets))+'</span>';}).join('')+'</div>';
    }
    return h+'</div>';
  }
  function renderProg(){
    charts.forEach(function(c){try{c.destroy();}catch(e){}}); charts=[];
    var names=G.exercisesWithData(workouts).filter(function(n){return G.exerciseStats(workouts,n);});
    if(!names.length){pProg.innerHTML='<p class="lede">Log a set and every exercise gets its own chart and week by week history here.</p>';return;}
    if(names.indexOf(ui.pex)<0) ui.pex=names[0];
    var ex=ui.pex, st=G.exerciseStats(workouts,ex), ss=st.sessions, best=st.best||{};
    var bw=ss.every(function(s){return !(s.top.kg>0);});
    var mt=bw?REPS:(METRICS.filter(function(q){return q.k===ui.metric;})[0]||METRICS[0]);
    var first=ss[0], last=ss[ss.length-1], tiles, recs=[], sign=function(d,f){return d>0?'+'+f(d):d<0?'−'+f(-d):'0';};
    if(bw){
      var mr=0,mrD=''; ss.forEach(function(s){if(s.maxReps>mr){mr=s.maxReps;mrD=s.d;}});
      tiles='<div><b>'+mr+'</b><span>most reps in a set</span></div><div><b>'+ss.length+'</b><span>'+(ss.length===1?'day':'days')+' logged</span></div>'+
        '<div><b>'+sign(last.maxReps-first.maxReps,String)+'</b><span>reps, first to latest</span></div>';
      recs.push(['Most reps',String(mr),dShort(mrD)]);
    }else{
      var bwt=best.weight||last.top, brm=best.e1rm?best.e1rm.value:0, diff=Math.round((last.top.kg-first.top.kg)*100)/100;
      tiles='<div><b>'+num(bwt.kg)+'</b><span>kg best set, '+plural(bwt.reps,'rep')+'</span></div><div><b>'+half(brm)+'</b><span>kg estimated one-rep max</span></div>'+
        '<div><b>'+sign(diff,num)+'</b><span>kg top set, first to latest</span></div>';
      if(best.weight) recs.push(['Heaviest weight',num(best.weight.kg)+' kg',plural(best.weight.reps,'rep')+', '+dShort(best.weight.d)]);
      if(best.e1rm) recs.push(['Best estimated max',half(best.e1rm.value)+' kg',dShort(best.e1rm.d)]);
      if(best.setVol) recs.push(['Best set volume',big(best.setVol.value)+' kg',dShort(best.setVol.d)]);
      if(best.sessionVol) recs.push(['Best session volume',big(best.sessionVol.value)+' kg',dShort(best.sessionVol.d)]);
    }
    pProg.innerHTML='<div><label class="g-lab g-lab2" for="g-pex">Exercise</label><select class="g-sel" id="g-pex">'+names.map(function(n){return '<option value="'+esc(n)+'"'+(n===ex?' selected':'')+'>'+esc(n)+'</option>';}).join('')+'</select></div>'+
      '<div class="mac g-mac">'+tiles+'</div>'+
      (bw?'':'<div class="seg g-seg g-seg4" role="group" aria-label="What the chart shows">'+METRICS.map(function(q){return '<button type="button" data-metric="'+q.k+'" aria-pressed="'+(q.k===mt.k)+'">'+q.t+'</button>';}).join('')+'</div>')+
      '<div class="chart g-chart" id="g-pchart"></div><p class="quiet">'+mt.note+'</p>'+
      '<h2>Week by week</h2>'+weeksHtml(ss,bw)+
      '<h2>Records</h2><div class="rows">'+recs.map(function(r){return '<div class="rowstat"><span class="a">'+esc(r[0])+'</span><span class="b">'+esc(r[1])+'</span><span class="c">'+esc(r[2])+'</span></div>';}).join('')+'</div>';
    drawChart(document.getElementById('g-pchart'),ss,mt);
  }

  /* ---------- events ---------- */
  document.getElementById('g-seg').addEventListener('click',function(e){var b=e.target.closest('button[data-pane]'); if(b) showPane(b.dataset.pane);});
  pLog.addEventListener('input',function(e){if(e.target.classList&&e.target.classList.contains('g-num')) onInput(e.target);});
  pLog.addEventListener('focusin',function(e){if(e.target.classList&&e.target.classList.contains('g-num')){try{e.target.select();}catch(x){}}});
  pLog.addEventListener('keydown',function(e){
    if(e.key!=='Enter'||!e.target.classList||!e.target.classList.contains('g-num')) return;
    var all=Array.prototype.slice.call(pLog.querySelectorAll('.g-num')), i=all.indexOf(e.target);
    if(i>=0&&all[i+1]) all[i+1].focus(); else e.target.blur();
    e.preventDefault();
  });
  function addExerciseTo(wid){
    openPicker('Add exercise',function(name){var x=findW(wid); if(!x) return; replaceW(G.logAddExercise(x,name,2)); saveW(); renderDay();});
  }
  pLog.addEventListener('click',function(e){
    var nav=e.target.closest('button[data-nav]');
    if(nav){ui.m+=+nav.dataset.nav; if(ui.m<0){ui.m=11;ui.y--;} if(ui.m>11){ui.m=0;ui.y++;} refreshCal(); return;}
    var day=e.target.closest('button[data-day]');
    if(day){selectDay(day.dataset.day);return;}
    var b=e.target.closest('[data-act]'); if(!b) return;
    var act=b.dataset.act, box=b.closest('[data-w]'), w=box?findW(box.dataset.w):null, exEl=b.closest('.g-ex'), ei=exEl?+exEl.dataset.ex:-1, i, d=ui.draft;
    if(act==='start'){
      var r=routines.filter(function(x){return x.id===b.dataset.rt;})[0]||null;
      var nw=G.newLog({routine:r,d:ui.sel});
      workouts=workouts.concat([nw]); ui.choose=false; saveW(); renderDay();
      if(!r) addExerciseTo(nw.id);
    }
    else if(act==='choose'){ui.choose=true;renderDay();var q=pLog.querySelector('.g-choose'); if(q&&q.scrollIntoView) q.scrollIntoView({block:'center'});}
    else if(act==='choose-cancel'){ui.choose=false;renderDay();}
    else if(act==='hist'){openHistory(b.dataset.name);}
    else if(act==='add-set'&&w){
      replaceW(G.logAddSet(w,ei)); saveW(); renderDay();
      var rows=pLog.querySelectorAll('.g-ex[data-w="'+w.id+'"][data-ex="'+ei+'"] .g-row'), lastRow=rows[rows.length-1];
      if(lastRow){var f=lastRow.querySelector('.g-num'); if(f) f.focus();}
    }
    else if(act==='rm-set'&&w){
      var row=b.closest('.g-row'), si=+row.dataset.set, s=w.exercises[ei].sets[si];
      if(logged(s)&&!confirm('Remove this set? '+(s.kg>0?num(s.kg)+' kg':'Bodyweight')+' × '+s.reps+'.')) return;
      replaceW(G.removeSet(w,ei,si)); saveW(); renderDay(); refreshCal();
    }
    else if(act==='rm-ex'&&w){
      var e2=w.exercises[ei], n=loggedSets(e2).length;
      if(n&&!confirm('Remove '+e2.name+' and its '+plural(n,'logged set')+' from this day?')) return;
      replaceW(G.removeExercise(w,ei)); saveW(); renderDay(); refreshCal();
    }
    else if(act==='add-ex'&&w){addExerciseTo(w.id);}
    else if(act==='del-day'){
      var cnt=0; dayLogs(ui.sel).forEach(function(x){cnt+=G.loggedCount(x);});
      if(cnt&&!confirm('Delete the log for '+dLong(ui.sel)+'? '+plural(cnt,'set')+' will be removed. This cannot be undone.')) return;
      workouts=workouts.filter(function(x){return x.d!==ui.sel;}); ui.choose=false; saveW(); refreshCal(); renderDay();
    }
    else if(act==='routines'){ui.view='routines';renderLog();if(host.scrollIntoView) host.scrollIntoView();}
    else if(act==='rt-back'){ui.view='day';renderLog();}
    else if(act==='new-rt'){ui.draft={id:null,isNew:true,title:'',exercises:[],err:''};ui.view='editor';renderLog();}
    else if(act==='edit-rt'){
      var rt=routines.filter(function(x){return x.id===b.dataset.rt;})[0]; if(!rt) return;
      ui.draft={id:rt.id,isNew:false,title:rt.title,exercises:rt.exercises.map(function(x){return {name:x.name,sets:+x.sets||1};}),err:''};ui.view='editor';renderLog();
    }
    else if(d&&act.indexOf('rt-')===0){
      keepName(); d.err='';
      var item=b.closest('.g-rtex'); i=item?+item.dataset.i:-1;
      if(act==='rt-less'&&d.exercises[i]) d.exercises[i].sets=Math.max(1,d.exercises[i].sets-1);
      else if(act==='rt-more'&&d.exercises[i]) d.exercises[i].sets=Math.min(10,d.exercises[i].sets+1);
      else if(act==='rt-up'&&i>0){d.exercises.splice(i-1,0,d.exercises.splice(i,1)[0]);}
      else if(act==='rt-down'&&i>=0&&i<d.exercises.length-1){d.exercises.splice(i+1,0,d.exercises.splice(i,1)[0]);}
      else if(act==='rt-del'&&i>=0){d.exercises.splice(i,1);}
      else if(act==='rt-add'){openPicker('Add to routine',function(name){if(ui.draft){ui.draft.exercises.push({name:name,sets:2});renderLog();}});return;}
      else if(act==='rt-cancel'){ui.draft=null;ui.view='routines';}
      else if(act==='rt-delete'){
        if(!confirm('Delete the routine '+d.title+'? Days you already logged with it stay.')) return;
        routines=routines.filter(function(x){return x.id!==d.id;}); saveR(); ui.draft=null; ui.view='routines';
      }
      else if(act==='rt-save'){
        var name=d.title.trim().replace(/\s+/g,' ');
        if(!name){d.err='Give the routine a name.';}
        else{
          var out={id:d.id||('r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)),title:name,exercises:d.exercises.map(function(x){return {name:x.name,sets:x.sets};})};
          if(d.isNew) routines=routines.concat([out]); else routines=routines.map(function(x){return x.id===out.id?out:x;});
          /* days already logged with this routine follow a rename */
          var renamed=false;
          workouts=workouts.map(function(x){if(x.routineId===out.id&&x.title!==name){renamed=true;return Object.assign({},x,{title:name});}return x;});
          saveR(); if(renamed) saveW(); ui.draft=null; ui.view='routines';
        }
      }
      renderLog();
    }
  });
  pProg.addEventListener('change',function(e){if(e.target.id==='g-pex'){ui.pex=e.target.value;renderProg();}});
  pProg.addEventListener('click',function(e){var b=e.target.closest('button[data-metric]'); if(b){ui.metric=b.dataset.metric;renderProg();}});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&overlay) closeOverlay();});

  prune(ui.sel);
  renderLog();
})();
