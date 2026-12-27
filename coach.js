'use strict';
const feelings = [
 ['Físico','fatigue','Fatiga física','Fresco / Ligero','Exigido / Sostenible','Agotado / Sin piernas'],
 ['Físico','activation','Activación','Apático / Lento','Alerta / Intenso','Hiperactivo / Acelerado'],
 ['Físico','tension','Tensión muscular','Muy suelto / Sin firmeza','Firme y elástico','Rígido / Brazo encogido'],
 ['Mental','confidence','Confianza','Baja / Dudoso','Sólida / Realista','Excesiva / Confiado de más'],
 ['Mental','pressure','Presión o nervios','Relajado en exceso','Adrenalina funcional','Bloqueado / Ansioso'],
 ['Mental','focus','Enfoque','Distraído','En el presente / Táctico','Sobreanalizando'],
 ['Mental','frustration','Frustración','Indiferente','Inconformidad útil','Enojado / Impulsivo'],
 ['Técnico','stroke','Sensación del golpe','Inseguro / Empujando','Fluido / Con convicción','Arriesgado sin margen'],
 ['Técnico','power','Potencia','Débil / Pasivo','Controlada (70–80 %)','Desmedida (100 %)']
];
function formatSets(match) {
 return SillaScore.played(match).map(set=>set.me+(set.super||set.tieOnly?'-':'/')+set.rival).join(' - ')||'Sin marcador';
}
function winnerName(match) {
 if(match.result==='Ganado') return 'Yo';
 if(match.result==='Perdido') return match.rivalName||'No registrado';
 return match.result==='Inconcluso'?'Sin ganador':'No registrado';
}
function parseSets(value,format,unfinished) {
 const tokens=value.trim()?value.trim().split(/\s*-\s*/):[];
 if(tokens.length>3 || (!tokens.length&&!unfinished)) throw Error('Ingresa de uno a tres sets con formato Yo/Rival.');
 const wins={me:0,rival:0};
 return tokens.map((token,index)=>{
  const parts=token.match(/^(\d+)\s*\/\s*(\d+)(?:\s*\((\d+)\s*\/\s*(\d+)\))?$/);
  if(!parts || wins.me===2 || wins.rival===2) throw Error('Revisa el orden y el formato del marcador.');
  const set={me:Number(parts[1]),rival:Number(parts[2])};
  if(!Number.isSafeInteger(set.me)||!Number.isSafeInteger(set.rival)) throw Error('Puntaje fuera de rango.');
  if(index===2 && (wins.me!==1||wins.rival!==1)) throw Error('El tercer set exige un empate 1–1.');
  if(index===2 && format==='super') set.super=true;
  if(index===2 && format==='tie') set.tieOnly=true;
  if(!set.super && !set.tieOnly && (Math.max(set.me,set.rival)>7 || (Math.max(set.me,set.rival)===7&&Math.min(set.me,set.rival)<5))) throw Error('Marcador de games inválido.');
  if(parts[3]!==undefined) {
   if(set.super || Math.min(set.me,set.rival)!==6 || ![6,7].includes(Math.max(set.me,set.rival))) throw Error('Detalle de tie-break incompatible.');
   set.points={me:Number(parts[3]),rival:Number(parts[4])};
   if(!Object.values(set.points).every(Number.isSafeInteger)) throw Error('Detalle de tie-break fuera de rango.');
   const pointWinner=SillaScore.winner(set);
   if(set.me===set.rival ? !!pointWinner : pointWinner!==(set.me>set.rival?'me':'rival')) throw Error('Los puntos del tie-break no coinciden con los games.');
  }
  const won=SillaScore.winner(set);
  if(won) wins[won]++;
  else if(index!==tokens.length-1 || !unfinished) throw Error('Solo el último set de un partido inconcluso puede estar abierto.');
  if(index===tokens.length-1 && ((wins.me===2||wins.rival===2)===unfinished)) throw Error('El estado debe coincidir con los sets ganados.');
  return set;
 });
}
