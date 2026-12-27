'use strict';
// Una lectura por marcador. Pulsar de nuevo corrige la lectura, nunca suma impactos ficticios.
const SillaTactics=(()=>{
 const groups={
  rival:[
   ['rev','Alta a su revés',{short:'Corta',float:'Flota',hold:'Aguanta',hit:'Ataca'}],
   ['drive','Profunda a su derecha',{back:'Retrocede',hold:'Aguanta',hit:'Ataca'}],
   ['open','Lo abro y juego al centro',{late:'Queda en la esquina',back:'Recupera'}],
   ['drop','Corta si espera muy atrás',{late:'Llega tarde',ok:'Llega bien',hit:'Ataca'}]
  ],
  play:[
   ['serve','Su saque',{strong:'1.º potente',second:'2.º débil',irregular:'Irregular'}],
   ['returning','Su devolución',{deep:'Profunda',short:'Corta',direction:'Le cuesta un lado'}],
   ['pattern','Dónde juega',{baseline:'Fondo',net:'Sube',short:'Sube a la corta',mixed:'Alterna'}]
  ],
  self:[
   ['issue','Qué necesito corregir',{return:'Fallo restos',early:'Ataco largas',rush:'Me apuro',line:'Cambio pronto',reset:'Me frustro',ok:'Voy bien'}],
   ['fatigue','Físico',{1:'Fresco',2:'Exigido',3:'Agotado'}],
   ['confidence','Mental',{2:'Enfocado',1:'Disperso',3:'Bloqueado'}],
   ['stroke','Técnico',{2:'Control',1:'Irregular',3:'Sin control'}]
  ]
 };
 // Orden explícito para las sensaciones (las claves numéricas se enumeran en otro orden).
 const order={confidence:['2','1','3'],stroke:['2','1','3']};
 const rules=[
  ['1','10','Corta y cómoda','Ataca al espacio.'],
  ['3','8','Sin peso al centro','Abre el ángulo con control.'],
  ['5','6','Profunda y pesada','Cruza profundo con margen.'],
  ['7','4','Te abre la cancha','Juega alto y cruzado.'],
  ['9','2','Llegas justo','Alta al centro y recupera.']
 ];
 const fields=Object.values(groups).flat();
 const levelKeys=['fatigue','confidence','stroke'];
 const legacy={serve:'rivalServing',returning:'rivalReturning',pattern:'rivalPattern'};
 const position=m=>m.sets[m.set];
 const point=s=>!!(s.points||s.tieOnly||s.super);
 function key(m){
  const s=position(m);
  return [m.set,s.me,s.rival,s.points?.me,s.points?.rival].join('/');
 }
 function odd(s){
  const t=s.points||s;
  return (point(s)?Math.floor((t.me+t.rival+1)/2):t.me+t.rival)%2===1;
 }
 // Si se desconoce el servidor, no se inventa. En un desempate se alterna después del primer punto y cada dos.
 function role(m){
  const s=position(m);
  return typeof s.firstServer==='boolean'?(s.firstServer!==odd(s)?'serve':'return'):'';
 }
 function entries(m){return (m.observations||[]).filter(o=>o.court);}
 function reading(m){return entries(m).findLast(o=>o.frame===key(m));}
 function explain(row){
  return fields.flatMap(([k,label,values])=>values[row.court?.[k]]?[label+' · '+values[row.court[k]]]:[]);
 }
 function recent(m,k){
  for(const row of [...(m.observations||[])].reverse()){
   const v=row.court?.[k]??(legacy[k]&&row[legacy[k]]);
   if(v)return v;
  }
  return m.rival?.[k]||'';
 }
 const weak={rev:['short','float'],drive:['back'],open:['late'],drop:['late']};
 function signals(m){
  const rows=entries(m).filter(r=>groups.rival.some(([k])=>r.court[k])),rank=[];
  for(const [k,label,values] of groups.rival){
   const history=rows.flatMap((o,i)=>o.court[k]?[{value:o.court[k],i,set:o.set}]:[]);
   const last=history.at(-1);
   if(!last||!weak[k].includes(last.value))continue;
   // Una respuesta contraria corta la racha de indicios de ese golpe.
   const support=history.slice(history.findLastIndex(h=>!weak[k].includes(h.value))+1);
   const weight=support.reduce((sum,h)=>sum+Math.pow(.64,rows.length-1-h.i)*(h.set===m.set+1?1:.55),0);
   if(weight<.20)continue;
   rank.push({k,label,value:last.value,count:support.length,weight:weight*(k==='drop' ? .82 : 1),result:values[last.value]});
  }
  return rank.sort((a,b)=>b.weight-a.weight);
 }
 const tests={
  rev:'Prueba una bola alta al revés.',
  drive:'Prueba profundidad a su derecha.',
  open:'Ábrelo y dirige la siguiente al centro.',
  drop:'Si espera atrás, prueba una corta.'
 };
 function plan(m){
  const s=position(m),p=s.points||s,turn=role(m),rows=entries(m),goals=(m.goals||[]).join(' ');
  const levels=m.lastFeelings?.levels||[...(m.observations||[])].reverse().find(o=>o.levels)?.levels||{};
  const losing=m.scoreRun?.side==='rival'&&m.scoreRun.count>=2;
  const tight=point(s)||Math.max(p.me,p.rival)>=5||p.rival-p.me>=3;
  const start=m.set===0&&!point(s)&&s.me+s.rival<3;
  const latest=rows.findLast(o=>o.court.issue);
  const issue=latest?.set===m.set+1&&latest.unit===(point(s)?'puntos':'games')&&
    p.me+p.rival-latest.score[0]-latest.score[1]<=2?latest.court.issue:'';
  const detail=rows.findLast(o=>o.set===m.set+1&&o.quality);
  const struggling=detail&&['Fallando','Inconsistente'].includes(detail.quality);
  const trouble=struggling&&detail.who==='Yo'?detail.shot:'';
  const tired=levels.fatigue===3,stress=levels.confidence===3||issue==='reset';
  const safe=stress||tired||levels.stroke===3||levels.stroke===1||levels.confidence===1||losing||tight||['early','rush','line'].includes(issue);
  const pattern=recent(m,'pattern'),returning=recent(m,'returning'),service=recent(m,'serve');
  const net=pattern==='net'||pattern==='mixed',noShort=net||pattern==='short';
  const canDrop=!noShort&&!safe&&levels.fatigue!==2;
  const options=signals(m).filter(x=>x.k!=='drop'||canDrop);
  const signal=options[0];
  const available=['rev','drive','open','drop'].filter(k=>!rows.some(r=>r.court[k])&&(k!=='drop'||canDrop));
  const focus=signal?.k||available[0]||'';
  const hand=m.rival?.hand||m.hand,known=['Zurdo','Diestro'].includes(hand);
  let title='Cruza profundo y busca 6 bolas.',reason='Sin una debilidad clara',target='center';
  let serve='Saca al cuerpo con margen.',rest='Resta cruzado a zona amplia.';
  let close='Ataca solo la corta cómoda.';
  if(signal){
   reason=signal.label+' · '+signal.result.toLowerCase()+(signal.count>1?' · '+signal.count+' indicios':'');
   title={rev:signal.value==='float'?'Repite alto al revés y avanza si flota.':'Juega alto al revés y espera la corta.',
    drive:'Empuja profundo a su derecha.',open:'Ábrelo cruzado y juega al centro.',drop:'Si espera atrás, alterna larga y corta.'}[focus];
   target=focus;
  }else if(available.length&&!tight&&!losing){
   title=tests[focus];target=focus;
   reason=start?'Explora en los 3 primeros games':'Prueba pendiente · observa su respuesta';
   if(focus==='rev'&&m.rival?.backhand==='one')reason='Revés a una mano · prueba altura';
  }else if(tight){
   title='Cruza alto y profundo con margen.';reason=point(s)?'Desempate · reduce el riesgo':'Marcador exigente · prioriza el margen';
  }
  if(signal&&!safe)close='Ataca al espacio si queda corta.';
  if(!signal&&recent(m,'rev')==='hit'&&focus!=='rev'&&!tight)reason='Ataca el revés alto · cambia el objetivo';
  if(!signal&&struggling&&detail.who==='Rival'&&!safe&&detail.shot==='Revés'&&!recent(m,'rev')){
   title='Prueba profundidad a su revés.';target='rev';reason='Revés irregular en el último registro';
  }
  if(focus==='rev'&&signal&&known&&!safe)serve=hand==='Zurdo'?'Saca abierto en iguales y a la T en ventaja.':'Saca a la T en iguales y abierto en ventaja.';
  if(returning==='deep')serve='Saca al cuerpo y espera profundo.';
  if(returning==='short')serve='Repite el saque que deja corta.';
  if(returning==='direction')serve='Repite la dirección que le cuesta.';
  if(service==='strong'||issue==='return')rest='Bloquea profundo al centro.';
  if(service==='second'&&!safe&&issue!=='return')rest='Entra al segundo y resta cruzado.';
  if(service==='irregular'&&issue!=='return')rest='Asegura el resto, incluso al segundo.';
  if(noShort){
   close=/globo/i.test(goals)?'Si cierra la red, globo alto.':'Si sube, juega bajo a sus pies.';
   if(!signal){title='Mantenlo al fondo con profundidad.';target='center';reason=pattern==='short'?'Sube tras la corta':'Rival con tendencia a subir';}
  }else if(!safe){
   if(/paralelo/i.test(goals))close='Paralelo solo con una corta cómoda.';
   else if(/subir/i.test(goals))close='Sube solo tras una corta cómoda.';
   else if(/slice/i.test(goals)&&!signal&&focus!=='rev')close='Prueba el slice profundo si hay tiempo.';
   else if(/passing|globo/i.test(goals))close=/globo/i.test(goals)?'Si cierra la red, globo alto.':'Si sube, passing bajo al espacio.';
  }
  if(issue==='return'||/devolver/i.test(goals)&&service!=='second')rest='Resta profundo al centro con margen.';
  if(/primer saque/i.test(goals)&&!signal)serve='Asegura el primero a zona amplia.';
  if(safe){
   if(!['strong','irregular'].includes(service))rest='Resta alto al centro con margen.';
   serve='Saca con margen a zona amplia.';
   if(!noShort)close='Si llegas justo, alta al centro.';
  }
  if(losing&&!signal){title='Recupera margen con 6 bolas cruzadas.';reason='Cediste '+m.scoreRun.count+' '+m.scoreRun.unit+'s seguidos';target='center';}
  if(/jugar con margen/i.test(goals)&&!noShort&&!signal&&!safe)close='Cruza 6 bolas, salvo corta cómoda.';
  if(trouble==='Saque')serve='Prioriza el primero al cuerpo.';
  if(trouble==='Revés')close='De revés, cruza con altura.';
  if(trouble==='Paralelo')close='Cruza primero y evita las líneas.';
  if(trouble==='Red'&&!noShort)close='Sube solo con una corta clara.';
  if(trouble==='Golpes ganadores'&&!noShort)close='Juega 6 bolas antes de acelerar.';
  if(issue==='early')close='Profunda con margen. Ataca solo la corta.';
  if(issue==='line')close='Cruza primero. Cambia con tiempo.';
  if(issue==='rush')close='Busca 6 bolas antes de arriesgar.';
  if(tired||levels.stroke===3){
   title=tired?'Juega profundo y recupera posición.':'Cruza con altura y lejos de las líneas.';
   reason=tired?'Fatiga alta · simplifica':'Falta de control · baja la velocidad';
   if(signal)close={rev:'Con tiempo, alta al revés.',drive:'Con tiempo, profunda a su derecha.',open:'Con tiempo, abre y juega al centro.'}[signal.k];
   else close=noShort?'Si sube, globo con altura.':'Ataca solo una corta clara.';
   target=signal?.k||'center';
  }
  if(stress){serve=rest='Respira, di el marcador y elige un objetivo.';}
  else if(levels.confidence===1&&!issue)close='Elige un solo objetivo por punto.';
  if(!safe&&!noShort&&!signal&&!start&&available.length&&close==='Ataca solo la corta cómoda.')close='Busca 6 cruzadas, salvo corta clara.';
  let first='Saque al cuerpo o resto al centro.';
  if(turn==='serve')first=serve;
  else if(turn==='return'||stress||issue==='return'||service||/devolver/i.test(goals))first=rest;
  else if(returning||trouble==='Saque')first=serve;
  const pace=safe?'Más margen':signal?.count>1?'Patrón repetido':signal?'Primer indicio':start?'Exploración':'Construcción';
  return {title,first,close,reason,pace,turn,target,focus,known,hand,signal,serve,rest,start,point:point(s)};
 }
 return {groups,fields,order,rules,levelKeys,key,role,odd,entries,reading,explain,signals,plan,point};
})();
if(typeof module!=='undefined')module.exports=SillaTactics;
