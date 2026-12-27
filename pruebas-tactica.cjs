'use strict';
// node pruebas-tactica.cjs
const assert=require('node:assert/strict'),t=require('./tactica.js');
const game=(over={})=>({sets:[{me:1,rival:0}],set:0,observations:[],...over});
const sample=(court,i=0)=>({court,score:[i,0],unit:'games',set:1,frame:'0/'+i+'/0//'});
const plan=(...readings)=>t.plan(game({observations:readings.map(sample)}));
assert.equal(plan().turn,'');
assert.equal(plan().signal,undefined);
assert.equal(plan().target,'rev');
for(const [k,v] of [['rev','short'],['rev','float'],['drive','back'],['open','late'],['drop','late']]){
 const r=plan({[k]:v});
 assert.equal(r.target,k);assert.equal(r.signal.count,1);assert.equal(r.pace,'Primer indicio');
}
assert.equal(plan({rev:'short'},{rev:'float',drive:'back'}).signal.count,2);
assert.equal(plan({rev:'short'},{rev:'short'},{rev:'hit',drive:'back'}).target,'drive');
assert.equal(plan({rev:'short'},{rev:'hit'},{rev:'float'}).signal.count,1);
assert.equal(plan({rev:'hit'},{drive:'hold'},{open:'back'},{drop:'ok'}).target,'center');
assert.equal(plan({rev:'hit',pattern:'net',drop:'late'}).signal,undefined);
assert.match(plan({pattern:'net'}).close,/pies/);
assert.match(plan({serve:'strong'}).first,/Bloquea/);
assert.match(plan({serve:'second'}).first,/segundo/);
assert.match(plan({returning:'deep'}).first,/cuerpo/);
assert.match(plan({issue:'rush'}).close,/6 bolas/);
assert.match(plan({issue:'reset'}).first,/Respira/);
assert.match(plan({issue:'line'}).close,/Cruza/);
assert.match(plan({issue:'early'}).close,/corta/);
assert.match(plan({issue:'return'}).first,/centro/);
for(const [a,b] of t.rules)assert.equal(Number(a)+Number(b),11);
const tired=game({lastFeelings:{levels:{fatigue:3}},observations:[sample({drop:'late'})]});
assert.equal(t.plan(tired).signal,undefined);assert.match(t.plan(tired).reason,/Fatiga/);
assert.match(t.plan(game({scoreRun:{side:'rival',count:2,unit:'game'}})).title,/6 bolas/);
assert.equal(t.plan(game({sets:[{me:5,rival:5}]})).pace,'Más margen');
assert.equal(t.plan(game({observations:[{rivalPattern:'net'}]})).target,'center');
const m=game({observations:[sample({rev:'short'},1)]});
assert.equal(t.reading(m).court.rev,'short');
m.sets[0].rival=1;assert.equal(t.reading(m),undefined);
for(const hand of ['Zurdo','Diestro']){
 m.rival={hand};m.sets[0].firstServer=true;
 assert.equal(t.role(m),'serve');
 assert.match(t.plan(m).first,hand==='Zurdo'?/abierto en iguales/:/a la T en iguales/);
 m.sets[0].me++;assert.equal(t.role(m),'return');m.sets[0].me--;
}
for(const [i,role] of ['serve','return','return','serve','serve','return','return','serve'].entries()){
 for(const set of [{me:6,rival:6,points:{me:i,rival:0}},{me:i,rival:0,super:true},{me:i,rival:0,tieOnly:true}]){
  const tb=game({sets:[{...set,firstServer:true}]});
  assert.equal(t.role(tb),role);assert.equal(t.plan(tb).pace,'Más margen');
 }
}
console.log('OK · Cuatro pruebas del rival, cambios de patrón, presión, riesgos, saque y desempates');
