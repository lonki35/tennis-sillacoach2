'use strict';
// Shared, offline context builder. No network calls or API keys. A future server
// adapter can consume matchContext without changing the match scoring engine.
const SillaContext=(()=>{
 const traits=['hand','backhand','slice','pattern','serve','returning'];
 function matchContext(match){
  return {result:match.result??'En curso',sets:(match.sets??[]).map((s,i)=>({set:i+1,format:s.super?'Súper tie-break 10':s.tieOnly?'Tie-break 7':'Normal',score:[s.me,s.rival],tiebreak:s.points??null,sequence:s.sequence??null,statistics:s.evolutionStats??null,unconfirmedStatistics:s.evolutionStats?null:(match.shotsBySet?.[i]??null),analysis:s.evolution??SetEvolution.calculate(s)})),objectives:match.goals??[],latestSensations:match.lastFeelings?.levels??null,opponentObservations:(match.observations??[]).filter(o=>o.rivalPattern||o.rivalServing||o.rivalReturning||(o.who==='Rival'&&o.quality)).map(o=>({minute:o.minute,set:o.set,score:o.score??null,pattern:o.rivalPattern??null,serving:o.rivalServing??null,returning:o.rivalReturning??null,shot:o.who==='Rival'?o.shot:null,quality:o.who==='Rival'?o.quality:null})),sensations:(match.observations??[]).filter(o=>o.levels||o.fatigue||o.confidence).map(o=>({minute:o.minute,set:o.set,score:o.score??o.marker??null,levels:o.levels??null,...(o.groupedFeelings?{interpretation:{fatigue:{1:'Fresco y ligero',2:'Exigido pero sostenible',3:'Agotado / Sin piernas'}[o.levels?.fatigue]??'Sin registrar',mental:{2:'Sereno y enfocado',1:'Algo tenso o disperso',3:'Bloqueado o muy frustrado'}[o.levels?.confidence]??'Sin registrar',technical:{2:'Golpes fluidos y con control',1:'Golpes irregulares con margen',3:'Golpes sin control o sin margen'}[o.levels?.stroke]??'Sin registrar'}}:{legacyFatigue:o.fatigue??null,legacyConfidence:o.confidence??null})})),opponent:Object.fromEntries(traits.filter(k=>match.rival?.[k]).map(k=>[k,match.rival[k]]))};
 }
 function buildConsultation(match,question='¿Qué funcionó?'){
  return 'Actúa como entrenador de tenis amateur. '+question+'\nResponde brevemente con: una observación respaldada por los datos, un ajuste para el próximo partido y un ejercicio concreto con meta medible. Indica los datos que falten; no inventes parciales, estadísticas ni causas psicológicas. La nota ya fue calculada por Tennis SillaCoach con su rúbrica; úsala como dato, sin recalcularla. El oponente se denomina «rival». Los nombres de ambos jugadores se han omitido.\n\nDatos registrados (null significa sin registrar; un cero es un cero confirmado):\n'+JSON.stringify(matchContext(match),null,2);
 }
 function nextGame(match){
  const set=match.sets?.[match.set],seq=set?.sequence??[],obs=[...(match.observations??[])].reverse().find(o=>o.levels),levels=match.lastFeelings?.levels??obs?.levels??{};
  if(levels.fatigue===3)return 'Fatiga alta registrada: juega cruzado profundo con margen y acorta solo ante una pelota corta cómoda.';
  if(levels.confidence===3||levels.stroke===3)return 'Sensación desfavorable registrada: devuelve al centro, construye cruzado y ataca solo una pelota corta clara.';
  const tail=seq.slice(-4);if(tail.length>=3){const last=tail.at(-1),first=tail[0],n=tail.length-1;
   if(last.rival-first.rival===n)return 'Cediste los últimos '+n+' '+(set.super||set.tieOnly?'puntos':'games')+': empieza profundo al centro y construye cruzado antes de cambiar dirección.';
   if(last.me-first.me===n)return 'Ganaste los últimos '+n+' '+(set.super||set.tieOnly?'puntos':'games')+': mantén margen cruzado y acelera solo cuando recibas una pelota corta.';
  }
  const goal=(match.goals??[])[0]??'';
  if(/slice/i.test(goal))return 'Objetivo slice: pruébalo profundo durante el intercambio y avanza solo si provoca una devolución corta.';
  if(/passing/i.test(goal)||match.rival?.pattern==='net')return 'Si el rival sube, juega primero bajo a sus pies y busca el espacio con la siguiente pelota.';
  if(/globo/i.test(goal))return 'Si el rival cierra la red, prepara el globo con altura y recupera el centro antes de la siguiente pelota.';
  if(/paralelo/i.test(goal))return 'Construye cruzado profundo y prueba el paralelo solo con tiempo y una pelota cómoda.';
  if(/devolver/i.test(goal))return 'Prioriza una devolución profunda al centro y entra al intercambio con un cruzado con margen.';
  return 'Juega profundo al centro, construye cruzado y busca una pelota corta antes de atacar.';
 }
 return {matchContext,buildConsultation,nextGame};
})();
