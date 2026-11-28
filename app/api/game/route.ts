import { env } from "cloudflare:workers";
const out=(x:any,status=200)=>Response.json(x,{status,headers:{"Cache-Control":"no-store"}});
const token=()=>crypto.randomUUID();
// Only raster data URLs: SVG could carry script. The size cap keeps each row well under D1's 2 MB limit.
const picture=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
const validPicture=(x:any)=>x===undefined||(typeof x==='string'&&x.length<=600000&&picture.test(x));
const filled=(text:any,image:any,max:number)=>typeof text==='string'&&text.length<=max&&(!!text.trim()||!!image)&&validPicture(image);
export async function GET(req:Request){try{
 const id=new URL(req.url).searchParams.get('image');if(!id||!env.DB)return out({error:'Picture not found.'},404);
 const row:any=await env.DB.prepare('SELECT data FROM images WHERE id=?').bind(id).first(),match=row&&picture.exec(row.data);if(!match)return out({error:'Picture not found.'},404);
 return new Response(Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0)),{headers:{'Content-Type':match[1],'Cache-Control':'private, max-age=86400','X-Content-Type-Options':'nosniff'}});
}catch(e){console.error(e);return out({error:'Something went wrong. Please try again.'},500)}}
// In a team game the team holds the score and is locked out together, so moving or joining cannot dodge the lock.
const lockKey=(s:any,p:any)=>s.teams.length?p.team:p.id;
const scorer=(s:any,p:any)=>s.teams.length?s.teams[p.team]:p;
const phaseAfterLockout=(s:any)=>s.players.every((p:any)=>s.locked.includes(lockKey(s,p)))?'reveal':'open';
const isTeam=(s:any,i:any)=>Number.isInteger(i)&&!!s.teams[i];
function teamNames(x:any){
 if(x===undefined||(Array.isArray(x)&&!x.length))return [];
 if(!Array.isArray(x)||x.length<2||x.length>6||!x.every((n:any)=>typeof n==='string'))return null;
 const names=x.map((n:string)=>n.trim());
 return names.every((n:string)=>n&&n.length<=24)&&new Set(names.map((n:string)=>n.toLowerCase())).size===names.length?names:null;
}
function visible(s:any,host:boolean){
 const q=s.active===null?null:s.board[Math.floor(s.active/5)].clues[s.active%5];
 const clueShown=!!q&&(s.phase==='open'||s.phase==='reading'||s.phase==='reveal'||host||!s.hide),answerShown=!!q&&(host||s.phase==='reveal');
 // Picture ids are unguessable and only sent once their side of the clue is visible.
 // Time left is sent instead of the deadline, so a device with a wrong clock still counts down correctly.
 const {deadline,...open}=s,timeLeft=s.phase==='buzzed'&&deadline?Math.max(0,deadline-Date.now()):undefined;
 return {...open,timeLeft,board:s.board.map((c:any)=>({...c,clues:c.clues.map((q:any)=>({value:q.value}))})),players:s.players.map(({secret,ticket,...p}:any)=>p),clue:clueShown?q.question:null,clueImage:clueShown?q.questionImage??null:null,answer:answerShown?q.answer:undefined,answerImage:answerShown?q.answerImage??null:undefined};}
export async function POST(req:Request){try{
 const b=await req.json() as any;const db=env.DB;if(!db)return out({error:'Database unavailable'},503);
 if(b.action==='create'){
  if(!Array.isArray(b.board)||b.board.length<1||b.board.length>6||b.board.some((c:any)=>typeof c.name!=='string'||!Array.isArray(c.clues)||c.clues.length!==5||c.clues.some((q:any)=>!filled(q.question,q.questionImage,2000)||!filled(q.answer,q.answerImage,1000)||!Number.isInteger(q.value)||q.value<1||q.value>10000)))return out({error:'Fill in every question and answer (text or a picture, five clues per category).'},400);
  const timer=b.timer??0,teams=teamNames(b.teams);
  if(timer!==0&&!(Number.isInteger(timer)&&timer>=5&&timer<=300))return out({error:'The answer timer must be 5 to 300 seconds.'},400);
  if(!teams)return out({error:'Use 2 to 6 teams, each with a different name.'},400);
  const code=token().replaceAll('-','').slice(0,6).toUpperCase(),host=token();const pictures:any[]=[],keep=(data?:string)=>{if(!data)return undefined;const id=token();pictures.push(db.prepare('INSERT INTO images(id,data) VALUES(?,?)').bind(id,data));return id;};
  const board=b.board.map((c:any)=>({name:c.name,clues:c.clues.map((q:any)=>({question:q.question,answer:q.answer,value:q.value,questionImage:keep(q.questionImage),answerImage:keep(q.answerImage)}))}));
  const s={title:String(b.title||'Game night').slice(0,80),board,players:[],used:[],active:null,phase:'lobby',winner:null,locked:[],hide:b.hide!==false,manual:b.manual===true,rebuzz:b.rebuzz===true,timer,teams:teams.map((name:string)=>({name,score:0}))};
  await db.batch([db.prepare('INSERT INTO rooms(code,host,state) VALUES(?,?,?)').bind(code,host,JSON.stringify(s)),...pictures]);return out({code,token:host,role:'host'});
 }
 const code=String(b.code||'').toUpperCase();
 for(let attempt=0;attempt<12;attempt++){
  const row:any=await db.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first();if(!row)return out({error:'Room not found. Check the code.'},404);
  const s=JSON.parse(row.state);s.teams??=[];
  const host=b.token===row.host,player=s.players.find((p:any)=>p.secret===b.token);
  if(b.action==='state'){if(!host&&!player&&b.role!=='screen')return out({error:'Rejoin this room.'},401);return out({...visible(s,host),revision:row.revision});}
  if(b.action==='claim'){
   // Moving the host swaps the token, so a host QR works once and the old device loses control.
   if(!host)return out({error:'That host code was already used. Make a new one from the current host.'},403);
   const next=token(),moved=await db.prepare('UPDATE rooms SET host=?,revision=revision+1 WHERE code=? AND revision=?').bind(next,code,row.revision).run();
   if(moved.meta.changes)return out({code,token:next,role:'host'});continue;
  }
  let joined:any=null,ticket:string|undefined;
  if(b.action==='rejoin'){
   // Swapping the secret makes the code single-use and shuts out the player's old phone.
   joined=s.players.find((p:any)=>p.ticket&&p.ticket===b.token);
   if(!joined)return out({error:'That rejoin code no longer works. Ask the host for a new one.'},403);
   joined.secret=token();delete joined.ticket;
  }else if(b.action==='join'){
   const name=String(b.name||'').trim().slice(0,24);if(!name)return out({error:'Enter your name.'},400);if(s.players.length>=30)return out({error:'This room is full.'},400);
   if(s.teams.length&&!isTeam(s,b.team))return out({error:'Pick your team.',teams:s.teams},400);
   joined={id:token(),secret:token(),name,score:0,...(s.teams.length?{team:b.team}:{})};s.players.push(joined);
  }else if(b.action==='buzz'){
   if(!player)return out({error:'Join the room first.'},401);
   if(s.phase!=='open'||s.locked.includes(lockKey(s,player))||b.active!==s.active)return out({error:'Buzzers are closed.'},409);
   s.winner=player.id;s.phase='buzzed';if(s.timer)s.deadline=Date.now()+s.timer*1000;
  }else{
   if(!host)return out({error:'Host access required.'},403);
   if(b.action==='start'&&s.phase==='lobby')s.phase='board';
   else if(b.action==='pick'&&s.phase==='board'&&Number.isInteger(b.index)&&b.index>=0&&b.index<s.board.length*5&&!s.used.includes(b.index)){s.active=b.index;s.phase=s.manual?'reading':'open';s.locked=[];s.winner=null;}
   else if(b.action==='open'&&s.phase==='reading')s.phase='open';
   else if(b.action==='judge'&&s.phase==='buzzed'){
    const w=s.players.find((p:any)=>p.id===s.winner),q=s.board[Math.floor(s.active/5)].clues[s.active%5];scorer(s,w).score+=b.correct?q.value:-q.value;
    if(b.correct){(s.solved??={})[s.active]=w.id;s.phase='reveal';}else{if(!s.rebuzz)s.locked.push(lockKey(s,w));s.winner=null;s.phase=phaseAfterLockout(s);}
   }else if(b.action==='reveal'&&['reading','open','buzzed'].includes(s.phase))s.phase='reveal';
   else if(b.action==='next'&&s.phase==='reveal'){s.used.push(s.active);s.active=null;s.winner=null;s.phase=s.used.length===s.board.length*5?'finished':'board';}
   else if(b.action==='adjust'&&Number.isInteger(b.amount)&&Math.abs(b.amount)<=10000&&(s.teams.length?isTeam(s,b.team):s.players.some((p:any)=>p.id===b.playerId)))(s.teams.length?s.teams[b.team]:s.players.find((p:any)=>p.id===b.playerId)).score+=b.amount;
   else if(b.action==='move'&&isTeam(s,b.team)&&!(s.phase==='buzzed'&&s.winner===b.playerId)&&s.players.some((p:any)=>p.id===b.playerId)){
    s.players.find((p:any)=>p.id===b.playerId).team=b.team;if(s.phase==='open')s.phase=phaseAfterLockout(s);
   }
   else if(b.action==='letback'&&s.players.some((p:any)=>p.id===b.playerId))s.players.find((p:any)=>p.id===b.playerId).ticket=ticket=token();
   else if(b.action==='kick'&&s.players.some((p:any)=>p.id===b.playerId)){
    s.players=s.players.filter((p:any)=>p.id!==b.playerId);s.locked=s.locked.filter((id:string)=>id!==b.playerId);
    if(s.winner===b.playerId)s.winner=null;
    // Only a live clue can change phase: a revealed answer or finished game stays put.
    if(s.phase==='open'||(s.phase==='buzzed'&&!s.winner))s.phase=phaseAfterLockout(s);
   }else return out({error:'That action is no longer available.'},409);
  }
  if(s.phase!=='buzzed')delete s.deadline;
  const r=await db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=? AND revision=?').bind(JSON.stringify(s),code,row.revision).run();
  if(r.meta.changes)return out(joined?{code,token:joined.secret,role:'player',id:joined.id}:{ok:true,ticket});
 }
 return out({error:'Room is busy. Try again.'},409);
}catch(e){console.error(e);return out({error:'Something went wrong. Please try again.'},500)}}
