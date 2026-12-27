'use strict';
function refreshBenchClock(m,now){
 const resting=m.restStarted!=null,ms=resting?Math.max(0,m.restEnd-now):elapsed(m,now);
 const t=score().points||score();
 const stamp='Set '+(m.set+1)+' · '+(SillaTactics.point(score())?'TB ':'')+t.me+'–'+t.rival;
 const assign=(id,v)=>{if(get(id).textContent!==v)get(id).textContent=v;};
 assign('benchScore',stamp);assign('benchPhase',resting?'Descanso':'Partido');
 assign('benchTime',clock(ms,!resting));
 assign('returnToPlay',resting?'Iniciar juego':'Volver al marcador');
 get('timeLeft').style.transform='scaleX('+(resting?Math.min(1,ms/(m.restDuration||90000)):0)+')';
 get('bench').classList.toggle('last-seconds',resting&&ms<=15000);
}
(()=>{
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
 const nav=document.querySelector('nav'),more=el('section');more.id='more';more.hidden=true;more.append(el('h2','Más'),el('p','Perfiles que se conservan para tus próximos partidos.','muted'));
 for(const id of ['tabPlayer','tabRivals']){const b=get(id);b.className='wide';more.append(b);}
 const tabMore=el('button','Más');tabMore.id='tabMore';tabMore.setAttribute('aria-pressed','false');nav.append(tabMore);
 // Keep the original handlers, fields and localStorage schema.
 document.querySelector('main').append(more);screens.push('more','coachConsult');
 const originalShow=show;show=function(id){originalShow(id);const isMore=['more','player','rivals'].includes(id);tabMore.setAttribute('aria-pressed',String(isMore));if(id==='more'||id==='coachConsult'){get('tabMatch').setAttribute('aria-pressed','false');get('clocks').hidden=true;}if(id==='coachConsult')get('tabHistory').setAttribute('aria-pressed','true');document.body.classList.toggle('on-court',id==='marker');document.body.classList.toggle('in-bench',id==='bench');};
 tabMore.onclick=()=>show('more');
 const setup=get('setupForm'),start=setup.querySelector('button.primary');
 const rivalError=el('p','','field-error');rivalError.id='rivalError';rivalError.setAttribute('role','alert');picker.after(rivalError);picker.setAttribute('aria-describedby','rivalError');
 const addRival=el('button','Agregar rival');addRival.type='button';addRival.id='quickRival';picker.closest('fieldset').append(addRival);
 let returnToSetup=false;
 addRival.onclick=()=>{returnToSetup=true;get('tabRivals').onclick();get('newRival').click();get('rivalForm').elements.name.focus();};
 const rivalBack=el('button','Volver a Antes de jugar','wide');rivalBack.type='button';get('rivals').append(rivalBack);rivalBack.onclick=()=>{returnToSetup=false;home();};
 const originalRivalSave=rivalForm.onsubmit;rivalForm.onsubmit=event=>{const before=data.rivals;originalRivalSave(event);if(returnToSetup&&data.rivals!==before){picker.value=data.rivals.at(-1).id;returnToSetup=false;show('setup');refreshSetup();}};
 const preplan=el('section',null,'card');preplan.id='preplan';setup.insertBefore(preplan,setup.querySelector(':scope > label'));
 const goalBoxes=[...setup.querySelectorAll('[name=goal]')],goals=goalBoxes[0].closest('fieldset'),chips=el('div',null,'goal-list'),count=el('p','','muted');count.id='goalCount';
 for(const box of goalBoxes){box.parentElement.className='goal-chip';chips.append(box.parentElement);}goals.append(count,chips);
 function refreshSetup(){
  const selected=goalBoxes.filter(b=>b.checked).length;count.textContent=selected+' de 4 objetivos';for(const b of goalBoxes)b.disabled=selected===4&&!b.checked;
  const rival=(data.rivals??[]).find(r=>r.id===picker.value);preplan.replaceChildren(el('h3','Plan previo'));
  const suggestion=SillaTactics.plan({set:0,sets:[{me:0,rival:0}],rival,goals:goalBoxes.filter(b=>b.checked).map(b=>b.value)});
  preplan.append(el('p','Primeros 3 games · '+suggestion.title),el('p',suggestion.first+' Cruza primero, busca 6 bolas y ataca solo la corta cómoda.','muted'));
  rivalError.textContent=picker.validity.valid?'':((data.rivals??[]).length?'Selecciona un rival para iniciar.':'Agrega un rival para iniciar.');
 }
 setup.onchange=refreshSetup;picker.addEventListener('invalid',()=>{rivalError.textContent='Selecciona un rival guardado para iniciar.';});
 const originalHome=home;home=function(){originalHome();if(!active())refreshSetup();};get('tabMatch').onclick=home;
 // Court layout: clocks + scoreboard, primary action, then compact statistics.
 const marker=get('marker'),profile=marker.querySelector('details'),undo=get('undo'),shotHeading=get('shotCounters').previousElementSibling;
 const action=el('section',null,'court-action'),bar=el('div',null,'court-buttons');bar.append(get('rest'),get('next'));action.append(bar);
 const next=el('div',null,'next-game');const tipHeading=el('h3','Próximo game');next.append(tipHeading);const nextText=el('p');nextText.id='quickTip';next.append(nextText);action.append(next);
 const soundSettings=el('details',null,'settings');soundSettings.append(el('summary','Sonido y perfil del rival'),get('restSound').closest('label'),get('testRestSound'),get('restStatus'),profile);
 marker.insertBefore(get('matchName'),marker.firstChild);marker.insertBefore(get('closedSets'),get('matchName').nextSibling);marker.insertBefore(get('setLabel'),get('closedSets').nextSibling);marker.insertBefore(get('scores'),get('setLabel').nextSibling);marker.insertBefore(undo,get('scores').nextSibling);marker.insertBefore(get('thirdChoice'),undo.nextSibling);marker.insertBefore(get('confirmSet'),get('thirdChoice').nextSibling);marker.insertBefore(action,shotHeading);marker.append(soundSettings);
 const originalRender=renderScore;renderScore=function(){originalRender();const s=score(),points=!!(s.points||s.super||s.tieOnly);get('meUp').textContent=points?'Gané el punto':'Gané el game';get('rivalUp').textContent=points?'Perdí el punto':'Perdí el game';undo.textContent=points?'Deshacer último punto':'Deshacer último game';const m=active(),plan=SillaTactics.plan(m);
   action.hidden=m.end!=null||!!m.pendingSet;
   const turn=plan.turn==='serve'?' · Saco':plan.turn==='return'?' · Resto':'';
   tipHeading.textContent=(points?'Próximo punto':'Próximo game')+turn;
   nextText.textContent=plan.first+' '+plan.title+' '+plan.close;
   get('closedSets').hidden=m.set===0&&!m.end;
   get('setEvolution').hidden=!get('setEvolution').childElementCount;
   if(!m.undo)undo.disabled=true;
  };
 const originalTick=tick;tick=function(now=Date.now()){originalTick(now);document.body.classList.toggle('resting',active()?.restStarted!=null);};
 // Una sola vista para el cambio de lado, accesible también con el reloj en marcha.
 const engine=SillaTactics,bench=get('bench'),body=get('benchBody'),extra=get('extraShot');
 let tab='rival',changes=[],message='';
 const current=()=>engine.reading(active());
 function zone(plan){
  const {target,known,hand}=plan;
  const side=target==='rev'||target==='drive',x=side&&known?((target==='rev')===(hand==='Diestro')?61:19):40;
  const y=target==='drop'?39:14;
  // Vista desde el jugador. Si falta la lateralidad, marca solo la profundidad.
  const lines='<path d="M6 5H74V99H6Z M14 5V99M66 5V99M14 25H66M14 79H66M40 25V79" stroke="#90bbad" fill="none" stroke-width="1.1"/><path d="M4 52H76" stroke="#e9fff7" stroke-width="2.3"/>';
  const dot=(cx,cy)=>'<circle cx="'+cx+'" cy="'+cy+'" r="8" fill="#edff00" opacity=".22"/><circle cx="'+cx+'" cy="'+cy+'" r="4.3" fill="#edff00"/>';
  let path=target==='open'?'M21 92L60 16M60 16L39 17':'M'+(x>40?23:x<40?57:35)+' 92L'+x+' '+y;
  let marks=target==='open'?dot(60,16)+dot(39,17):dot(x,y);
  if(side&&!known){
    path='M19 14H61';
    marks='<rect x="16" y="8" width="48" height="12" rx="4" fill="#edff00" opacity=".23"/>';
  }
  return '<svg viewBox="0 0 80 104" width="68" height="86"><rect x="1" y="1" width="78" height="102" rx="6" fill="#17483f"/>'+lines+'<path stroke="#edff00" stroke-width="2" stroke-linecap="round" stroke-dasharray="4 4" fill="none" d="'+path+'"/>'+marks+'</svg>';
 }
 function updatePlan(){
  const m=active(),r=current(),plan=engine.plan(m);
  get('gamePlan').textContent=plan.title;
  get('planPace').textContent=plan.pace;
  get('planStart').textContent=plan.first;
  get('planClose').textContent=plan.close;
  get('planWhy').textContent=plan.reason;
  get('courtDiagram').innerHTML=zone(plan);
  get('nextUnit').textContent=plan.point?'Próximo punto':'Próximo game';
  for(const b of bench.querySelectorAll('[data-turn]'))b.setAttribute('aria-pressed',String(plan.turn===b.dataset.turn));
  for(const b of body.querySelectorAll('[data-read]')){
   const v=r?.court[b.dataset.read];
   b.setAttribute('aria-pressed',String(v!=null&&String(v)===b.dataset.value));
  }
  for(const note of body.querySelectorAll('[data-hint]')){
   const k=note.dataset.hint;
   const records=engine.entries(m).filter(o=>o.court[k]!=null);
   const selected=r?.court[k]!=null;
   const value=records.at(-1)?.court[k]??(engine.levelKeys.includes(k)?m.lastFeelings?.levels?.[k]:null);
   const label=engine.fields.find(a=>a[0]===k)[2][value];
   note.textContent=selected?'✓ Ahora':label?'Antes · '+label:'';
  }
  get('undoRead').disabled=changes.length===0;
  const count=Object.keys(r?.court||{}).length+(r?.quality?1:0);
  get('benchStatus').textContent=message||(count?(navigator.onLine?'Guardado · ':'En el equipo · ')+count+(count===1?' dato':' datos'):'Toca lo que observaste');
  get('benchStatus').classList.toggle('warn',!!message);
  refreshBenchClock(m,Date.now());
 }
 function paint(){
  const row=current();
  for(const b of bench.querySelectorAll('[data-page]'))b.setAttribute('aria-pressed',String(b.dataset.page===tab));
  body.replaceChildren();extra.hidden=tab!=='self';extra.reset();get('optional').open=false;
  if(row?.quality)for(const k of ['who','shot','quality','side'])extra.elements[k].value=row[k]||'';
  get('sideLabel').hidden=extra.elements.shot.value!=='Paralelo';
  if(tab==='rule'){
    const rules=el('div',null,'rule-table');
    rules.append(el('h3','Dificultad + intensidad = 11'),el('p','Cuanto más exigido llegues, menos arriesgues.','muted'));
    for(const [a,b,ball,play] of engine.rules){
      const line=el('div',null,'risk-row'),level=el('strong',a+' + '+b),copy=el('div');
      copy.append(el('b',ball),el('span',play));line.append(level,copy);rules.append(line);
    }
    rules.append(el('p','Tras un error, respira, repite el marcador y elige el próximo objetivo.','reset-note'));
    body.append(rules);
  }else{
    for(const [k,label,opts] of engine.groups[tab]){
      const block=el('div',null,'read-group'),cap=el('div',null,'read-cap'),note=el('span');
      note.dataset.hint=k;cap.append(el('strong',label),note);
      const choices=el('div',null,'read-options');choices.setAttribute('role','group');choices.setAttribute('aria-label',label);
      choices.dataset.field=k;
      for(const v of engine.order[k]||Object.keys(opts)){
        const b=el('button',opts[v]);b.type='button';b.dataset.read=k;b.dataset.value=v;
        b.onclick=()=>record(k,v);
        choices.append(b);
      }
      block.append(cap,choices);body.append(block);
    }
    if(tab==='rival')body.append(el('p','Toca otra para corregir o repite para borrar.','bench-help'));
    if(tab==='self')body.append(el('p','Tras un fallo, exhala, di el marcador y elige tu próximo objetivo.','bench-help'));
  }
  updatePlan();
 }
 function snapshot(){
  const m=active();return {obs:m.observations,feel:m.lastFeelings,first:score().firstServer};
 }
 function restore(snap){
  const m=active();m.observations=snap.obs;m.lastFeelings=snap.feel;
  if(snap.first===undefined)delete score().firstServer;else score().firstServer=snap.first;
 }
 function apply(before,undo=false){
  message='';
  if(!save()){
    restore(before);message='No se guardó. Reintenta.';paint();return;
  }
  if(undo)changes.pop();else{changes.push(before);if(changes.length>24)changes.shift();}
  if(undo)paint();else updatePlan();
 }
 function record(k,v){
   const m=active(),s=score(),p=s.points||s,prev=current(),before=snapshot();
   const row={...prev,frame:engine.key(m),set:m.set+1,score:[p.me,p.rival],scoreLabel:SillaScore.label(s),minute:Math.floor(elapsed(m)/60000),
     unit:engine.point(s)?'puntos':'games',court:{...prev?.court}};
   if(k==='shotDetail'){
    const fields=Object.fromEntries(new FormData(extra));
    if(fields.quality)Object.assign(row,{...fields,side:fields.shot==='Paralelo'?fields.side:''});
    else for(const name of ['shot','quality','who','side'])delete row[name];
   }else{
    if(String(row.court[k])===v)delete row.court[k];else row.court[k]=v;
   }
   m.observations=m.observations.filter(o=>o!==prev);
   const levels={};
   for(const field of engine.levelKeys)if(row.court[field])levels[field]=Number(row.court[field]);
   if(Object.keys(levels).length){row.levels=levels;row.groupedFeelings=true;}
   else{delete row.levels;delete row.groupedFeelings;}
   if(Object.keys(row.court).length||row.quality)m.observations.push(row);
   if(engine.levelKeys.includes(k)){
     const prior=[...m.observations].reverse().find(o=>o.levels?.[k]);
     const next={...m.lastFeelings?.levels},moments={...m.lastFeelings?.moments};
     if(prior){next[k]=prior.levels[k];moments[k]={minute:prior.minute,set:prior.set,score:prior.scoreLabel};}
     else{delete next[k];delete moments[k];}
     m.lastFeelings={levels:next,moments};
   }
   const plan=engine.plan(m);
   row.plan={title:plan.title,first:plan.first,close:plan.close,turn:plan.turn};
   apply(before);
 }
 extra.onsubmit=e=>e.preventDefault();
 extra.onchange=()=>{
   get('sideLabel').hidden=extra.elements.shot.value!=='Paralelo';
   if(extra.elements.quality.value||current()?.quality)record('shotDetail');
 };
 for(const b of bench.querySelectorAll('[data-turn]'))b.onclick=()=>{
   const before=snapshot(),m=active(),s=score();
   if(engine.role(m)===b.dataset.turn)delete s.firstServer;
   else s.firstServer=(b.dataset.turn==='serve')!==engine.odd(s);
   const row=current();
   if(row){
    const plan=engine.plan(m);
    m.observations=m.observations.map(o=>o===row?{...row,plan:{title:plan.title,first:plan.first,close:plan.close,turn:plan.turn}}:o);
   }
   apply(before);
 };
 for(const b of bench.querySelectorAll('[data-page]'))b.onclick=()=>{tab=b.dataset.page;paint();window.scrollTo(0,0);};
 get('undoRead').onclick=()=>{if(changes.length){const before=snapshot();restore(changes.at(-1));apply(before,true);}};
 function openBench(){
  const m=active();if(!m||m.end!=null||m.pendingSet)return;
  changes=[];
  message='';tab='rival';show('bench');paint();window.scrollTo(0,0);
 }
 get('next').onclick=openBench;
 get('backScore').onclick=openMarker;
 const toggleRest=get('rest').onclick;
 get('rest').onclick=()=>{toggleRest();if(active().restStarted!=null)openBench();else renderScore();};
 get('returnToPlay').onclick=()=>{
  if(active().restStarted!=null){toggleRest();if(active().restStarted!=null){message='No se pudo guardar';updatePlan();return;}}
  openMarker();
 };

 // Filters and the full table are the only history presentation.
 const historyScreen=get('historyScreen'),filters=el('details');filters.id='historyFilters';filters.open=true;filters.append(el('summary','Filtros'));
 const firstFilter=get('historyFrom').closest('.grid'),lastFilter=get('historyRival').closest('label');let n=firstFilter;while(n){const next=n.nextSibling;filters.append(n);if(n===lastFilter)break;n=next;}historyScreen.insertBefore(filters,get('h2h'));
 historyScreen.insertBefore(el('h3','Tabla completa'),get('history'));
 get('tabHistory').onclick=openHistory;get('cancelEdit').onclick=openHistory;get('newMatch').onclick=openHistory;for(const id of ['historyRival','historyFrom','historyTo','historyType'])get(id).onchange=openHistory;
 function trajectory(s){const a=s.evolution??SetEvolution.calculate(s);if(!a.sequenceValid)return null;const seq=s.sequence,win=s.me>s.rival;const value=win?a.maximumDeficit:a.maximumLead;const peak=seq.findIndex(p=>win?p.rival-p.me===value:p.me-p.rival===value);const start=seq[Math.max(0,peak)];const crossing=seq.slice(peak+1).find(p=>win?p.me>p.rival:p.rival>p.me);const list=[start,crossing,seq.at(-1)].filter(Boolean);return [...new Set(list.map(p=>p.me+'–'+p.rival))].join(' → ');}
 const originalCard=evolutionCard;evolutionCard=function(s,i){const card=originalCard(s,i),path=trajectory(s);if(path)card.insertBefore(el('p',path,'trajectory'),card.children[1]);const detail=card.querySelector('details');detail.append(el('p','Contadores · '+['winners','errors','aces','doubleFaults'].map((k,i)=>['Winners','Errores no forzados','Aces','Dobles faltas'][i]+': '+(s.evolutionStats?.[k]??'Sin registrar')).join(' · ')));return card;};
 // Compact chart uses real stored scores and accessible selectable points.
 const statsTop=el('div'),metrics=el('div',null,'metrics'),chart=el('div',null,'note-chart'),chartInfo=el('p','Selecciona una nota para ver fecha y rival.','muted');chartInfo.setAttribute('role','status');get('stats').insertBefore(statsTop,get('stats').children[1]);
 statsTop.append(metrics,el('h3','Últimas notas definitivas'),chart,chartInfo);
 const oldStats=get('tabStats').onclick;get('tabStats').onclick=()=>{oldStats();metrics.replaceChildren();chart.replaceChildren();const stats=statistics(data.history),notes=chronologicalHistory().flatMap(m=>(m.sets??[]).map((s,i)=>({m,i,a:s.evolution??SetEvolution.calculate(s)}))).filter(x=>!x.a.provisional&&x.a.maximum===100),avg=notes.length?Math.round(notes.reduce((a,x)=>a+x.a.note,0)/notes.length):null;
  for(const [label,value] of [['Partidos ganados',stats.matches[1]],['Sets ganados',stats.sets[1]],['Nota media',avg??'—']]){const metric=el('div',null,'card metric');metric.append(el('strong',String(value)),el('span',label));metrics.append(metric);}
  const last=notes.slice(-6);chart.hidden=!last.length;chartInfo.textContent=last.length?'Selecciona una nota para ver fecha y rival.':'Aún no hay sets con nota definitiva.';
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');const line=document.createElementNS(svg.namespaceURI,'polyline');line.setAttribute('points',last.map((x,i)=>(last.length===1?50:8+i*84/(last.length-1))+','+(90-x.a.note*.8)).join(' '));line.setAttribute('fill','none');line.setAttribute('stroke','#85939f');line.setAttribute('stroke-width','1');svg.append(line);chart.append(svg);
  last.forEach((x,i)=>{const b=el('button',String(x.a.note),'note-dot');b.style.left=(last.length===1?50:8+i*84/(last.length-1))+'%';b.style.top=(90-x.a.note*.8)+'%';const text=new Date(x.m.start).toLocaleDateString('es-CL')+' · '+(x.m.rivalName||'Rival')+' · Set '+(x.i+1)+' · '+x.a.note+'/100';b.setAttribute('aria-label',text);b.onclick=()=>chartInfo.textContent=text;chart.append(b);});
 };
 const consult=el('section');consult.id='coachConsult';consult.hidden=true;consult.append(el('h2','Consultar al coach'),el('p','Revisa los datos antes de copiarlos. Abre ChatGPT y decide si quieres pegar y enviar la consulta.','muted'));const quick=el('div',null,'coach-quick'),text=el('textarea');text.id='coachText';text.setAttribute('aria-label','Consulta editable al coach');const status=el('p');status.setAttribute('role','status');status.id='copyStatus';const copy=el('button','Copiar consulta','wide'),manual=el('button','Seleccionar texto manualmente','wide'),link=el('a','Abrir ChatGPT','action');link.href='https://chatgpt.com/';link.target='_blank';link.rel='noopener noreferrer';link.id='openChatGPT';const back=el('button','Volver al resumen','wide');consult.append(quick,text,copy,manual,status,link,back);document.querySelector('main').append(consult);
 let reportMatch=null;const questions=['¿Qué funcionó?','¿Dónde cedí terreno?','¿Qué entreno ahora?'];for(const question of questions){const b=el('button',question);b.onclick=()=>{for(const x of quick.children)x.setAttribute('aria-pressed',String(x===b));text.value=SillaContext.buildConsultation(reportMatch,question);status.textContent='Texto preparado. Puedes editarlo antes de copiar.';};quick.append(b);}
 manual.onclick=()=>{text.focus();text.select();status.textContent='Texto seleccionado. Mantén pulsado y elige Copiar si es necesario.';};copy.onclick=async()=>{try{await navigator.clipboard.writeText(text.value);status.textContent='Consulta copiada. Puedes pegarla en ChatGPT.';}catch{manual.onclick();status.textContent='La copia automática no está disponible. Texto seleccionado: usa Copiar en el menú del teléfono.';}};
 const originalReport=report;report=function(m){reportMatch=m;originalReport(m);for(const section of [...get('reportBody').children])if(section.querySelector('h3')?.textContent==='Golpes registrados y evolución'){const d=el('details');d.append(el('summary','Golpes registrados y evolución'));section.replaceWith(d);d.append(section);}const b=el('button','Consultar al coach','primary');b.id='consultCoach';b.onclick=()=>{quick.firstElementChild.click();show('coachConsult');};get('reportBody').prepend(b);};back.onclick=()=>report(reportMatch);
 refreshSetup();if(active()){show('marker');renderScore();tick();if(active().restStarted!=null)openBench();}else home();
})();
