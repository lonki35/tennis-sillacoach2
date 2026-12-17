'use strict';
(()=>{
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
 const nav=document.querySelector('nav'),more=el('section');more.id='more';more.hidden=true;more.append(el('h2','Más'),el('p','Perfiles que se conservan para tus próximos partidos.','muted'));
 for(const id of ['tabPlayer','tabRivals']){const b=get(id);b.className='wide';more.append(b);}
 const tabMore=el('button','Más');tabMore.id='tabMore';tabMore.setAttribute('aria-pressed','false');nav.append(tabMore);
 // Keep the original handlers, fields and localStorage schema.
 document.querySelector('main').append(more);screens.push('more','coachConsult');
 const originalShow=show;show=function(id){originalShow(id);const isMore=['more','player','rivals'].includes(id);tabMore.setAttribute('aria-pressed',String(isMore));if(id==='more'||id==='coachConsult'){get('tabMatch').setAttribute('aria-pressed','false');get('clocks').hidden=true;}if(id==='coachConsult')get('tabHistory').setAttribute('aria-pressed','true');document.body.classList.toggle('on-court',id==='marker');};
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
  let plan='Juega profundo al centro y observa qué lado te devuelve más corto.';
  if(rival?.pattern==='net')plan='Juega profundo mientras espera al fondo; cuando suba, busca sus pies antes del passing.';
  else if(rival?.backhand==='one')plan='Prueba altura al revés y observa si deja una pelota corta para avanzar.';
  else if(rival?.serve==='strong')plan='Ante su primer saque, bloquea profundo al centro y construye el intercambio con margen.';
  preplan.append(el('p',plan));if(rival?.returning==='short')preplan.append(el('p','Tras un saque que deje devolución corta, entra y juega al espacio con margen.'));
  rivalError.textContent=picker.validity.valid?'':((data.rivals??[]).length?'Selecciona un rival para iniciar.':'Agrega un rival para iniciar.');
 }
 setup.onchange=refreshSetup;picker.addEventListener('invalid',()=>{rivalError.textContent='Selecciona un rival guardado para iniciar.';});
 const originalHome=home;home=function(){originalHome();if(!active())refreshSetup();};get('tabMatch').onclick=home;
 // Court layout: clocks + scoreboard, primary action, then compact statistics.
 const marker=get('marker'),profile=marker.querySelector('details'),undo=get('undo'),shotHeading=get('shotCounters').previousElementSibling;
 const action=el('section',null,'court-action');action.append(get('rest'));
 const next=el('div',null,'next-game');next.append(el('h3','Próximo game'));const nextText=el('p');nextText.id='quickTip';next.append(nextText);action.append(next);
 const soundSettings=el('details',null,'settings');soundSettings.append(el('summary','Sonido y perfil del rival'),get('restSound').closest('label'),get('testRestSound'),get('restStatus'),profile);
 marker.insertBefore(get('matchName'),marker.firstChild);marker.insertBefore(get('closedSets'),get('matchName').nextSibling);marker.insertBefore(get('setLabel'),get('closedSets').nextSibling);marker.insertBefore(get('scores'),get('setLabel').nextSibling);marker.insertBefore(undo,get('scores').nextSibling);marker.insertBefore(get('thirdChoice'),undo.nextSibling);marker.insertBefore(get('confirmSet'),get('thirdChoice').nextSibling);marker.insertBefore(action,shotHeading);marker.append(soundSettings);
 const originalRender=renderScore;renderScore=function(){originalRender();const s=score(),points=!!(s.points||s.super||s.tieOnly);get('meUp').textContent=points?'Gané el punto':'Gané el game';get('rivalUp').textContent=points?'Perdí el punto':'Perdí el game';undo.textContent=points?'Deshacer último punto':'Deshacer último game';nextText.textContent=SillaContext.nextGame(active());};
 const originalTick=tick;tick=function(now=Date.now()){originalTick(now);document.body.classList.toggle('resting',active()?.restStarted!=null);};
 // Existing filters and optional table remain available below the cards.
 const historyScreen=get('historyScreen'),filters=el('details');filters.id='historyFilters';filters.append(el('summary','Filtros'));
 const firstFilter=get('historyFrom').closest('.grid'),lastFilter=get('historyRival').closest('label');let n=firstFilter;while(n){const next=n.nextSibling;filters.append(n);if(n===lastFilter)break;n=next;}historyScreen.insertBefore(filters,get('h2h'));
 const originalHistory=openHistory;openHistory=function(){originalHistory();const root=get('history'),table=root.querySelector('.history-scroll');if(!table)return;
  const cards=el('div',null,'history-cards');
  const ordered=chronologicalHistory(),rows=periodRows(ordered,get('historyFrom').value,get('historyTo').value,get('historyType').value,get('historyRival').value);
  for(const [i,m] of rows){const card=el('article',null,'card history-card');card.append(el('p','N.º '+(i+1)+' · '+new Date(m.start).toLocaleDateString('es-CL')+' · '+(m.kind||'Sin informar'),'muted'),el('h3',m.rivalName||'Rival sin registrar'),el('p',formatSets(m),'result'),el('p',(m.result||'Sin informar')+' · Ganador: '+winnerName(m)),el('p',(m.durationUnknown?'Duración sin registrar':clock(elapsed(m),true))+' · '+displayPoints(m)+' puntos','muted'));
   card.append(el('p','Nota partido · '+SetEvolution.matchGrade(m).label));
   const actions=el('div',null,'row');for(const [label,fn] of [['Ver resumen',()=>report(m)],['Editar',()=>openEdit(m)],['Eliminar',()=>{if(confirm('¿Eliminar este partido del historial?')&&writeHistory(data.history.filter(x=>x.number!==m.number)))openHistory();}]]){const b=el('button',label);b.onclick=fn;actions.append(b);}card.append(actions);cards.append(card);
  }
  const detail=el('details');detail.append(el('summary','Tabla completa'),table);root.append(cards,detail);
 };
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
 refreshSetup();if(active()){renderScore();tick();}else home();
})();
