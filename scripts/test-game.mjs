import assert from 'node:assert/strict';
const base=process.env.TEST_URL||'http://127.0.0.1:4173';
async function call(data){const r=await fetch(base+'/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return {status:r.status,...await r.json()};}
const board=[{name:'Test',clues:Array.from({length:5},(_,i)=>({question:'Secret clue '+i,answer:'Private answer '+i,value:200*(i+1)}))}];
const h=await call({action:'create',board,title:'Integration test'});assert.equal(h.status,200);
const ps=await Promise.all(['Alice','Bob','Charlie'].map(name=>call({action:'join',code:h.code,name})));assert(ps.every(p=>p.status===200));
assert.equal((await call({...ps[0],action:'start'})).status,403);
await call({...h,action:'start'});await call({...h,action:'pick',index:0});
assert.equal((await call({...ps[0],action:'buzz',active:0})).status,409);
await call({...h,action:'open'});
let s=await call({...ps[0],action:'state'});assert.equal(s.clue,'Secret clue 0');assert.equal(s.answer,undefined);assert(!JSON.stringify(s).includes('Private answer'));assert(!JSON.stringify(s).includes(ps[1].token));
const buzz=await Promise.all(ps.map(p=>call({...p,action:'buzz',active:0})));assert.equal(buzz.filter(b=>b.status===200).length,1);
s=await call({...ps[0],action:'state'});assert.equal(s.phase,'buzzed');assert.equal(s.clue,null);assert(!JSON.stringify(s).includes('Secret clue'));
assert.equal((await call({role:'screen',code:h.code,action:'state'})).clue,null);
assert.equal((await call({...h,action:'state'})).answer,'Private answer 0');
const winner=ps.find(p=>p.id===s.winner);await call({...h,action:'judge',correct:false});
assert.equal((await call({...winner,action:'buzz',active:0})).status,409);
s=await call({...ps[0],action:'state'});assert.equal(s.phase,'open');assert.equal(s.players.find(p=>p.id===winner.id).score,-200);
const next=ps.find(p=>p.id!==winner.id);await call({...next,action:'buzz',active:0});await call({...h,action:'judge',correct:true});
s=await call({...next,action:'state'});assert.equal(s.phase,'reveal');assert.equal(s.answer,'Private answer 0');assert.equal(s.players.find(p=>p.id===next.id).score,200);
await call({...h,action:'next'});assert.equal((await call({...h,action:'pick',index:0})).status,409);
for(let i=1;i<5;i++){await call({...h,action:'pick',index:i});await call({...h,action:'reveal'});await call({...h,action:'next'});}
assert.equal((await call({...h,action:'state'})).phase,'finished');
const off=await call({action:'create',board,hide:false});const p=await call({action:'join',code:off.code,name:'Tester'});await call({...off,action:'start'});await call({...off,action:'pick',index:0});await call({...off,action:'open'});await call({...p,action:'buzz',active:0});assert.equal((await call({...p,action:'state'})).clue,'Secret clue 0');
assert.equal((await call({action:'create',board:[]})).status,400);
console.log('PASS: joins, host authorization, simultaneous buzz lock, hidden payloads, host answers, wrong-answer lockout/reopen, scoring, clue completion, finished game, optional visibility, validation.');
