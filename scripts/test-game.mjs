import assert from 'node:assert/strict';
const base=process.env.TEST_URL||'http://127.0.0.1:4173';
async function call(data){const r=await fetch(base+'/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return {status:r.status,...await r.json()};}
const board=[{name:'Test',clues:Array.from({length:5},(_,i)=>({question:'Secret clue '+i,answer:'Private answer '+i,value:200*(i+1)}))}];
const h=await call({action:'create',board,title:'Integration test',manual:true});assert.equal(h.status,200);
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
assert.equal((await call({role:'screen',code:h.code,action:'state'})).solved[0],next.id);
const adjust={action:'adjust',playerId:next.id,amount:100};assert.equal((await call({...next,...adjust,token:next.token})).status,403);
assert.equal((await call({...h,...adjust})).status,200);assert.equal((await call({...h,...adjust,amount:'100'})).status,409);assert.equal((await call({...h,...adjust,playerId:'nobody'})).status,409);
assert.equal((await call({...h,action:'state'})).players.find(p=>p.id===next.id).score,300);
await call({...h,...adjust,amount:-100});
for(let i=1;i<5;i++){await call({...h,action:'pick',index:i});await call({...h,action:'reveal'});await call({...h,action:'next'});}
assert.equal((await call({...h,action:'state'})).phase,'finished');
const off=await call({action:'create',board,hide:false});const p=await call({action:'join',code:off.code,name:'Tester'});await call({...off,action:'start'});await call({...off,action:'pick',index:0});assert.equal((await call({...off,action:'state'})).phase,'open');await call({...p,action:'buzz',active:0});assert.equal((await call({...p,action:'state'})).clue,'Secret clue 0');
const re=await call({action:'create',board,rebuzz:true});const solo=await call({action:'join',code:re.code,name:'Solo'});await call({...re,action:'start'});await call({...re,action:'pick',index:0});
for(let i=0;i<2;i++){assert.equal((await call({...solo,action:'buzz',active:0})).status,200);await call({...re,action:'judge',correct:false});}
s=await call({...solo,action:'state'});assert.equal(s.phase,'open');assert.equal(s.answer,undefined);assert.equal(s.players[0].score,-400);
const dot='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWMjWgAAAABJRU5ErkJggg==';
const picBoard=[{name:'Pics',clues:board[0].clues.map((q,i)=>i?q:{...q,question:'',questionImage:dot,answerImage:dot})}];
const pic=await call({action:'create',board:picBoard});assert.equal(pic.status,200);const viewer=await call({action:'join',code:pic.code,name:'Viewer'});await call({...pic,action:'start'});await call({...pic,action:'pick',index:0});
s=await call({...viewer,action:'state'});assert(s.clueImage);assert.equal(s.answerImage,undefined);assert(!JSON.stringify(s).includes('base64'));
const hostView=await call({...pic,action:'state'});assert(hostView.answerImage);
const file=await fetch(base+'/api/game?image='+s.clueImage);assert.equal(file.status,200);assert.equal(file.headers.get('content-type'),'image/png');assert((await file.arrayBuffer()).byteLength>0);
assert.equal((await fetch(base+'/api/game?image=missing')).status,404);
await call({...viewer,action:'buzz',active:0});s=await call({...viewer,action:'state'});assert.equal(s.clueImage,null);assert(!JSON.stringify(s).includes(hostView.clueImage));
await call({...pic,action:'judge',correct:true});assert.equal((await call({...viewer,action:'state'})).answerImage,hostView.answerImage);
for(const bad of ['data:image/svg+xml;base64,PHN2Zz4=','https://example.com/a.png','data:image/png;base64,'+'A'.repeat(600001)])assert.equal((await call({action:'create',board:[{name:'Bad',clues:picBoard[0].clues.map(q=>({...q,questionImage:bad}))}]})).status,400);
const mine=await call({action:'create',board});const guest=await call({action:'join',code:mine.code,name:'Guest'});
assert.equal((await call({...guest,action:'claim'})).status,403);
const moved=await call({action:'claim',code:mine.code,token:mine.token});assert.equal(moved.status,200);assert.notEqual(moved.token,mine.token);
assert.equal((await call({...mine,action:'claim'})).status,403);assert.equal((await call({...mine,action:'state'})).status,401);assert.equal((await call({...mine,action:'start'})).status,403);
assert.equal((await call({...moved,action:'start'})).status,200);
assert.equal((await call({action:'create',board:[]})).status,400);
const room=await call({action:'create',board});
const [ann,ben,cat]=[await call({action:'join',code:room.code,name:'Ann'}),await call({action:'join',code:room.code,name:'Ben'}),await call({action:'join',code:room.code,name:'Cat'})];
const view=()=>call({...room,action:'state'});
await call({...room,action:'start'});await call({...room,action:'adjust',playerId:ann.id,amount:500});
// Letting a player back in: host only, single use, same player and score, old phone shut out.
assert.equal((await call({...ben,action:'letback',playerId:ann.id})).status,403);
const pass=await call({...room,action:'letback',playerId:ann.id});assert.equal(pass.status,200);assert(pass.ticket);
assert(!JSON.stringify(await view()).includes(pass.ticket));assert(!JSON.stringify(await call({...ben,action:'state'})).includes(pass.ticket));
assert.equal((await call({...ann,action:'state'})).status,200);
const back=await call({action:'rejoin',code:room.code,token:pass.ticket});assert.equal(back.status,200);assert.equal(back.id,ann.id);assert.equal(back.role,'player');assert.notEqual(back.token,ann.token);
assert.equal((await call({action:'rejoin',code:room.code,token:pass.ticket})).status,403);
assert.equal((await call({action:'rejoin',code:room.code})).status,403);
assert.equal((await call({...ann,action:'state'})).status,401);
s=await call({...back,action:'state'});assert.equal(s.players.length,3);assert.equal(s.players.find(p=>p.id===ann.id).score,500);
// Removing the player who just buzzed reopens the buzzers without scoring.
await call({...room,action:'pick',index:0});await call({...cat,action:'buzz',active:0});
assert.equal((await call({...ben,action:'kick',playerId:cat.id})).status,403);
assert.equal((await call({...room,action:'kick',playerId:cat.id})).status,200);
s=await view();assert.equal(s.phase,'open');assert.equal(s.winner,null);assert.equal(s.players.length,2);
assert.equal((await call({...cat,action:'state'})).status,401);assert.equal((await call({...cat,action:'buzz',active:0})).status,401);
// Removing the only player yet to answer reveals the clue.
await call({...back,action:'buzz',active:0});await call({...room,action:'judge',correct:false});
await call({...room,action:'kick',playerId:ben.id});assert.equal((await view()).phase,'reveal');
assert.equal((await call({...room,action:'kick',playerId:'nobody'})).status,409);
await call({...room,action:'next'});await call({...room,action:'pick',index:1});await call({...back,action:'buzz',active:1});await call({...room,action:'judge',correct:true});
await call({...room,action:'kick',playerId:ann.id});s=await view();assert.equal(s.phase,'reveal');assert.equal(s.winner,null);assert.equal(s.players.length,0);
console.log('PASS: removing players, letting players back in, joins, host authorization, simultaneous buzz lock, hidden payloads, host answers, wrong-answer lockout/reopen, scoring, clue completion, finished game, optional visibility, auto-open and manual buzzers, rebuzz, winner names, host point adjustments, clue pictures, single-use host handoff, validation.');
// Answer timer: off by default, starts on each buzz, never judges on its own.
const bad=async extra=>assert.equal((await call({action:'create',board,...extra})).status,400);
for(const timer of [4,301,'10',7.5])await bad({timer});
for(const teams of [['Solo'],['A','a'],['A',' '],['A','B','C','D','E','F','G'],['A','x'.repeat(25)],'AB'])await bad({teams});
const tm=await call({action:'create',board,timer:5});const tp=await call({action:'join',code:tm.code,name:'Timed'}),tq=await call({action:'join',code:tm.code,name:'Other'});
await call({...tm,action:'start'});await call({...tm,action:'pick',index:0});
assert.equal((await call({...tp,action:'state'})).timeLeft,undefined);
await call({...tp,action:'buzz',active:0});s=await call({...tp,action:'state'});assert(s.timeLeft>3000&&s.timeLeft<=5000);assert.equal(s.deadline,undefined);
await new Promise(done=>setTimeout(done,5300));
s=await call({...tm,action:'state'});assert.equal(s.timeLeft,0);assert.equal(s.phase,'buzzed');assert.equal(s.players[0].score,0);
await call({...tm,action:'judge',correct:false});assert.equal((await call({...tm,action:'state'})).timeLeft,undefined);
await call({...tq,action:'buzz',active:0});assert((await call({...tm,action:'state'})).timeLeft>3000);
await call({...tm,action:'reveal'});assert.equal((await call({...tm,action:'state'})).timeLeft,undefined);
// Teams: everyone buzzes for themselves, the team holds the score and is locked out together.
const tg=await call({action:'create',board,teams:[' Reds ','Blues']});assert.equal(tg.status,200);
assert.deepEqual((await call({role:'screen',code:tg.code,action:'state'})).teams,[{name:'Reds',score:0},{name:'Blues',score:0}]);
for(const team of [undefined,2,-1,'0'])assert.equal((await call({action:'join',code:tg.code,name:'Nope',team})).status,400);
const join=(name,team)=>call({action:'join',code:tg.code,name,team});
const r1=await join('R1',0),r2=await join('R2',0),b1=await join('B1',1);
const look=()=>call({...tg,action:'state'});
await call({...tg,action:'start'});await call({...tg,action:'pick',index:0});
await call({...r1,action:'buzz',active:0});await call({...tg,action:'judge',correct:false});
s=await look();assert.equal(s.teams[0].score,-200);assert(s.players.every(p=>p.score===0));assert.equal(s.phase,'open');assert.deepEqual(s.locked,[0]);
assert.equal((await call({...r2,action:'buzz',active:0})).status,409);
// Joining or moving into a locked team does not get around the lock.
const r3=await join('R3',0);assert.equal((await call({...r3,action:'buzz',active:0})).status,409);
await call({...b1,action:'buzz',active:0});
assert.equal((await call({...tg,action:'move',playerId:b1.id,team:0})).status,409);
await call({...tg,action:'judge',correct:true});s=await look();assert.equal(s.teams[1].score,200);assert.equal(s.solved[0],b1.id);
assert.equal((await call({...r1,action:'move',playerId:r2.id,team:1})).status,403);
assert.equal((await call({...tg,action:'move',playerId:r2.id,team:5})).status,409);
await call({...tg,action:'move',playerId:r2.id,team:1});s=await look();assert.equal(s.players.find(p=>p.id===r2.id).team,1);assert.deepEqual(s.teams.map(t=>t.score),[-200,200]);
assert.equal((await call({...tg,action:'adjust',team:0,amount:500})).status,200);assert.equal((await call({...tg,action:'adjust',team:9,amount:500})).status,409);assert.equal((await call({...tg,action:'adjust',playerId:r1.id,amount:500})).status,409);
await call({...tg,action:'kick',playerId:b1.id});assert.deepEqual((await look()).teams.map(t=>t.score),[300,200]);
// When the only unlocked player moves to a locked team or leaves, the clue is revealed.
await call({...tg,action:'next'});await call({...tg,action:'pick',index:1});await call({...r1,action:'buzz',active:1});await call({...tg,action:'judge',correct:false});
assert.equal((await look()).phase,'open');await call({...tg,action:'move',playerId:r2.id,team:0});assert.equal((await look()).phase,'reveal');
const free=await call({action:'create',board,teams:['A','B'],rebuzz:true});const f1=await call({action:'join',code:free.code,name:'F',team:0});await call({...free,action:'start'});await call({...free,action:'pick',index:0});
for(let i=0;i<2;i++){assert.equal((await call({...f1,action:'buzz',active:0})).status,200);await call({...free,action:'judge',correct:false});}
console.log('PASS: answer timer and teams.');
