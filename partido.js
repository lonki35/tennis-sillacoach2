'use strict';
const get = id => document.getElementById(id);
const screens = ['setup','marker','breath','feel','advice','close','report','historyScreen','historyEdit','player','stats','rivals'];
let data = SillaScore.migrate(SillaAccount.initial());
const active = () => data.active;
const score = () => active().sets[active().set];
const elapsed = (match, now = Date.now()) => {
 const end=match.end??now;
 const current=match.restStarted!=null?Math.max(0,Math.min(end,match.restEnd??end,match.restStopped??end)-match.restStarted):0;
 return Math.max(0,end-match.start-(match.restTotal??0)-current);
};
function finishRest(match,now){
 if(match.restStarted==null)return;
 match.restTotal=(match.restTotal??0)+Math.max(0,Math.min(now,match.end??now,match.restEnd??now)-match.restStarted);
 match.restStarted=null;match.restEnd=null;match.breathEnd=null;match.setBreakFor=null;
}
function save() {
  try { return SillaAccount.save(data); }
  catch { get('notice').textContent = 'El navegador no pudo guardar los datos. Puedes volver a intentar.'; }
}
function show(id) {
  for (const screen of screens) get(screen).hidden = screen !== id;
  get('tabPlayer').setAttribute('aria-pressed',String(id==='player'));
  get('tabStats').setAttribute('aria-pressed',String(id==='stats'));
  get('tabRivals').setAttribute('aria-pressed',String(id==='rivals'));
  const history = id === 'historyScreen' || id === 'report' || id === 'historyEdit';
  get('tabMatch').setAttribute('aria-pressed',String(!history&&id!=='player'&&id!=='stats'&&id!=='rivals'));
  get('tabHistory').setAttribute('aria-pressed',String(history));
  get('clocks').hidden = !active() || history || id === 'setup' || id === 'player' || id === 'stats' || id === 'rivals';
}
function clock(ms, total = false) {
  const s = Math.max(0,total ? Math.floor(ms/1000) : Math.ceil(ms/1000));
  const two = n => String(n).padStart(2,'0');
  return total ? two(Math.floor(s/3600))+':'+two(Math.floor(s/60)%60)+':'+two(s%60)
    : Math.floor(s/60)+':'+two(s%60);
}
function restLength(match){return match.setBreakFor===match.set ? 120000 : 90000;}
function tick(now = Date.now()) {
  const match = active();
  if (!match) return;
  const expired=match.restStarted!=null&&match.restEnd!=null&&now>=match.restEnd;
  if(expired){
   updateRestAlert(match,now);
   finishRest(match,match.restEnd);
   save();
  }
  get('matchClock').textContent = clock(elapsed(match,now),true);
  const remaining = expired ? 0 : match.restEnd === null ? restLength(match) : match.restEnd-now;
  if(!expired)updateRestAlert(match,now);
  get('restClock').textContent = clock(remaining);
  get('rest').textContent = match.restStarted!=null ? 'INICIAR JUEGO' : 'INICIAR DESCANSO';
  if (!get('breath').hidden) {
    const left = match.breathEnd-now;
    if (left <= 0) openFeel();
    else {
      get('cue').textContent = (now-match.breathStart)%5000 < 2000 ? 'Inhala suave' : 'Exhala lento';
      get('breathSeconds').textContent = Math.ceil(left/1000)+' s';
    }
  }
}

function renderScore() {
  const match = active();
  const current = score();
  const points = current.super || current.tieOnly || !!current.points;
  const completed = match.end!==null;
  const needsThird=match.set===2&&!match.format;
  get("thirdChoice").hidden=!needsThird;
  get("confirmSet").hidden=!match.pendingSet;
  get('rivalProfile').textContent = rivalProfile(match);
  renderShotCounters(match,completed);
  const finished = match.sets.map((set,index)=>SillaScore.winner(set)&&!(match.pendingSet&&index===match.set)?'Set '+(index+1)+' · '+SillaScore.label(set):'').filter(Boolean);
  get('matchName').textContent = 'Partido N.º '+(data.history.length+1)+' · '+(match.rivalName||'Rival sin informar');
  get('closedSets').textContent = 'Sets jugados · '+(finished.join(' / ')||'Ninguno terminado');
  get('setLabel').textContent = completed ? 'Partido terminado' : 'Set '+(match.set+1)+(current.super?' · Súper tie-break':current.tieOnly?' · Tie-break (7)':points?' · Tie-break':' · Games');
  get('undo').disabled = !match.undo;
  get('rest').hidden = completed;
  get('next').hidden = completed;
  get('finish').hidden=!!match.pendingSet;
  get('finish').textContent = completed?'CONFIRMAR RESULTADO Y VER INFORME':'CERRAR COMO INCONCLUSO';
  get('finish').classList.toggle('primary',completed);
  for (const field of ['me','rival']) {
    get(field).textContent = (current.points??current)[field];
    const button = get(field+'Up');
    button.disabled = needsThird || completed || !!match.pendingSet || !!match.legacyManual;
    button.textContent = points?'+ Punto':'+ Game';
    button.setAttribute('aria-label','Sumar '+(points?'punto':'game')+' a '+(field==='me'?'YO':'RIVAL'));
  }
}
get('scores').innerHTML = [['me','YO'],['rival','RIVAL']].map(([field,label]) =>
  '<div class="card score">'+label+'<strong id="'+field+'"></strong><button id="'+field+'Up">+</button></div>').join('');
for (const field of ['me','rival']) get(field+'Up').onclick = () => {
  const match=active();
  const unit=score().points||score().super||score().tieOnly?'punto':'game';
  const pointTracking=match.pointTracking;
  const index=match.set;
  if(match.setBreakFor===index)delete match.setBreakFor;
  match.confirmSets=true;
  finishRest(match,Date.now());
  const beforeSet=match.sets[index];
  if(!beforeSet.sequence&&beforeSet.me===0&&beforeSet.rival===0)beforeSet.sequence=[{me:0,rival:0,stats:{...(match.shotsBySet?.[index]??{})}}];
  const beforeGames=beforeSet.me+beforeSet.rival;
  SillaScore.add(match,field,Date.now());
  const played=match.sets[index];
  if(played.me+played.rival!==beforeGames)(played.sequence??=[]).push({me:played.me,rival:played.rival,stats:{...(match.shotsBySet?.[index]??{})}});
  (match.progress??=[]).push({set:index,me:played.me,rival:played.rival});
  if(match.undo){match.undo.scoreRun=match.scoreRun;match.undo.pointTracking=pointTracking;}
  match.scoreRun=nextRun(match.scoreRun,field,unit);
  if(unit==='punto')match.pointTracking=false;

  save(); renderScore(); tick();
};
get('confirmSet').onclick=()=>{
 const match=active();
 const snapshot=JSON.parse(JSON.stringify(match));
 const set=match.set;
 const played=match.sets[set];
 if(!window.confirm(['Confirmar totales y guardar el set:',...Object.entries({winners:'Winners',errors:'Errores no forzados',aces:'Aces',doubleFaults:'Dobles faltas'}).map(([key,label])=>label+': '+(match.shotsBySet?.[set]?.[key]??0)),'Los ceros quedarán confirmados.'].join('\n')))return;
 played.evolutionStats=Object.fromEntries(['winners','errors','aces','doubleFaults'].map(key=>[key,match.shotsBySet?.[set]?.[key]??0]));
 played.evolution=SetEvolution.calculate(played);
 SillaScore.confirm(match);
 if(match.set!==set && match.end===null)Object.assign(match,{setBreakFor:match.set,restEnd:null,breathEnd:null,offered:false});
 if(!save())Object.assign(match,snapshot);
 renderScore();tick();
 get('setEvolution').replaceChildren(evolutionCard(played,set));
};
for(const button of document.querySelectorAll('[data-third]'))button.onclick=()=>{
 const match=active(),before={format:match.format,sets:match.sets};
 match.format=button.dataset.third;
 match.sets=match.sets.map((set,i)=>i===2?{me:0,rival:0,super:match.format==='super',tieOnly:match.format==='tie'}:set);
 if(!save())Object.assign(match,before);
 renderScore();
};
get('undo').onclick = () => {
  SillaScore.undo(active());
  save(); renderScore(); tick();
};
get('setupForm').onchange = () => {
  const boxes = [...get('setupForm').querySelectorAll('[name=goal]')];
  const full = boxes.filter(box => box.checked).length >= 4;
  for (const box of boxes) box.disabled = full && !box.checked;
};
get('setupForm').onsubmit = event => {
  event.preventDefault();
  if (active()) return;
  const form = new FormData(event.currentTarget);
  const rival = (data.rivals??[]).find(item=>item.id===form.get('rivalId'));
  const rivalName = rival?.name;
  if (!rivalName) { get('notice').textContent='Selecciona un rival guardado en Rivales.'; picker.focus(); return; }
  get('notice').textContent='';
  data.active = {
    number:data.next++,rivalName,rival:rival?{...rival}:null,category:rival.category||'Sin informar',kind:form.get('kind'),format:null,undo:null,
    start:Date.now(), end:null, age:data.player?.age??null, player:data.player?{...data.player,photo:null}:null, confirmSets:true, rivalAge:rival.age??null,
    hand:rival.hand||'Desconocida', goals:form.getAll('goal').slice(0,4), set:0, restEnd:null, offered:false,
    sets:[{me:0,rival:0}], observations:[]
  };
  save(); openMarker();
};
function openMarker() {
  show('marker'); renderScore();
  if (active().breathEnd > Date.now()) show('breath');
  tick();
  if (active().legacyManual) get('notice').textContent='El marcador manual anterior tiene un resultado fuera del formato automático. Puedes guardarlo como inconcluso.';
}
get('rest').onclick = () => {
 const now=Date.now(),match=active();
 const snapshot={...match};
 if(match.restStarted!=null)finishRest(match,now);
 else {
  prepareRestSound();
  const length=restLength(match);
  Object.assign(match,{restStarted:now,restEnd:now+length,restDuration:length,offered:false,breathEnd:null});
  lastRestTick=now;
 }
 if(!save())Object.assign(match,snapshot);
 tick();
};
function critical({me,rival,tie,points,super:isSuper}) {
  return !!points || isSuper || tie || (me===6 && rival===6) || (me<rival && (rival-me>=3 || rival===5 || (me===5 && rival===6)));
}
function renderPlan(id,plan){
 const root=get(id);root.replaceChildren();
 for(const line of plan.split('\n')){
  const [label,...copy]=line.split(' · ');
  const card=document.createElement('div');card.className='plan-step';
  const heading=document.createElement('strong');heading.textContent=label;
  const body=document.createElement('p');body.textContent=copy.join(' · ');
  card.append(heading,body);root.append(card);
 }
}
function nextRun(previous,side,unit){
 return {side,unit,count:previous?.side===side&&previous.unit===unit?previous.count+1:1};
}
function describeRun(match){
 const events=match.manualPoints??[];
 const last=events.at(-1);
 const run=match.pointTracking?(last?{side:last,unit:'punto',count:events.length-events.findLastIndex(side=>side!==last)-1}:null):match.scoreRun;
 if(!run||run.count<2)return 'Racha reciente sin confirmar.';
 return (run.side==='me'?'Ganaste ':'Perdiste ')+run.count+' '+run.unit+'s seguidos. '+(run.side==='me'?'Sostén el patrón que te funciona.':'Recupera margen y juega una pelota más.');
}
function evolutionCard(set,index){
 const a=set.evolution??SetEvolution.calculate(set),card=document.createElement('section');card.className='card';
 const title=document.createElement('h3');title.textContent='Evolución del set '+(index+1)+' · '+(a.provisional?'Nota provisional · '+a.note+' de '+a.maximum+' puntos evaluados':a.note+'/100');card.append(title);
 for(const text of [a.gloss,a.recommendation,...(a.provisional?['Falta: '+a.missing.map(k=>({winners:'winners',errors:'errores no forzados',aces:'aces',doubleFaults:'dobles faltas'}[k]??k)).join(', ')]:[])]){const p=document.createElement('p');p.textContent=text;card.append(p);}
 const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Ver desglose';details.append(summary);
 const names={evolution:'Evolución',result:'Resultado',winners:'Winners',errors:'Errores no forzados',aces:'Aces',doubleFaults:'Dobles faltas'};
 for(const [key,max] of Object.entries(SetEvolution.weights)){const p=document.createElement('p');p.textContent=names[key]+': '+(a.parts[key]===undefined?'Pendiente':a.parts[key].toFixed(2)+' / '+max);details.append(p);}
 const seq=document.createElement('p');seq.textContent='Parciales: '+(set.sequence?.map(p=>p.me+'–'+p.rival).join(' → ')||'Sin registrar');details.append(seq);card.append(details);return card;
}
function renderShotCounters(match,completed){
 const root=get('shotCounters');root.replaceChildren();
 const current=match.shotsBySet?.[match.set]??{};
 const serverLabel=document.createElement('label');serverLabel.textContent='Primer servidor del set';
 const server=document.createElement('select');server.className='edit-field';
 for(const [v,t] of [['','Sin registrar'],['me','YO'],['rival','RIVAL']])server.add(new Option(t,v));
 server.value=typeof score().firstServer==='boolean'?(score().firstServer?'me':'rival'):'';
 server.disabled=completed;server.onchange=()=>{if(server.value)score().firstServer=server.value==='me';else delete score().firstServer;save();};
 serverLabel.append(server);root.append(serverLabel);
 get('setEvolution').replaceChildren();
 const previous=match.sets[match.set-1];if(previous?.evolution)get('setEvolution').append(evolutionCard(previous,match.set-1));
 for(const [key,title] of [['winners','Winners'],['errors','Errores no forzados'],['aces','Aces'],['doubleFaults','Dobles faltas']]){
  const card=document.createElement('div');card.className='card';
  const label=document.createElement('strong');label.textContent=title;
  const row=document.createElement('div');row.className='row';
  const value=document.createElement('output');value.textContent=current[key]??0;value.style.fontSize='2rem';value.style.border='1px solid #888';value.style.padding='4px 16px';value.setAttribute('aria-label',title);
  row.append(value);
  for(const delta of [-1,1]){
   const button=document.createElement('button');button.textContent=delta===1?'+':'−';
   button.setAttribute('aria-label',(delta===1?'Sumar ':'Restar ')+title);
   button.disabled=completed||(delta<0&&!(current[key]>0));
   button.onclick=()=>{
    const previous=match.shotsBySet;
    const copies=(previous??[]).map(item=>item?{...item}:item);
    copies[match.set]={winners:0,errors:0,...copies[match.set]};
    copies[match.set][key]=Math.max(0,(copies[match.set][key]??0)+delta);
    match.shotsBySet=copies;
    if(!save())match.shotsBySet=previous;
    renderScore();
   };row.append(button);
  }
  card.append(label,row);root.append(card);
 }
}
function openFeel() {
  active().breathEnd = null;
  get('feelForm').reset();
  const match=active();
  const key=[match.set,score().me,score().rival,score().points?.me,score().points?.rival,match.restEnd].join('/');
  if(match.feelingDraft?.key!==key)match.feelingDraft={key,levels:{...(match.lastFeelings?.levels??[...match.observations].reverse().find(item=>item.levels&&!item.closing)?.levels??{})},moments:{...(match.lastFeelings?.moments??{})}};
  renderFeelings('feelingControls','feelAlert',match.feelingDraft.levels);

  get('optional').open = false;
  get('sideLabel').hidden = true;
  save(); show('feel');
}
get('next').onclick = () => {
  const match = active();
  const now = Date.now();
  const duration = Math.min(15000,match.restEnd===null ? 15000 : match.restEnd-now);
  if (match.restEnd!==null && !match.offered && duration>0 && critical(score())) {
    Object.assign(match,{offered:true,breathStart:now,breathEnd:now+duration});
    save(); show('breath'); tick(now);
  } else openFeel();
};
get('skip').onclick = openFeel;
get('feelForm').onchange = () => { get('sideLabel').hidden = get('feelForm').elements.shot.value !== 'Paralelo'; };
for (const button of document.querySelectorAll('[data-marker]')) button.onclick = openMarker;
const positive = quality => ['Consistente','Ganando puntos'].includes(quality);
const negative = quality => ['Inconsistente','Fallando'].includes(quality);
function serve(hand) {
  if (hand==='Diestro') return 'Busca su revés con el saque: a la T desde iguales y abierto desde ventaja.';
  if (hand==='Zurdo') return 'Busca su revés con el saque: abierto desde iguales y a la T desde ventaja.';
  return 'Saca con margen y observa desde qué lado devuelve más corto.';
}
const fixes = {
  Saque:'Apunta a una zona amplia del cuadro y conserva el mismo ritmo de lanzamiento.',
  'Golpes ganadores':'Construye el punto cruzado y acelera con una pelota corta y equilibrado.',
  Red:'Sube tras una pelota corta y dirige la primera volea a una zona amplia.',
  'Revés':'Juega el revés cruzado con altura y margen sobre la red.',
  Paralelo:'Cambia al paralelo solo cuando estés equilibrado y tengas una pelota cómoda.'
};
const drills = {
  Saque:'Haz 3 series de 10 primeros saques. Meta: 7 dentro en cada serie.',
  'Golpes ganadores':'Juega 10 secuencias de cruzado y definición tras pelota corta. Meta: 7 definiciones dentro.',
  Red:'Practica 12 aproximaciones seguidas de volea. Meta: colocar 8 primeras voleas dentro.',
  'Revés':'Practica 3 series de 10 reveses cruzados. Meta: 8 dentro por serie.',
  Paralelo:'Golpea 10 paralelos tras pelota cómoda. Meta: 7 dentro con margen lateral.'
};
function tactical(match, observation, ms) {
  const long = ms >= 75*60000;
  const tired = ['Media','Alta'].includes(observation.fatigue);
  const previous = [...match.observations].reverse().find(item => item.quality);
  const observed = observation.quality ? observation : previous;
  const calm = 'Antes de sacar, exhala y elige un solo objetivo.';
  if (tired) return long
    ? ['Simplifica: juega cruzado con margen. Acorta el punto cuando recibas una pelota corta y puedas tomar la iniciativa.', fixes.Red]
    : ['Juega cruzado con altura. Cambia de dirección solo con una pelota cómoda.', calm];
  if (observed?.who==='Rival' && observed.shot==='Revés' && negative(observed.quality)) return [serve(match.hand),'Si devuelve corto, busca una zona amplia para el siguiente golpe.'];
  if (observed?.who==='Yo' && negative(observed.quality)) return [fixes[observed.shot],calm];
  if (observed?.who==='Yo' && positive(observed.quality)) {
    if (observed.shot==='Paralelo' && observed.side && match.hand!=='Desconocida') {
      const wing = (observed.side==='Izquierda')===(match.hand==='Diestro') ? 'derecha' : 'revés';
      return ['Mantén el paralelo desde tu '+observed.side.toLowerCase()+' cuando tengas una pelota cómoda. Si el rival está centrado, va hacia su '+wing+'.', fixes.Paralelo];
    }
    return ['Mantén el patrón que te funciona en '+observed.shot.toLowerCase()+'. '+fixes[observed.shot],long && !observation.fatigue ? 'En el próximo cambio, registra cómo te sientes.' : calm];
  }
  if (observed?.who==='Rival' && observed.shot==='Saque' && negative(observed.quality)) return ['En el segundo saque rival, devuelve profundo con margen. Avanza si la siguiente pelota queda corta.',calm];
  if (observed?.who==='Rival' && positive(observed.quality) && observed.shot==='Red') return ['Cuando el rival suba, juega bajo a sus pies o usa un globo si queda cerca de la red.',calm];
  if (observed?.who==='Rival' && positive(observed.quality) && observed.shot==='Saque') return ['Bloquea la devolución profunda al centro para neutralizar el saque.',calm];
  if (observation.confidence==='Baja' || critical(match.sets[match.set])) return ['Asegura el primer saque con margen y juega la siguiente pelota cruzada.',calm];
  if (match.goals.includes('Elegir mejor cuándo subir a la red')) return [fixes.Red,calm];
  if (match.goals.includes('Asegurar el primer saque')) return [fixes.Saque,calm];
  return ['Sin un patrón observado, juega cruzado con margen y cambia de dirección con una pelota cómoda.',long && !observation.fatigue ? 'En el próximo cambio, registra cómo te sientes.' : calm];
}
get('feelForm').onsubmit = event => {
  event.preventDefault();
  const match = active();
  if (get('feelForm').querySelector('button.primary').disabled) return;
  const ms = elapsed(match);
  const fields = Object.fromEntries(new FormData(event.currentTarget));
  const observation = {...fields,unit:score().points||score().super?'puntos':'games',minute:Math.floor(ms/60000),set:match.set+1,score:[(score().points??score()).me,(score().points??score()).rival],scoreLabel:SillaScore.label(score())};
  observation.levels = readFeelings(fields);
  observation.feelingMoments=match.feelingDraft.moments;
  observation.groupedFeelings=true;
  observation.fatigue = ['', 'Baja','Media','Alta'][observation.levels.fatigue||0];
  observation.confidence = ['', 'Baja','Media','Alta'][observation.levels.confidence||0];
  const tacticalReading={...observation,fatigue:observation.levels.fatigue===3?'Alta':observation.levels.fatigue?'Baja':''};
  const [general] = tactical(match,tacticalReading,ms);
  const pattern=observation.rivalPattern || [...match.observations].reverse().find(item=>item.rivalPattern)?.rivalPattern || match.rival?.pattern || '';
  const {serving:tip,receiving:alternative} = pointPlans(match,{...observation,rivalPattern:pattern,
    rivalServing:observation.rivalServing || [...match.observations].reverse().find(item=>item.rivalServing)?.rivalServing || match.rival?.serve,
    rivalReturning:observation.rivalReturning || [...match.observations].reverse().find(item=>item.rivalReturning)?.rivalReturning || match.rival?.returning
  },ms,general);
  const previous = [...match.observations].reverse().find(item=>item.quality);
  const source = observation.quality ? observation : previous;
  const basis = observation.fatigue && observation.fatigue!=='Baja' ? 'Fatiga '+observation.fatigue.toLowerCase() : source ? source.who+' · '+source.shot+' · '+source.quality : 'Marcador, sensaciones y objetivos disponibles';
  (match.recommendations ??= []).push({minute:observation.minute,set:observation.set,tip,alternative,basis,source:source??null,levels:observation.levels,rivalServing:observation.rivalServing,rivalReturning:observation.rivalReturning,rivalPattern:pattern});
  if (observation.quality || Object.keys(observation.levels).length || observation.rivalServing || observation.rivalReturning || observation.rivalPattern) match.observations.push(observation);
  get('adviceHorizon').textContent = observation.unit==='puntos'?'Próximos puntos':'Próximos dos games';
  get('adviceBasis').textContent = [basis,pattern && readingLabel('rivalPattern',pattern)].filter(Boolean).join(' · ');
  save();
  renderPlan('mainTip',tip);
  renderPlan('otherTip',alternative);
  get('momentum').textContent=describeRun(match);
  match.recommendations.at(-1).momentum=get('momentum').textContent;

  match.lastFeelings={levels:{...match.feelingDraft.levels},moments:{...match.feelingDraft.moments}};
  delete match.feelingDraft;save();
  show('advice');
};
get('finish').onclick = () => {
  get('closeForm').reset();
  get('closeStatus').textContent = active().end===null ? 'Guardar como inconcluso con el marcador actual.' : 'Confirma el resultado registrado.';
  const assessment = get('assessment');
  assessment.replaceChildren();
  active().goals.forEach((goal,index) => {
    const label = document.createElement('label');
    label.textContent = goal;
    const select = document.createElement('select');
    select.name = 'goal'+index;
    for (const value of ['Sin evidencia suficiente','Cumplido','Parcial','No cumplido']) select.add(new Option(value));
    label.append(select);
    assessment.append(label);
  });
  get('autoPoints').textContent='Puntaje automático · '+competitionPoints(active());
  renderFeelings('closingFeelings');
  show('close');
};
get('closeForm').onsubmit = event => {
  event.preventDefault();
  const match = active();
  if (!match) return;
  const form = new FormData(event.currentTarget);
  const earned=competitionPoints(match);
  const finished = {...match,earned,finalNote:String(form.get("finalNote")??"").trim(),observations:[...match.observations]};
  SillaScore.close(finished,Date.now());
  const levels=readFeelings(Object.fromEntries(form));
  const last=score();
  if(Object.keys(levels).length) finished.observations.push({closing:true,groupedFeelings:true,levels,minute:Math.floor(elapsed(finished)/60000),set:match.set+1,score:[last.me,last.rival],scoreLabel:SillaScore.label(last)});
  finished.finalSummary=matchReview(finished);
  finished.shotAnalysis=shotAnalysis(finished);
  finished.assessment = match.goals.map((goal,index)=>[goal,form.get('goal'+index)]);
  const previous = data;
  data = {...data,active:null,history:[finished,...data.history.filter(item=>item.number!==finished.number)]};
  if (!save()) { data=previous; return; } get('setupForm').reset();  get('setupForm').onchange(); get('notice').textContent=''; report(finished);
};
function competitionPoints(match){
 return ['Ranking','Liga'].includes(match.kind) ? 1+match.sets.filter(set=>SillaScore.winner(set)==='me').length : 0;
}
function displayPoints(match){
 return ['Ranking','Liga','Amistoso'].includes(match.kind)?competitionPoints(match):(match.earned??'No registrado');
}
function matchReview(match){
 const sets=SillaScore.played(match);
 const lead=sets.map(set=>SillaScore.winner(set));
 let appreciation='El marcador permite revisar los sets jugados.';
 if(match.result==='Inconcluso')appreciation='Partido inconcluso. El marcador refleja el avance registrado.';
 else if(lead.length===3&&lead[0]!==lead[2])appreciation=lead[2]==='me'?'Remontaste tras perder el primer set y ganaste el tercer set.':'Ganaste el primer set, pero el rival se llevó los dos siguientes.';
 else if(lead.length===3)appreciation='El partido se decidió en el tercer set.';
 else if(lead.length===2&&lead[0]&&lead[0]===lead[1])appreciation=lead[0]==='me'?'Sostuviste la ventaja en ambos sets.':'El rival ganó ambos sets.';
 const context=[];
 if(match.player?.name)context.push('Jugador · '+match.player.name+'.');
 if(match.age&&match.rivalAge){
  const difference=match.age-match.rivalAge;
  context.push(difference===0?'Misma edad registrada.':'Diferencia de edad · '+Math.abs(difference)+' años. '+(difference>0?'Eres mayor que el rival.':'Eres menor que el rival.'));
 }
 for(const [i,set] of sets.entries()){
  const events=(match.progress??[]).filter(event=>event.set===i);
  if(SillaScore.winner(set)==='me'&&events.some(event=>event.rival-event.me>=2))context.push('Set '+(i+1)+' · remontaste una desventaja de al menos dos '+(set.super?'puntos':'games')+'.');
 }
 for(const [,key,label] of feelings){
  const values=(match.observations??[]).map(item=>item.levels?.[key]).filter(value=>[1,2,3].includes(value));
  if(values.length>1&&values[0]!==values.at(-1)){
   const ideal=value=>value===2||(key==='fatigue'&&value===1);
   const change=!ideal(values[0])&&ideal(values.at(-1))?'volviste a un nivel favorable':ideal(values[0])&&!ideal(values.at(-1))?'terminaste fuera del nivel favorable':'cambió durante el partido';
   context.push(label+' · '+change+' ('+values[0]+' → '+values.at(-1)+').');
  }
 }
 const last=match.recommendations?.at(-1)?.momentum;
 return ['Marcador final · '+formatSets(match)+'. '+match.result+'.',appreciation,...context,...(last&&!last.includes('sin confirmar')?['Última lectura registrada · '+last]:[])];
}
function shotAnalysis(match){
 const entries=(match.shotsBySet??[]).flatMap((item,index)=>item?[{...item,index}]:[]);
 if(!entries.length)return ['Sin golpes registrados.'];
 const lines=entries.map(item=>'Set '+(item.index+1)+' · Winners '+item.winners+' · Errores no forzados '+item.errors+' · Balance '+(item.winners-item.errors)+'.');
 for(let i=1;i<entries.length;i++){
  const previous=entries[i-1],current=entries[i];
  for(const [key,label] of [['winners','Winners'],['errors','Errores no forzados'],['aces','Aces'],['doubleFaults','Dobles faltas']]){
   if(current[key]==null||previous[key]==null)continue;
   const delta=current[key]-previous[key];
   lines.push('Set '+(previous.index+1)+' → '+(current.index+1)+' · '+label+' '+(delta>0?'aumentaron en '+delta:delta<0?'bajaron en '+(-delta):'se mantuvieron')+'.');
  }
 }
 for(const [key,label] of [['aces','Aces'],['doubleFaults','Dobles faltas']]){const recorded=entries.filter(item=>item[key]!=null);for(const item of recorded)lines.push('Set '+(item.index+1)+' · '+label+' '+item[key]+'.');if(recorded.length)lines.push('Total registrado · '+label+' '+recorded.reduce((sum,item)=>sum+item[key],0)+'.');}
 const winners=entries.reduce((sum,item)=>sum+item.winners,0),errors=entries.reduce((sum,item)=>sum+item.errors,0);
 lines.push('Total · Winners '+winners+' · Errores no forzados '+errors+' · Balance '+(winners-errors)+'.');
 if(entries.length>1){
  const first=entries[0],last=entries.at(-1),w=last.winners-first.winners,e=last.errors-first.errors;
  lines.push(w>=0&&e<0?'Cerraste con igual o mayor cantidad de winners y menos errores registrados.':w>0&&e>0?'Cerraste con más winners y también más errores: aumentó la producción ofensiva junto con el costo en fallos.':w<0&&e>0?'Cerraste con menos winners y más errores registrados. Prioriza control antes de aumentar el riesgo.':w<0&&e<=0?'Cerraste con menos winners y una cantidad igual o menor de errores registrados.':'El cierre mantuvo o mejoró el balance entre winners y errores registrados.');
 }
 lines.push('La comparación usa cantidades registradas por set. Los sets pueden tener distinta duración y el desempate decisivo tiene menos puntos que un set normal.');
 return lines;
}
function report(match) {
  const body = get('reportBody');
  body.replaceChildren();
  function section(title, lines) {
    const card = document.createElement('section');
    card.className = 'card';
    const heading = document.createElement('h3');
    heading.textContent = title;
    const list = document.createElement('ul');
    for (const line of lines) {
      const item = document.createElement('li');
      item.textContent = line;
      list.append(item);
    }
    card.append(heading,list);
    body.append(card);
  }
  for(const [index,set] of match.sets.entries())if(set.me||set.rival||set.evolution)body.append(evolutionCard(set,index));
  section('Resultado y duración',[
    summary(match),
    rivalProfile(match),
    'Duración '+(match.durationUnknown?'sin registrar':clock(elapsed(match),true)),
    'Formato del tercero · '+(match.format==='super'?'Súper tie-break a 10 puntos':match.format==='tie'?'Tie-break a 7 puntos':match.format==='normal'?'Set normal':'Sin informar')
  ]);
  const context = [];
  if (match.age) context.push('Mi edad · '+match.age+' años.');
  if (match.age && match.rivalAge) context.push('Edades registradas: '+match.age+' y '+match.rivalAge+' años.');
  const observations = match.observations ?? [];
  for (const [label,test] of [['Antes de 75 min',minute=>minute<75],['Desde 75 min',minute=>minute>=75]]) {
    const entries = observations.filter(item=>test(item.minute));
    if (!entries.length) continue;
    context.push(label);
    for (const item of entries) {
      const values = [];
      if (item.quality) values.push(item.who+' · '+item.shot+' · '+item.quality);
      if(item.groupedFeelings) for(const [group,key,labels,codes] of feelingGroups){const index=codes.indexOf(item.levels[key]);if(index>=0)values.push(group+' · '+labels[index]);}
      if (item.levels && !item.groupedFeelings) for(const [,id,label,...options] of feelings) if(item.levels[id]) values.push(label+' '+item.levels[id]+' '+options[item.levels[id]-1]);
      if (item.rivalPattern) values.push('Patrón de juego · '+readingLabel('rivalPattern',item.rivalPattern));
      if (item.note) values.push(item.note);
      if (item.rivalServing) values.push('Rival sirviendo · '+readingLabel('rivalServing',item.rivalServing));
      if (item.rivalReturning) values.push('Rival recibiendo · '+readingLabel('rivalReturning',item.rivalReturning));
      if (item.fatigue && !item.levels) values.push('Fatiga '+item.fatigue.toLowerCase());
      if (item.confidence && !item.levels) values.push('Confianza '+item.confidence.toLowerCase());
      context.push('Min '+item.minute+' · set '+item.set+' ('+(item.scoreLabel??item.score.join('–'))+') · '+values.join(' · '));
    }
  }
  if (!observations.length) context.push('Sin observaciones durante el partido.');
  section('Resumen y apreciación final',[...(match.finalSummary??matchReview(match)),...(match.finalNote?[match.finalNote]:[])]);
  section('Golpes registrados y evolución',shotAnalysis(match));
  section('Diagnóstico por tramos',context);
  if(match.recommendations?.length) section('Recomendaciones de Juego',match.recommendations.flatMap(item=>[
    'Min '+item.minute+' · Set '+item.set+' · '+item.basis+(item.momentum?' · '+item.momentum:''),
    'Sirviendo · '+item.tip,
    'Recibiendo · '+item.alternative
  ]));
  section('Objetivos',match.assessment?.length ? match.assessment.map(([goal,value])=>goal+' — '+value+' (autoevaluación)') : ['Sin objetivos seleccionados.']);
  const priorities = [...new Set(observations.filter(item=>item.who==='Yo' && negative(item.quality)).reverse().map(item=>item.shot))].slice(0,3);
  const training = priorities.length ? priorities : ['Saque','Revés'];
  section('Ajustes de juego',training.map(shot=>fixes[shot]));
  section('Entrenamiento semanal',training.map(shot=>drills[shot]));
  show('report');
}

function rivalProfile(match) {
  return 'Lateralidad · '+(match.hand||'Desconocida')+' | Edad aproximada · '+(match.rivalAge?match.rivalAge+' años':'Sin informar')+' | Categoría · '+(match.category||'Sin informar');
}
function readFeelings(fields) {
  return Object.fromEntries(feelings.map(([,id])=>[id,Number(fields['level_'+id])]).filter(([,n])=>[1,2,3].includes(n)));
}
const feelingGroups=[
 ['Físico','fatigue',['Fresco y ligero','Exigido, pero sostenible','Agotado / Sin piernas'],[1,2,3],'#dcf7e4'],
 ['Mental','confidence',['Sereno y enfocado','Algo tenso o disperso','Bloqueado o muy frustrado'],[2,1,3],'#ffe3e7'],
 ['Técnico','stroke',['Golpes fluidos y con control','Golpes irregulares, con margen','Golpes sin control o sin margen'],[2,1,3],'#e1f1ff']
];
function renderFeelings(id,alertId,initial={}){
 const root=get(id),quick=id==='feelingControls',chosen={...initial},cards=[];
 root.replaceChildren();
 for(const [group,key,labels,values,tone] of feelingGroups){
  const field=document.createElement('fieldset');field.className='card feeling-panel';
  field.style.setProperty('--tone',tone);field.style.background=tone;field.style.color='#111';
  const legend=document.createElement('legend');legend.textContent=group;field.append(legend);
  const input=document.createElement('input');input.type='hidden';input.name='level_'+key;field.append(input);
  const buttons=[];
  for(const [i,label] of [...labels,'Sin registrar'].entries()){
   const value=values[i]??0;
   const button=document.createElement('button');button.type='button';button.className='wide level';
   button.textContent=i<3?(i+1)+' · '+label:label;
   button.onclick=()=>{
    if(quick){
     const match=active(),draft=match.feelingDraft;
     const before={levels:draft.levels,moments:draft.moments},last=match.lastFeelings;
     draft.levels={...draft.levels,[key]:value};
     draft.moments={...draft.moments,[key]:{minute:Math.floor(elapsed(match)/60000),set:match.set+1,score:SillaScore.label(score())}};
     match.lastFeelings={levels:draft.levels,moments:draft.moments};
     if(!save()){Object.assign(draft,before);match.lastFeelings=last;return;}
    }
    chosen[key]=value;refresh();
   };
   field.append(button);buttons.push(button);
  }
  root.append(field);cards.push({key,values,input,buttons});
 }
 function refresh(){
  for(const {key,values,input,buttons} of cards){
   input.value=chosen[key]||'';
   buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(chosen[key]===(values[i]??0))));
  }
  if(alertId)get(alertId).textContent=feelingGroups.filter(([,key,,values])=>chosen[key]===values[2]).length>=2?'Reduce el riesgo: elige una zona amplia y juega con margen.':'';
 }
 refresh();
}
function readingLabel(name,value) {
 const select=get('feelForm').elements[name];
 return [...select.options].find(option=>option.value===value)?.textContent||'Sin observar';
}
function chronologicalHistory() {
  return [...data.history].sort((a,b)=>a.start-b.start || a.number-b.number);
}
function summary(match) {
  const position=chronologicalHistory().findIndex(item=>item.number===match.number)+1;
  return 'N.º '+position+' · '+new Date(match.start).toLocaleDateString('es-CL')+
    ' · Rival '+(match.rivalName||'No registrado')+' · '+(match.kind||'Sin informar')+
    ' · Puntaje propio '+(displayPoints(match))+' · Resultado '+(match.result||'No registrado')+
    ' · Ganador '+winnerName(match)+' · '+formatSets(match)+' · '+clock(elapsed(match),true);
}
function home() { if (active()) openMarker(); else show('setup'); }
function writeHistory(history) {
  const previous=data;
  data={...data,history};
  if(save()) {get('notice').textContent='';return true;}
  data=previous;return false;
}
function rivalHistoryKey(match){
 return (match.rivalName??'').trim().normalize('NFC').toLocaleLowerCase('es');
}
function monthKey(timestamp){
 const date=new Date(timestamp);
 return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');
}
function periodRows(history,from,to,type,rival=''){
 return history.map((match,i)=>[i,match]).filter(([,match])=>{
  const month=monthKey(match.start);
  return month>=from&&month<=to&&(!rival||rivalHistoryKey(match)===rival)&&
   (!type||(type==='ranking'?['Ranking','Liga'].includes(match.kind):match.kind==='Liga'));
 });
}
for(const id of ['historyRival','historyFrom','historyTo','historyType'])get(id).onchange=openHistory;
function openHistory() {
 const filter=get('historyRival'),previous=filter.value;
 const ordered=chronologicalHistory();
 const from=get('historyFrom'),to=get('historyTo'),type=get('historyType').value;
 if(!from.value)from.value=ordered.length?monthKey(ordered[0].start):monthKey(Date.now());
 if(!to.value)to.value=monthKey(Date.now());
 const valid=!!from.value&&!!to.value&&from.value<=to.value;
 get('historyPeriodError').textContent=valid?'':'Revisa el período: Desde debe ser anterior o igual a Hasta.';

 const names=new Map();
 for(const match of ordered){const key=rivalHistoryKey(match);if(key)names.set(key,match.rivalName.trim());}
 filter.replaceChildren(new Option('Todos los rivales',''));
 for(const [key,name] of [...names].sort((a,b)=>a[1].localeCompare(b[1],'es')))filter.add(new Option(name,key));
 filter.value=names.has(previous)?previous:'';
 const selected=filter.value;
 const rows=valid?periodRows(ordered,from.value,to.value,type,selected):[];
 const points=rows.reduce((sum,[,match])=>sum+competitionPoints(match),0);
 get('historyPoints').textContent=valid?(type==='ranking'?'Puntaje Ranking y Liga':type==='liga'?'Puntaje Liga':'Puntaje del período')+' · '+points+' puntos · '+rows.length+' partidos':'';

 const totals=statistics(rows.map(([,match])=>match));
 get('h2h').textContent=selected?'H2H en partidos ganados · Jugador '+totals.matches[1]+' — '+totals.matches[2]+' '+names.get(selected):'';

  const history=get('history');history.replaceChildren();
  if (!rows.length) {
    history.textContent=data.history.length?'No hay partidos para esta consulta.':'Todavía no hay partidos guardados.';
    show('historyScreen');return;
  }
  const wrapper=document.createElement('div');wrapper.className='history-scroll';wrapper.tabIndex=0;
  wrapper.setAttribute('role','region');wrapper.setAttribute('aria-label','Historial de partidos');
  const table=document.createElement('table');table.className='history-table';
  const header=table.createTHead().insertRow();
  for(const title of ['Código','Fecha','Rival','Tipo de partido','Puntaje','Resultado','Duración','Nota partido','Acciones']) {
    const th=document.createElement('th');th.scope='col';th.textContent=title;header.append(th);
  }
  const body=table.createTBody();
  for(const [i,match] of rows) {
    const row=body.insertRow();
    for(const value of [i+1,new Date(match.start).toLocaleDateString('es-CL',{day:'2-digit',month:'2-digit',year:'numeric'}),match.rivalName||'No registrado',match.kind||'Sin informar',displayPoints(match)]) row.insertCell().textContent=value;
    const result=document.createElement('button');result.textContent=formatSets(match);result.onclick=()=>report(match);
    result.setAttribute('aria-label','Ver detalle del resultado '+formatSets(match));row.insertCell().append(result);
    row.insertCell().textContent=match.durationUnknown?'Sin registrar':clock(elapsed(match),true);
    const grade=row.insertCell();grade.textContent=SetEvolution.matchGrade(match).label;
    grade.title='Promedio de las notas de todos los sets jugados. El desempate decisivo cuenta como otro set. Una nota provisional conserva el máximo evaluado.';
    const actions=document.createElement('div');actions.className='row';
    const edit=document.createElement('button');edit.textContent='Editar';edit.onclick=()=>openEdit(match);
    const remove=document.createElement('button');remove.textContent='Eliminar';remove.onclick=()=>{
      if(window.confirm('¿Eliminar este partido del historial?')&&writeHistory(data.history.filter(item=>item.number!==match.number)))openHistory();
    };
    const view=document.createElement('button');view.textContent='Ver Resumen';view.onclick=()=>report(match);
    actions.append(view,edit,remove);row.insertCell().append(actions);
  }
  wrapper.append(table);history.append(wrapper);show('historyScreen');
}
get("addPast").onclick=()=>openEdit(null);
function openEdit(match) {
 const adding=!match;
 if(adding)match={number:data.next,start:Date.now(),end:Date.now(),kind:'Ranking',sets:[],result:"Inconcluso",observations:[],assessment:[]};
 get("historyTitle").textContent=adding?"Agregar partido anterior":"Editar partido";
 get("historyForm").querySelector("button.primary").textContent=adding?"GUARDAR PARTIDO":"GUARDAR EDICIÓN";
 const root=get('historyFields');root.replaceChildren();get('editError').textContent='';
 const date=new Date(match.start);
 const local=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
 const original=formatSets(match)==='Sin marcador'?'':formatSets(match);
 const fields=[['date','Fecha','date',local],['rivalName','Rival','text',match.rivalName],['kind','Tipo de partido',['Sin informar','Amistoso','Liga','Ranking'],match.kind],['score','Marcador Yo/Rival','text',original]];
 fields.push(['format','Tercer set',['Normal','Tie-break (7)','Súper tie-break'],match.format==='super'||match.sets[2]?.super?'Súper tie-break':match.format==='tie'||match.sets[2]?.tieOnly?'Tie-break (7)':'Normal']);
 if(adding)fields.push(['incomplete','Estado',['Terminado','Inconcluso'],'Terminado']);
 fields.splice(1,0,['rivalId','Rival registrado',[['','Ingresar nombre manualmente'],...[...(data.rivals??[])].sort((a,b)=>a.name.localeCompare(b.name,'es')).map(rival=>[rival.id,rival.name])],(data.rivals??[]).find(rival=>rival.id===match.rival?.id&&rivalHistoryKey({rivalName:rival.name})===rivalHistoryKey(match))?.id??'']);
 fields.push(['duration','Duración (HH/MM/SS)','text',adding||match.durationUnknown||!Number.isFinite(match.end)?'':clock(elapsed(match),true).replaceAll(':','/')]);
 fields.push(['finalNote','Apreciación personal (opcional)','textarea',match.finalNote]);
 for(const [name,title,type,value] of fields){
  const label=document.createElement('label');label.textContent=title;
  const input=document.createElement(Array.isArray(type)?'select':type==='textarea'?'textarea':'input');
  input.name=name;input.className='edit-field';
  if(Array.isArray(type))for(const option of type)input.add(Array.isArray(option)?new Option(option[1],option[0]):new Option(option));
  else if(type!=='textarea')input.type=type;
  if(value!=null)input.value=value;

  if(name==='date'||(adding&&name==='rivalName'))input.required=true;
  label.append(input);root.append(label);
 }
 const statsEditor=document.createElement('details');const statsTitle=document.createElement('summary');statsTitle.textContent='Evolución: corregir estadísticas y secuencia por set';statsEditor.append(statsTitle);
 for(let i=0;i<3;i++){
 const old=match.sets[i]??{},group=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent='Set '+(i+1);group.append(legend);
 const defs=[['winners','Winners'],['errors','Errores no forzados'],['aces','Aces'],['doubleFaults','Dobles faltas']];
 for(const [key,label] of defs){const l=document.createElement('label'),input=document.createElement('input');l.textContent=label+' (vacío: sin registrar)';input.type='number';input.min=0;input.step=1;input.name='evo'+i+key;input.value=old.evolutionStats?.[key]??match.shotsBySet?.[i]?.[key]??'';l.append(input);group.append(l);}
 const l=document.createElement('label'),select=document.createElement('select');l.textContent='Primer servidor';select.name='evo'+i+'server';for(const [v,t] of [['','Sin registrar'],['me','YO'],['rival','RIVAL']])select.add(new Option(t,v));select.value=typeof old.firstServer==='boolean'?(old.firstServer?'me':'rival'):'';l.append(select);group.append(l);
 const q=document.createElement('label'),input=document.createElement('textarea');q.textContent='Secuencia de games (puntos en desempate decisivo), desde 0/0: separa con coma';input.name='evo'+i+'sequence';input.value=old.sequence?.map(p=>p.me+'/'+p.rival).join(', ')??'';q.append(input);group.append(q);statsEditor.append(group);
 }root.append(statsEditor);
 const editForm=get('historyForm');
 const editPicker=editForm.elements.rivalId;
 editPicker.onchange=()=>{const rival=(data.rivals??[]).find(item=>item.id===editPicker.value);if(rival)editForm.elements.rivalName.value=rival.name;editForm.elements.rivalName.readOnly=!!rival;};
 if(editPicker.value)editPicker.onchange();
 show('historyEdit');
 get('historyForm').onsubmit=event=>{
  event.preventDefault();get('editError').textContent='';
  const form=Object.fromEntries(new FormData(event.currentTarget));
  try {
   const start=form.date===local?match.start:new Date(form.date+'T00:00:00').setHours(date.getHours(),date.getMinutes(),date.getSeconds(),date.getMilliseconds());

   const rivalName=form.rivalName.trim();
   if(!Number.isFinite(start)||(!rivalName&&(adding||match.rivalName)))throw Error('Revisa la fecha, el rival y el puntaje.');
   let sets=match.sets,result=match.result;
   let newFormat=form.format==='Súper tie-break'?'super':form.format==='Tie-break (7)'?'tie':'normal';
   const third=form.score.trim().split(/\s+-\s+/)[2]?.trim().match(/^(\d+)\s*[\/-]\s*(\d+)$/);
   if(newFormat==='normal'&&third&&Math.max(Number(third[1]),Number(third[2]))>=10){
    if(!window.confirm('El tercer resultado corresponde a puntos. ¿Guardar como Súper tie-break a 10?'))return;
    newFormat='super';
    event.currentTarget.elements.format.value='Súper tie-break';
   }
   if(adding||form.score.trim()!==original||newFormat!==(match.format??'normal')) {
    const format=newFormat;
    const tokens=form.score.trim().split(/\s+-\s+/).map((token,i)=>{
     if(i===2&&format!=='normal')return token.replace(/^(\d+)\s*-\s*(\d+)$/,'$1/$2');
     const previous=match.sets[i];
     return previous?.points && token.trim()===previous.me+'/'+previous.rival ? token+' ('+previous.points.me+'/'+previous.points.rival+')':token;
    });
    const normalized=tokens.join(' - ');
    try {sets=parseSets(normalized,format,false);result=sets.filter(set=>SillaScore.winner(set)==='me').length===2?'Ganado':'Perdido';}
    catch(error){if(adding?form.incomplete!=='Inconcluso':match.result!=='Inconcluso')throw error;sets=parseSets(normalized,format,true);result='Inconcluso';}
   }
   const duration=parseDuration(form.duration);
   if(!Number.isSafeInteger(start+(duration??0)))throw Error('Revisa la duración.');
   const selectedRival=(data.rivals??[]).find(item=>item.id===form.rivalId);
   const updated={...match,format:newFormat,rival:selectedRival?{...selectedRival}:rivalName===match.rivalName?match.rival:null,start,end:start+(duration??0),restTotal:0,restStarted:null,restStopped:null,durationUnknown:duration===null,rivalName,kind:form.kind,sets,result,finalNote:form.finalNote.trim(),
     ...(adding?{manual:true}:{})};
   updated.sets=updated.sets.map((set,i)=>{
    const old=match.sets[i]??{},stats={};for(const key of ['winners','errors','aces','doubleFaults']){const raw=form['evo'+i+key];if(raw!==''){const n=Number(raw);if(!Number.isInteger(n)||n<0)throw Error('Estadística inválida');stats[key]=n;}}
    const raw=form['evo'+i+'sequence'].trim();let sequence=[];
    if(raw)sequence=raw.split(',').map(token=>{const m=token.trim().match(/^(\d+)\/(\d+)$/);if(!m)throw Error('Secuencia inválida: usa 0/0, 1/0, …');return {me:Number(m[1]),rival:Number(m[2])};});
    if(JSON.stringify(sequence.map(p=>[p.me,p.rival]))===JSON.stringify(old.sequence?.map(p=>[p.me,p.rival])??[]))sequence=old.sequence??sequence;
    const next={...old,...set,sequence,evolutionStats:stats};if(!set.points)delete next.points;delete next.firstServer;if(form['evo'+i+'server'])next.firstServer=form['evo'+i+'server']==='me';
    next.evolution=SetEvolution.calculate(next);return next;
   });
   updated.shotsBySet=updated.sets.map(set=>({...set.evolutionStats}));
   updated.earned=competitionPoints(updated);
   updated.finalSummary=matchReview(updated);
   updated.shotAnalysis=shotAnalysis(updated);
   if(adding){
    const previous=data;
    data={...data,next:data.next+1,history:[updated,...data.history]};
    if(!save()){data=previous;throw Error('No se pudo guardar. Vuelve a intentar.');}
    openHistory();get('notice').textContent='Partido guardado';return;
   }
   if(!writeHistory(data.history.map(item=>item.number===match.number?updated:item)))throw Error('No se pudo guardar. Vuelve a intentar.');
   openHistory();get('notice').textContent='Cambios guardados';
  }catch(error){get('editError').textContent=error.message;}
 };
}
get('cancelEdit').onclick=openHistory;
get('newMatch').textContent = 'VOLVER AL HISTORIAL';
get('newMatch').onclick = openHistory;
get('tabMatch').onclick = home;
get('tabHistory').onclick = openHistory;
const rivalFields=[
 ['hand','Mano dominante',[['Diestro','Diestro'],['Zurdo','Zurdo']]],
 ['category','Categoría',['1','2','3','4','5'].map(n=>[n,n])],
 ['backhand','Revés',[['one','A una mano'],['two','A dos manos'],['mixed','Mixto']]],
 ['slice','Uso del slice',[['high','Alto'],['medium','Medio'],['low','Bajo']]],
 ['pattern','Patrón de juego',[['baseline','Fondo'],['net','Sube a la red'],['short','Sube tras bola corta'],['mixed','Alterna fondo y red']]],
 ['serve','Saque',[['strong','Primer saque dominante'],['second','Segundo saque atacable']]],
 ['returning','Devolución',[['deep','Profunda'],['short','Corta']]]
];
const rivalForm=get('rivalForm'),picker=get('rivalSelect');
let editingRival=null;
for(const [name,title,options] of rivalFields){
 const label=document.createElement('label'),select=document.createElement('select');
 label.textContent=title;select.name=name;select.className='edit-field';
 select.add(new Option('Sin informar',''));
 for(const [value,copy] of options)select.add(new Option(copy,value));
 label.append(select);get('rivalTechnical').append(label);
}
function refreshRivals(){
 const selected=picker.value;
 picker.replaceChildren(new Option('Selecciona un rival guardado',''));
 const list=get('rivalList');list.replaceChildren();
 for(const rival of [...(data.rivals??[])].sort((a,b)=>a.name.localeCompare(b.name,'es'))){
  picker.add(new Option(rival.name+(rival.age?' · '+rival.age+' años':''),rival.id));
  const button=document.createElement('button');button.className='wide';button.textContent='Editar · '+rival.name;
  button.onclick=()=>{editingRival=rival.id;for(const name of ['name','age',...rivalFields.map(field=>field[0])])rivalForm.elements[name].value=rival[name]??'';};
  const remove=document.createElement('button');remove.type='button';remove.textContent='Eliminar';
  remove.setAttribute('aria-label','Eliminar rival '+rival.name);
  remove.onclick=()=>{
   if(data.active?.rival?.id===rival.id){get('notice').textContent='Finaliza el partido antes de eliminar a este rival.';return;}
   if(!confirm('¿Quitar a '+rival.name+' de Rivales? Los partidos anteriores conservarán su nombre.'))return;
   const previous=data;
   data={...data,rivals:data.rivals.filter(r=>r.id!==rival.id)};
   if(!save()){data=previous;return;}
   if(editingRival===rival.id){editingRival=null;rivalForm.reset();}
   refreshRivals();get('notice').textContent='Rival eliminado de la lista.';
  };
  const row=document.createElement('div');row.className='row rival-actions';row.append(button,remove);list.append(row);
 }
 picker.value=selected;
}

get('newRival').onclick=()=>{editingRival=null;rivalForm.reset();};
get('tabRivals').onclick=()=>{refreshRivals();show('rivals');};
rivalForm.onsubmit=event=>{
 event.preventDefault();
 const fields=Object.fromEntries(new FormData(rivalForm)),name=fields.name.trim();
 if(!name){get('notice').textContent='Ingresa el nombre del rival.';return;}
 const rival={...fields,name,age:Number(fields.age)||null,id:editingRival??crypto.randomUUID()};
 const previous=data;
 const oldRival=(data.rivals??[]).find(item=>item.id===rival.id);
 const norm=value=>(value??'').trim().normalize('NFC').toLocaleLowerCase('es');
 const unique=oldRival&&(data.rivals??[]).filter(item=>norm(item.name)===norm(oldRival.name)).length===1;
 const rename=match=>{const linked=match.rival?.id===rival.id||(!match.rival?.id&&unique&&norm(match.rivalName)===norm(oldRival.name));return linked?{...match,rivalName:name,rival:{...(match.rival??{}),id:rival.id,name}}:match;};
 data={...data,rivals:[...(data.rivals??[]).filter(item=>item.id!==rival.id),rival],history:data.history.map(rename),active:data.active?rename(data.active):null};
 if(!save()){data=previous;return;}
 editingRival=null;rivalForm.reset();refreshRivals();
 get('notice').textContent='Rival guardado';
};
refreshRivals();

function parseDuration(input){
 const text=input.trim();
 if(!text)return null;
 const parts=text.match(/^(\d{2,})([/:])([0-5]\d)\2([0-5]\d)$/);
 if(!parts)throw Error('Ingresa la duración en HH/MM/SS, por ejemplo 01/25/30.');
 const ms=(Number(parts[1])*3600+Number(parts[3])*60+Number(parts[4]))*1000;
 if(!Number.isSafeInteger(ms))throw Error('La duración está fuera de rango.');
 return ms;
}
function statistics(history) {
 const matches=[history.length,0,0], sets=[0,0,0], games=[0,0,0];
 let ms=0,missing=0;
 const timed=[0,0,0];
 for(const match of history){
  if(match.result==='Ganado')matches[1]++;
  if(match.result==='Perdido')matches[2]++;
  if(match.durationUnknown||!Number.isFinite(match.start)||!Number.isFinite(match.end))missing++;
  const hasDuration=!(match.durationUnknown||!Number.isFinite(match.start)||!Number.isFinite(match.end));
  if(hasDuration){ms+=elapsed(match);timed[0]++;}
  for(const set of match.sets??[]){
   const winner=SillaScore.winner(set);
   if(winner){if(hasDuration)timed[1]++;sets[0]++;sets[winner==='me'?1:2]++;}
   if(!set.super&&!set.tieOnly){if(hasDuration)timed[2]+=set.me+set.rival;games[1]+=set.me;games[2]+=set.rival;}
  }
 }
 games[0]=games[1]+games[2];
 return {matches,sets,games,ms,missing,timed};
}
function performance([total,won]){return total?Math.ceil(won*100/total)+'%':'—';}
get('tabStats').onclick=()=>{
 const {matches,sets,games,ms,missing,timed}=statistics(data.history);
 const rows=get('statsRows');rows.replaceChildren();
 for(const [label,values] of [['Partidos',[...matches,performance(matches)]],['Sets',[...sets,performance(sets)]],['Games',[...games,performance(games)]],['Total tiempo jugado',[clock(ms,true),'','','']],...['partido','set','game'].map((unit,i)=>['Duración promedio por '+unit,[timed[i]?clock(Math.round(ms/timed[i]/1000)*1000,true):'—','','','']])]){
  const row=rows.insertRow(), title=document.createElement('th');
  title.scope='row';title.textContent=label;row.append(title);
  for(const value of values)row.insertCell().textContent=value;
 }
 const undecided=matches[0]-matches[1]-matches[2];
 get('statsNote').textContent=[undecided?undecided+' partido(s) sin ganador incluidos en el total.':'',missing?missing+' partido(s) sin duración registrada, excluidos de los promedios.':''].filter(Boolean).join(' ');
 show('stats');
};
const playerForm=get('playerForm');
get('tabPlayer').onclick=()=>{
 const profile=data.player??{};
 playerForm.reset();
 for(const name of ['name','age','hand','backhand','slice'])if(profile[name]!=null)playerForm.elements[name].value=profile[name];
 get('playerPhoto').hidden=!profile.photo;
 if(profile.photo)get('playerPhoto').src=profile.photo;
 show('player');
};
playerForm.onsubmit=async event=>{
 event.preventDefault();
 const form=new FormData(playerForm),name=form.get('name').trim();
 if(!name){get('notice').textContent='Ingresa tu nombre.';return;}
 const button=playerForm.querySelector('button');button.disabled=true;
 try{
  let photo=data.player?.photo??null;
  const file=form.get('photo');
  if(file.size){
   const bitmap=await createImageBitmap(file);
   const canvas=document.createElement('canvas'),scale=Math.min(1,256/Math.max(bitmap.width,bitmap.height));
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
   photo=canvas.toDataURL('image/jpeg',.8);
  }
  const previous=data;
  data={...data};
  data.player={name,photo,age:Number(form.get('age'))||null,hand:form.get('hand'),backhand:form.get('backhand'),slice:form.get('slice')};
  data.history=data.history.map(match=>match.player?{...match,player:{...match.player,name}}:match);
  if(data.active?.player)data.active={...data.active,player:{...data.active.player,name}};
  if(!save()){data=previous;return;}
  get('tabPlayer').onclick();get('notice').textContent='Perfil guardado';
 }catch{get('notice').textContent='No se pudo leer la foto. Elige otra imagen.';}
 finally{button.disabled=false;}
};
let restAudio,lastRestTick=0;
const sound=get('restSound');
try{sound.checked=localStorage.getItem('silla-rest-sound')!=='off';}catch{}
sound.onchange=()=>{try{localStorage.setItem('silla-rest-sound',sound.checked?'on':'off');}catch{} if(sound.checked)prepareRestSound();};
function prepareRestSound(){
 if(!sound.checked)return;
 try{const Audio=window.AudioContext||window.webkitAudioContext;if(Audio){restAudio??=new Audio();restAudio.resume().catch(()=>{});}}catch{}
}
function playRestTone(){  try{const tone=restAudio.createOscillator(),gain=restAudio.createGain();tone.frequency.value=1100;gain.gain.value=.45;tone.connect(gain);gain.connect(restAudio.destination);tone.start();tone.stop(restAudio.currentTime+.38);}catch{}}
get('testRestSound').onclick=async()=>{
 if(!sound.checked)sound.click();
 prepareRestSound();
 try{await restAudio?.resume();if(restAudio?.state==='running'){playRestTone();get('restStatus').textContent='Pitido de prueba';}else get('restStatus').textContent='Audio no disponible';}catch{get('restStatus').textContent='Audio no disponible';}
};
function updateRestAlert(match,now){
 const due=match.restEnd;
 get('restStatus').textContent=due&&now>=due?'Descanso terminado':'';
 if(due&&now>=due&&lastRestTick>=due-(match.restDuration??90000)&&lastRestTick<due&&document.visibilityState==='visible'&&sound.checked&&restAudio?.state==='running'){
  playRestTone();
 }
 lastRestTick=now;
}
document.addEventListener('visibilitychange',()=>{lastRestTick=Date.now();});
if (active()) {
  openMarker();

} else home();
setInterval(()=>tick(),250);
document.addEventListener('visibilitychange',()=>tick());
window.addEventListener('pageshow',()=>tick());
let installPrompt;
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault(); installPrompt=event; get('install').hidden=false;
});
get('install').onclick=async()=>{
  if (!installPrompt) return;
  await installPrompt.prompt();
  installPrompt=null;
  get('install').hidden=true;
};
