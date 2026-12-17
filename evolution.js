'use strict';
// Thresholds and weights of the requested coaching rubric.
const SetEvolution=(()=>{
 const weights={evolution:40,result:25,winners:12,errors:10,aces:5,doubleFaults:8};
 const thresholds={winnersPerGame:1.5,errorsPerGame:2,acesPerService:.75,doubleFaultsPerService:1};
 const bonus=[0,2,4,8,12,16];
 const limit=(n,max)=>Math.min(max,Math.max(0,n));
 function servicePoints(n,first){
  let own=0;
  for(let i=0;i<n;i++){const initial=i===0;const firstServes=initial||Math.floor((i-1)/2)%2===1;if(firstServes===first)own++;}
  return own;
 }
 function calculate(set){
  const decisive=!!(set.super||set.tieOnly),tally=decisive?set:set;
  const total=tally.me+tally.rival;
  const won=decisive?total>0&&Math.abs(set.me-set.rival)>=2&&Math.max(set.me,set.rival)>=(set.super?10:7):!!((set.me===6&&set.rival<=4)||(set.me===7&&[5,6].includes(set.rival))||(set.rival===6&&set.me<=4)||(set.rival===7&&[5,6].includes(set.me)));
  const mine=won&&set.me>set.rival;
  const parts={},missing=[];
  const points=set.points?set.points.me+set.points.rival:0;
  const hasTiebreak=!decisive&&Math.max(set.me,set.rival)===7&&Math.min(set.me,set.rival)===6;
  const validTiebreak=points>0&&Math.max(set.points.me,set.points.rival)>=7&&Math.abs(set.points.me-set.points.rival)>=2&&(Math.max(set.points.me,set.points.rival)===7||Math.abs(set.points.me-set.points.rival)===2)&&((set.points.me>set.points.rival)===(set.me>set.rival));
  const regular=decisive?0:total-(hasTiebreak?1:0);
  const games=decisive?total/4:total;
  const stats=set.evolutionStats??{};
  if(hasTiebreak&&!validTiebreak)missing.push('detalle de puntos del tie-break');
  const seq=set.sequence??[];
  let valid=seq.length===total+1&&seq[0]?.me===0&&seq[0]?.rival===0;
  for(let i=1;i<seq.length;i++)valid=valid&&((seq[i].me-seq[i-1].me===1&&seq[i].rival===seq[i-1].rival)||(seq[i].rival-seq[i-1].rival===1&&seq[i].me===seq[i-1].me));
  valid=valid&&seq.at(-1)?.me===set.me&&seq.at(-1)?.rival===set.rival;
  const deficits=valid?Math.max(...seq.map(p=>p.rival-p.me)):0;
  const leads=valid?Math.max(...seq.map(p=>p.me-p.rival)):0;
  if(won&&total)parts.result=15*set.me/total+(mine?10:0);else missing.push('resultado completo');
  if(valid&&won)parts.evolution=mine?limit(24+bonus[Math.min(5,deficits)],40):!decisive&&set.me===0&&set.rival===6?0:limit(16-bonus[Math.min(5,leads)],40);
  else missing.push('secuencia completa del marcador');
  let serves=null;
  if(typeof set.firstServer==='boolean'&&(!hasTiebreak||validTiebreak)){
   serves=decisive?servicePoints(total,set.firstServer)/4:Math.floor(regular/2)+(regular%2&&set.firstServer?1:0)+(points?servicePoints(points,set.firstServer)/4:0);
  }
  for(const [key,max] of Object.entries(weights)){
   if(['evolution','result'].includes(key))continue;
   if(!Number.isInteger(stats[key])||stats[key]<0){missing.push(key);continue;}
   const denominator=['aces','doubleFaults'].includes(key)?serves:games;
   if(denominator==null||denominator<=0){missing.push(key+' · turnos de servicio');continue;}
   const rate=stats[key]/denominator;
   parts[key]=key==='winners'?max*Math.min(1,rate/thresholds.winnersPerGame):key==='aces'?max*Math.min(1,rate/thresholds.acesPerService):key==='errors'?max*Math.max(0,1-rate/thresholds.errorsPerGame):max*Math.max(0,1-rate/thresholds.doubleFaultsPerService);
  }
  let run=0,maxRun=0,last=null,tail=0;
  for(let i=1;valid&&i<seq.length;i++){const side=seq[i].me>seq[i-1].me?'me':'rival';run=side===last?run+1:1;if(side==='me')maxRun=Math.max(maxRun,run);last=side;tail=run;}
  const unit=decisive?'puntos':'games';
  let gloss=valid&&mine&&deficits>=2?'Remontaste '+deficits+' '+unit+' de desventaja. Mayor racha propia · '+maxRun+'.':valid&&!mine&&leads>=2?'Perdiste una ventaja de '+leads+' '+unit+'.':'Resultado registrado · '+set.me+'–'+set.rival+'.';
  if(valid&&((mine&&deficits>=2)||(!mine&&leads>=2))){const peak=seq.find(p=>mine?p.rival-p.me===deficits:p.me-p.rival===leads);gloss=peak.me+'–'+peak.rival+' → '+set.me+'–'+set.rival+'. '+gloss;}
  if(valid&&last&&tail>=3)gloss+=' Cerraste '+(last==='me'?'ganando':'cediendo')+' '+tail+' seguidos.';
  if(stats.aces>0)gloss+=' Sumaste '+stats.aces+' ace(s).';
  if(stats.doubleFaults===0)gloss+=' Cero dobles faltas confirmadas.';
  const recommendation=valid&&mine&&deficits>=2?'Tras recuperar la ventaja, mantén un patrón cruzado con margen durante el siguiente game.':valid&&!mine&&leads>=2?'Al cerrar, elige antes de sacar la dirección del saque y de la primera pelota.':stats.errors>games&&stats.errors/games>(serves?stats.doubleFaults/serves:0)?'Construye cruzado con altura y ataca solo una pelota corta clara.':stats.doubleFaults>0?'Asegura el segundo saque con margen y conserva el ritmo del lanzamiento.':'Conserva tu rutina de saque y juega la primera pelota cruzada con margen.';
  const evaluated=Object.keys(parts).reduce((sum,key)=>sum+weights[key],0);
  return {version:1,note:Math.round(Object.values(parts).reduce((a,b)=>a+b,0)),maximum:evaluated,provisional:evaluated<100,parts,missing,gloss,recommendation,sequenceValid:valid,maximumDeficit:valid?deficits:null,maximumLead:valid?leads:null,longestWinningRun:valid?maxRun:null,serviceGamesEquivalent:serves};
 }
 function matchGrade(match){
  const sets=(match.sets??[]).filter(s=>s.me||s.rival||s.points?.me||s.points?.rival);
  if(!sets.length)return {label:'Sin nota',note:null,provisional:true};
  const grades=sets.map(s=>s.evolution??calculate(s));
  const maximum=grades.reduce((sum,a)=>sum+(a.maximum??0),0)/sets.length;
  if(!maximum)return {label:'Sin nota',note:null,provisional:true};
  const note=Math.round(grades.reduce((sum,a)=>sum+a.note,0)/sets.length);
  const provisional=grades.some(a=>a.provisional||a.maximum!==100);
  return {note,maximum,provisional,sets:sets.length,label:provisional?'Provisional · '+note+'/'+Math.round(maximum):note+'/100'};
 }
 return {calculate,matchGrade,weights,thresholds};
})();
if(typeof module!=='undefined')module.exports=SetEvolution;

