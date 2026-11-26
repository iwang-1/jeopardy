import { env } from "cloudflare:workers";
const out=(x:any,status=200)=>Response.json(x,{status,headers:{"Cache-Control":"no-store"}});
const token=()=>crypto.randomUUID();
function visible(s:any,host:boolean){return {...s,board:s.board.map((c:any)=>({...c,clues:c.clues.map((q:any)=>({value:q.value}))})),players:s.players.map(({secret,...p}:any)=>p),clue:s.active===null?null:((s.phase==='open'||s.phase==='reading'||s.phase==='reveal'||host||!s.hide)?s.board[Math.floor(s.active/5)].clues[s.active%5].question:null),answer:host||s.phase==='reveal'?(s.active===null?null:s.board[Math.floor(s.active/5)].clues[s.active%5].answer):undefined};}
export async function POST(req:Request){try{
 const b=await req.json() as any;const db=env.DB;if(!db)return out({error:'Database unavailable'},503);
 if(b.action==='create'){
  if(!Array.isArray(b.board)||b.board.length<1||b.board.length>6||b.board.some((c:any)=>typeof c.name!=='string'||!Array.isArray(c.clues)||c.clues.length!==5||c.clues.some((q:any)=>typeof q.question!=='string'||!q.question.trim()||q.question.length>2000||typeof q.answer!=='string'||!q.answer.trim()||q.answer.length>1000||!Number.isInteger(q.value)||q.value<1||q.value>10000)))return out({error:'Fill in every question and answer (five clues per category).'},400);
  const code=token().replaceAll('-','').slice(0,6).toUpperCase(),host=token();const s={title:String(b.title||'Game night').slice(0,80),board:b.board,players:[],used:[],active:null,phase:'lobby',winner:null,locked:[],hide:b.hide!==false};
  await db.prepare('INSERT INTO rooms(code,host,state) VALUES(?,?,?)').bind(code,host,JSON.stringify(s)).run();return out({code,token:host,role:'host'});
 }
 const code=String(b.code||'').toUpperCase();
 for(let attempt=0;attempt<12;attempt++){
  const row:any=await db.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first();if(!row)return out({error:'Room not found. Check the code.'},404);
  const s=JSON.parse(row.state),host=b.token===row.host,player=s.players.find((p:any)=>p.secret===b.token);
  if(b.action==='state'){if(!host&&!player&&b.role!=='screen')return out({error:'Rejoin this room.'},401);return out({...visible(s,host),revision:row.revision});}
  let joined:any=null;
  if(b.action==='join'){
   const name=String(b.name||'').trim().slice(0,24);if(!name)return out({error:'Enter your name.'},400);if(s.players.length>=30)return out({error:'This room is full.'},400);
   joined={id:token(),secret:token(),name,score:0};s.players.push(joined);
  }else if(b.action==='buzz'){
   if(!player)return out({error:'Join the room first.'},401);
   if(s.phase!=='open'||s.locked.includes(player.id)||b.active!==s.active)return out({error:'Buzzers are closed.'},409);
   s.winner=player.id;s.phase='buzzed';
  }else{
   if(!host)return out({error:'Host access required.'},403);
   if(b.action==='start'&&s.phase==='lobby')s.phase='board';
   else if(b.action==='pick'&&s.phase==='board'&&Number.isInteger(b.index)&&b.index>=0&&b.index<s.board.length*5&&!s.used.includes(b.index)){s.active=b.index;s.phase='reading';s.locked=[];s.winner=null;}
   else if(b.action==='open'&&s.phase==='reading')s.phase='open';
   else if(b.action==='judge'&&s.phase==='buzzed'){
    const w=s.players.find((p:any)=>p.id===s.winner),q=s.board[Math.floor(s.active/5)].clues[s.active%5];w.score+=b.correct?q.value:-q.value;
    if(b.correct){s.phase='reveal';}else{s.locked.push(s.winner);s.winner=null;s.phase=s.locked.length>=s.players.length?'reveal':'open';}
   }else if(b.action==='reveal'&&['reading','open','buzzed'].includes(s.phase))s.phase='reveal';
   else if(b.action==='next'&&s.phase==='reveal'){s.used.push(s.active);s.active=null;s.winner=null;s.phase=s.used.length===s.board.length*5?'finished':'board';}
   else return out({error:'That action is no longer available.'},409);
  }
  const r=await db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=? AND revision=?').bind(JSON.stringify(s),code,row.revision).run();
  if(r.meta.changes)return out(joined?{code,token:joined.secret,role:'player',id:joined.id}:{ok:true});
 }
 return out({error:'Room is busy. Try again.'},409);
}catch(e){console.error(e);return out({error:'Something went wrong. Please try again.'},500)}}
