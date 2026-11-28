'use client';
import {useEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import Editor from './editor';
import {loadDraft,money,saveDraft,type Draft} from '../lib/board';
import {playBuzz,unlockAudio} from '../lib/sound';

function JoinQR({code}:{code:string}) {
 const [image,setImage]=useState('');const [url,setUrl]=useState('');const [local,setLocal]=useState(false);
 useEffect(()=>{let cancelled=false;const link=location.origin+'/?join='+encodeURIComponent(code);setUrl(link);setLocal(['localhost','127.0.0.1','::1'].includes(location.hostname));import('qrcode').then(q=>q.toDataURL(link,{width:240,margin:2,errorCorrectionLevel:'M',color:{dark:'#10121a',light:'#ffffff'}})).then(data=>{if(!cancelled)setImage(data);}).catch(()=>{});return()=>{cancelled=true;};},[code]);
 return <div className="joinqr">{image&&<img src={image} width="240" height="240" alt="Scan to join this game"/>}<div><h3>Scan to join</h3><p>Use your phone camera, then enter your name.</p>{local?<p className="muted">For phone play, open the Wi-Fi address printed by <code>npm run lan</code> on this laptop first. This localhost QR only works on this computer.</p>:<a href={url} target="_blank" rel="noreferrer">{url}</a>}</div></div>;
}
const sample=[{name:'Around the world',pairs:[['What is the capital of Japan?','Tokyo'],['Which country is home to Machu Picchu?','Peru'],['What is the largest ocean?','Pacific Ocean'],['Which city spans Europe and Asia?','Istanbul'],['What is the capital of Australia?','Canberra']]},{name:'Science lab',pairs:[['What planet is known as the Red Planet?','Mars'],['What gas do plants absorb during photosynthesis?','Carbon dioxide'],['What is the chemical symbol for gold?','Au'],['How many bones are in a typical adult human skeleton?','206'],['What unit measures electrical resistance?','Ohm']]},{name:'Pop culture',pairs:[['What is the name of the cowboy in Toy Story?','Woody'],['Which band released Abbey Road?','The Beatles'],['What fictional metal is associated with Wakanda?','Vibranium'],['Who directed Spirited Away?','Hayao Miyazaki'],['What is the surname of the family in Succession?','Roy']]},{name:'Game on',pairs:[['How many squares are on a chessboard?','64'],['What Nintendo character is a pink puffball?','Kirby'],['Which sport uses a shuttlecock?','Badminton'],['What is the maximum score with three darts?','180'],['Which chess piece can jump over other pieces?','Knight']]},{name:'Food fight',pairs:[['What fruit is the main ingredient in guacamole?','Avocado'],['What country is the origin of sushi?','Japan'],['What is the main ingredient in hummus?','Chickpeas'],['What spice gives saffron rice its color?','Saffron'],['What pastry is used to make profiteroles?','Choux pastry']]}].map(c=>({name:c.name,clues:c.pairs.map(([question,answer],i)=>({question,answer,value:(i+1)*200}))}));

// These outlive the tab, so a closed tab or a second scan does not lose your seat or host controls.
// The host key keeps its old name so saved phone hosts still resume.
const HOST_KEY='jeopardy-phone-host',PLAYER_KEY='jeopardy-player';
const readSaved=(key:string)=>{try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}};
// Compare tokens so an old tab cannot erase a newer room's saved session.
const forget=(key:string,token:string)=>{if(readSaved(key)?.token===token)localStorage.removeItem(key);};
// The token sits after # so it is never sent to the server as part of the address.
// Team games have too many people for buttons on every score card, so the host manages them here.
function Roster({game,busy,onMove,onLetback,onRemove,onClose}:{game:any;busy:boolean;onMove:(id:string,team:number)=>void;onLetback:(p:any)=>void;onRemove:(p:any)=>void;onClose:()=>void}){
 const box=useRef<HTMLDialogElement>(null);
 useEffect(()=>{box.current?.showModal();},[]);
 return <dialog ref={box} className="hostqr roster" onClose={onClose} aria-labelledby="roster-title"><h2 id="roster-title">Players</h2>{!game.players.length&&<p>No one has joined yet.</p>}<ul>{game.players.map((p:any)=><li key={p.id}><b>{p.name}</b><select aria-label={'Team for '+p.name} value={p.team} disabled={busy||(game.phase==='buzzed'&&game.winner===p.id)} onChange={e=>onMove(p.id,Number(e.target.value))}>{game.teams.map((t:any,i:number)=><option key={i} value={i}>{t.name}</option>)}</select><button disabled={busy} aria-label={'Let '+p.name+' back in'} onClick={()=>onLetback(p)}>Let back in</button><button disabled={busy} aria-label={'Remove '+p.name} onClick={()=>onRemove(p)}>Remove</button></li>)}</ul><button onClick={()=>box.current?.close()}>Done</button></dialog>;
}
function PrivateQR({link,title,alt,done,children,onClose}:{link:string;title:string;alt:string;done:string;children:ReactNode;onClose:()=>void}){
 const [image,setImage]=useState(''),[local,setLocal]=useState(false),box=useRef<HTMLDialogElement>(null);
 useEffect(()=>{let cancelled=false;box.current?.showModal();setLocal(['localhost','127.0.0.1','[::1]'].includes(location.hostname));import('qrcode').then(q=>q.toDataURL(location.origin+link,{width:260,margin:2})).then(data=>{if(!cancelled)setImage(data);}).catch(()=>{});return()=>{cancelled=true;};},[link]);
 return <dialog ref={box} className="hostqr" onClose={onClose} aria-labelledby="privateqr-title"><h2 id="privateqr-title">{title}</h2>{local?<p>Open the Wi-Fi address from your terminal on this computer first. A localhost code does not work on a phone.</p>:<>{image&&<img src={image} width="260" height="260" alt={alt}/>}{children}</>}<button onClick={()=>box.current?.close()}>{done}</button></dialog>;
}
const src=(id:string)=>'/api/game?image='+encodeURIComponent(id);
const Pic=({id,alt}:{id?:string|null;alt:string})=>id?<img className="cluepic" src={src(id)} alt={alt}/>:null;

export default function Home(){
 const [view,setView]=useState('home'),[draft,setDraft]=useState<Draft>({board:sample,title:'Friday night trivia',hide:true,manual:false,rebuzz:false,timer:0,teams:[]}),[loaded,setLoaded]=useState(false),[code,setCode]=useState(''),[name,setName]=useState(''),[session,setSession]=useState<any>(null),[game,setGame]=useState<any>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[online,setOnline]=useState(true),[copied,setCopied]=useState(false),[handoff,setHandoff]=useState(false),[letback,setLetback]=useState<any>(null),[resume,setResume]=useState<any>(null),[audioReady,setAudioReady]=useState(false),[sound,setSound]=useState(true),lastPhase=useRef<string|undefined>(undefined);
 const [joinTeams,setJoinTeams]=useState<any[]>([]),[team,setTeam]=useState<number|null>(null),[roster,setRoster]=useState(false);
 // A full room code shows that room's teams, if it has any, before the player joins.
 useEffect(()=>{setJoinTeams([]);setTeam(null);if(view!=='home'||code.length!==6)return;let dead=false;api({action:'state',role:'screen',code}).then(s=>{if(!dead)setJoinTeams(s.teams||[]);}).catch(()=>{});return()=>{dead=true;};},[code,view]);
 useEffect(()=>{
  // A phone-sized host stays quiet: the computer is the TV and makes the noise.
  if(window.matchMedia('(max-width:760px)').matches)setSound(false);
  const unlock=()=>unlockAudio(setAudioReady);
  document.addEventListener('click',unlock);document.addEventListener('keydown',unlock);
  return()=>{document.removeEventListener('click',unlock);document.removeEventListener('keydown',unlock);};
 },[]);
 // Only a change into "buzzed" makes noise, so joining or refreshing mid-answer stays quiet.
 useEffect(()=>{const before=lastPhase.current;lastPhase.current=game?.phase;if(sound&&session&&session.role!=='player'&&before&&before!=='buzzed'&&game?.phase==='buzzed')playBuzz();},[game?.phase]);
 function enter(next:any){sessionStorage.setItem('jeopardy-session',JSON.stringify(next));setSession(next);setView('game');}
 // A new host or player session is also kept in the browser, beyond this tab.
 function keep(next:any){if(next.role==='host'){localStorage.setItem(HOST_KEY,JSON.stringify(next));localStorage.removeItem(PLAYER_KEY);setResume(next);}else localStorage.setItem(PLAYER_KEY,JSON.stringify(next));enter(next);}
 useEffect(()=>{
  // Saving waits for a successful load, so a failed read can never overwrite the stored board.
  loadDraft().then(d=>{if(d)setDraft(d);setLoaded(true);}).catch(()=>setError('Could not load your saved board. Changes will not be saved in this browser.'));
  try{const claim=/^#(host|player)=([A-F0-9]{6})\.([0-9a-f-]{36})$/.exec(location.hash);
   const kept=readSaved(HOST_KEY);if(kept)setResume(kept);
   if(claim){history.replaceState(null,'','/');api({action:claim[1]==='host'?'claim':'rejoin',code:claim[2],token:claim[3]}).then(keep).catch(e=>setError(e.message));return;}
   const q=new URLSearchParams(location.search),join=q.get('join')?.toUpperCase();
   if(q.get('screen')){setSession({code:q.get('screen'),role:'screen'});setView('game');return;}
   setCode(join||'');
   const tab=sessionStorage.getItem('jeopardy-session'),seat=readSaved(PLAYER_KEY);
   if(tab&&!join){setSession(JSON.parse(tab));setView('game');}else if(seat&&(!join||join===seat.code)){history.replaceState(null,'','/');enter(seat);}
  }catch{}
 },[]);
 useEffect(()=>{if(loaded)saveDraft(draft).catch(()=>setError('Could not save your board in this browser. Use Save board file to keep a copy.'));},[draft,loaded]);
 async function api(data:any){const r=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const d:any=await r.json();if(!r.ok)throw Object.assign(new Error(d.error),{status:r.status,teams:d.teams});return d;}
 useEffect(()=>{if(!session)return;let dead=false,t:any;async function poll(){try{const s=await api({...session,action:'state'});if(!dead){setGame((old:any)=>!old||s.revision>=old.revision?s:old);setOnline(true);}}catch(e:any){if(!dead){
   // A host whose token stopped working has handed the game to another device.
   if(e.status===401&&session.role==='host'){forgetHost(session.token);sessionStorage.removeItem('jeopardy-session');history.replaceState(null,'','/?screen='+session.code);setHandoff(false);setLetback(null);setRoster(false);setSound(true);setSession({code:session.code,role:'screen'});return;}
   // A player who was removed or moved, or a room that no longer exists: stop retrying.
   if(session.role!=='screen'&&(e.status===401||e.status===404)){leave();setError(e.status===404?e.message:'You’re no longer in this room. The host removed you, or your spot moved to another phone.');return;}
   setOnline(false);}}if(!dead)t=setTimeout(poll,300);}poll();return()=>{dead=true;clearTimeout(t);};},[session]);
 async function act(action:string,extra:any={}){setBusy(true);setError('');try{const d=await api({...session,action,...extra});if(['create','join'].includes(action)){keep(d);history.replaceState(null,'','/');}else{if(action==='letback')setLetback({...extra,ticket:d.ticket});setGame(await api({...session,action:'state'}));}}catch(e:any){
  // Losing the race to buzz is normal play: the next poll shows who got there first.
  if(e.teams)setJoinTeams(e.teams);
  if(!(action==='buzz'&&e.status===409))setError(e.message);}finally{setBusy(false);}}
 function forgetHost(token:string){forget(HOST_KEY,token);setResume(readSaved(HOST_KEY));}
 function leave(){forgetHost(session?.token);forget(PLAYER_KEY,session?.token);setLetback(null);setRoster(false);sessionStorage.removeItem('jeopardy-session');setSession(null);setGame(null);setView('home');history.replaceState(null,'','/');}
 const host=session?.role==='host',player=session?.role==='player',screen=session?.role==='screen';
 const winner=game?.players.find((p:any)=>p.id===game.winner),me=game?.players.find((p:any)=>p.id===session?.id),teams:any[]=game?.teams||[],teamed=teams.length>0,teamOf=(p:any)=>teams[p?.team]?.name,lockedOut=!!game?.locked.includes(teamed?me?.team:session?.id),canBuzz=!!game&&game.phase==='open'&&!lockedOut&&!busy&&online;
 const myScore=(teamed?teams[me?.team]?.score:me?.score)||0,seconds=game?.timeLeft===undefined?null:Math.ceil(game.timeLeft/1000);
 const countdown=seconds===null?null:<p className={'countdown'+(seconds?'':' timeup')} role="timer">{seconds||'Time’s up'}</p>;
 const removePlayer=(p:any)=>{if(window.confirm('Remove '+p.name+' from the game? '+(teamed?'Their team keeps its points.':'Their score is deleted.')))act('kick',{playerId:p.id});};
 const letBackIn=(p:any)=>{setRoster(false);act('letback',{playerId:p.id,name:p.name});};
 const adjuster=(label:string,target:any)=><div className="adjust">{[-100,100].map(amount=><button key={amount} disabled={busy} aria-label={(amount<0?'Take $100 from ':'Give $100 to ')+label} onClick={()=>act('adjust',{...target,amount})}>{amount<0?'−$100':'+$100'}</button>)}</div>;
 const current=game&&game.active!==null?{category:game.board[Math.floor(game.active/5)].name,value:game.board[Math.floor(game.active/5)].clues[game.active%5].value}:null;
 const contenders:any[]=game?(game.teams?.length?game.teams:game.players):[],top=Math.max(...contenders.map((x:any)=>x.score)),champions=contenders.filter((x:any)=>x.score===top);
 const reveal=game?.phase==='reveal';

 const alerts=<>{error&&<div role="alert" className="error">{error}<button onClick={()=>setError('')}>Dismiss</button></div>}{view==='game'&&game&&!online&&<div role="alert" className="error">Connection lost. Buzzing is paused while we reconnect.</div>}</>;

 if(view==='home')return <main className="home">{alerts}
  <section className="intro"><h1>Jeopardy!</h1><p>Write your own board, put it on the TV, and buzz in from your phones.</p><button className="primary big" onClick={()=>setView('editor')}>Create a game</button>{resume&&<button className="big resume" onClick={()=>enter(resume)}>Resume hosting room {resume.code}</button>}</section>
  <form className="join" onSubmit={e=>{e.preventDefault();act('join',{code,name,...(team===null?{}:{team})});}}><h2>Join a game</h2><label>Room code<input className="codeinput" required value={code} maxLength={6} onChange={e=>setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off"/></label><label>Your name<input required value={name} maxLength={24} onChange={e=>setName(e.target.value)} autoComplete="nickname"/></label>{joinTeams.length>0&&<fieldset className="teampick"><legend>Pick your team</legend>{joinTeams.map((t:any,i:number)=><label key={i}><input type="radio" name="team" required checked={team===i} onChange={()=>setTeam(i)}/>{t.name}</label>)}</fieldset>}<button disabled={busy} className="primary big">Join game</button></form>
 </main>;

 if(view==='editor')return <main className="wide">{alerts}<Editor draft={draft} setDraft={setDraft} busy={busy} onError={setError} onBack={()=>setView('home')} onHost={()=>act('create',draft)}/></main>;

 if(!game)return <main className="waiting">{alerts}<h2>Connecting to your room…</h2>{!online&&<p>No connection yet. Retrying.</p>}<button onClick={leave}>Leave room</button></main>;

 if(player&&game.phase!=='finished')return <main className="phone">{alerts}
  <div className="phonebar"><span>{me?.name}{teamed&&' · '+teamOf(me)}</span><b className={myScore<0?'neg':''}>{money(myScore)}</b><button onClick={()=>{if(window.confirm('Leave this game?'))leave();}}>Leave</button></div>
  <div className={'phoneclue'+((reveal?game.answerImage:game.clueImage)?' withpic':'')} aria-live="polite">{game.phase==='lobby'?<p>You’re in. Waiting for the host to start.</p>:!current?<p>The host is choosing a clue.</p>:<><small>{current.category}, {money(current.value)}</small>{reveal?<><Pic id={game.answerImage} alt="Answer picture"/>{game.answer&&<p>{game.answer}</p>}</>:<><Pic id={game.clueImage} alt="Clue picture"/>{game.clue&&<p>{game.clue}</p>}</>}</>}</div>
  {countdown}
  <button className={'buzzer'+(game.phase==='buzzed'&&game.winner===session.id?' mine':'')} disabled={!canBuzz} onPointerDown={e=>{if(canBuzz){e.preventDefault();act('buzz',{active:game.active});}}} onClick={e=>{if(e.detail===0&&canBuzz)act('buzz',{active:game.active});}}>{lockedOut?'Locked out':game.phase==='open'?'Buzz!':game.phase==='buzzed'?(game.winner===session.id?'You’re up!':`${winner?.name} buzzed`):'Stand by'}</button>
 </main>;

 return <main className={'show'+(screen?' tv':'')+(host?' hosting':'')}>{alerts}
  <header className="showbar"><span className="brand">Jeopardy!</span><span className="showtitle">{game.title}</span><span className="roomcode">Room <b>{session.code}</b></span>
   {host&&teamed&&<button className="rosterbtn" onClick={()=>setRoster(true)}>Players</button>}
   {host&&<><button className="computer-only" onClick={()=>setHandoff(true)}>Host from phone</button><button className="computer-only" onClick={()=>{setSound(false);window.open('/?screen='+session.code,'_blank');}}>Open TV screen</button><button onClick={async()=>{try{await navigator.clipboard.writeText(location.origin+'/?join='+session.code);setCopied(true);setTimeout(()=>setCopied(false),2000);}catch{setError('Join at '+location.origin+' with code '+session.code);}}}>{copied?'Link copied':'Copy invite link'}</button></>}
   {!player&&<button className="computer-only" aria-pressed={sound&&audioReady} onClick={e=>{
    // Stop the document listener from running twice on the same tap.
    e.stopPropagation();const on=!(sound&&audioReady);setSound(on);// A test buzz on the way on, to check the TV volume.
    if(on){unlockAudio(setAudioReady);setTimeout(playBuzz,150);}}}>{!sound?'Sound off':audioReady?'Sound on':'Turn on sound'}</button>}
   {!screen&&<button onClick={()=>{if(player||window.confirm(game.phase==='finished'?'Leave this room?':'Leave the room? You will lose host controls for this game.'))leave();}}>Leave room</button>}
  </header>
  {host&&handoff&&<PrivateQR link={'/#host='+session.code+'.'+session.token} title="Host from your phone" alt="Private host code" done="Cancel" onClose={()=>setHandoff(false)}><p><b>Only you should scan this.</b> It gives control of the game, including the answers. If your TV mirrors this computer, do it before anyone is watching.</p><p>When your phone connects, this computer becomes the TV screen. Keep the phone’s tab open.</p></PrivateQR>}
  {host&&roster&&<Roster game={game} busy={busy} onMove={(playerId,to)=>act('move',{playerId,team:to})} onLetback={letBackIn} onRemove={removePlayer} onClose={()=>setRoster(false)}/>}
  {host&&letback&&<PrivateQR link={'/#player='+session.code+'.'+letback.ticket} title={'Let '+letback.name+' back in'} alt={'Rejoin code for '+letback.name} done="Done" onClose={()=>setLetback(null)}><p><b>Only {letback.name} should scan this.</b> Their name and score move to that phone, and their old phone stops working. The code works once.</p></PrivateQR>}
  <div className="floor">
   {game.phase==='lobby'&&<div className="lobby">{!player&&<JoinQR code={session.code}/>}<div className="lobbylist"><h2>{game.players.length?`${game.players.length} ready to play`:'Waiting for players'}</h2><ul>{game.players.map((p:any)=><li key={p.id}>{p.name}{teamed&&<small>{teamOf(p)}</small>}</li>)}</ul>{host&&<button className="primary big" disabled={!game.players.length||busy} onClick={()=>act('start')}>Start game</button>}</div></div>}
   {game.phase==='board'&&<div className="board" style={{gridTemplateColumns:`repeat(${game.board.length},minmax(0,1fr))`}}>{game.board.map((c:any,ci:number)=><div className="column" key={ci}><h3>{c.name}</h3>{c.clues.map((q:any,i:number)=>{const index=ci*5+i,used=game.used.includes(index),solver=game.players.find((p:any)=>p.id===game.solved?.[index])?.name;return <button key={i} aria-label={c.name+' '+money(q.value)+(used?(solver?' (won by '+solver+')':' (played)'):'')} disabled={!host||busy||used} onClick={()=>act('pick',{index})}>{used?<span className="solver">{solver}</span>:money(q.value)}</button>;})}</div>)}</div>}
   {current&&<div className={'cluecard '+game.phase+(game.phase==='buzzed'&&!game.clue&&!game.clueImage?' takeover'+(seconds===null?'':' timed'):'')}>
     <p className="cluemeta">{current.category} for {money(current.value)}</p>
     {game.phase==='buzzed'&&<h1 className="buzzname" style={{'--chars':Math.max(winner?.name.length||0,4)} as CSSProperties}>{winner?.name}</h1>}{game.phase==='buzzed'&&(!game.clue&&!game.clueImage?<p className="buzzsub">{teamed&&teamOf(winner)+' '}buzzed in!</p>:teamed&&<p className="buzzteam">{teamOf(winner)}</p>)}{countdown}
     <div className="cluebody">{!(reveal&&game.answerImage)&&<Pic id={game.clueImage} alt="Clue picture"/>}{!reveal&&game.clue&&<p className="cluetext">{game.clue}</p>}{reveal&&<><Pic id={game.answerImage} alt="Answer picture"/>{game.answer&&<p className="cluetext answertext">{game.answer}</p>}</>}</div>
     {game.phase==='reading'&&<p className="status">Buzzers are locked</p>}{game.phase==='open'&&<p className="status live">Buzzers open</p>}
     {host&&!reveal&&<div className="hostanswer">{game.answerImage&&<img src={src(game.answerImage)} alt="Answer picture"/>}<div><small>Answer, only you can see this</small>{game.answer&&<b>{game.answer}</b>}</div></div>}
    </div>}
   {host&&current&&<div className="actions">{game.phase==='reading'&&<button className="primary big" disabled={busy} onClick={()=>act('open')}>Open buzzers</button>}{game.phase==='buzzed'&&<><button className="right big" disabled={busy} onClick={()=>act('judge',{correct:true})}>Correct, add {money(current.value)}</button><button className="wrong big" disabled={busy} onClick={()=>act('judge',{correct:false})}>Wrong, take {money(current.value)}</button></>}{reveal?<button className="primary big" disabled={busy} onClick={()=>act('next')}>Back to board</button>:<button className="big" disabled={busy} onClick={()=>act('reveal')}>Reveal / skip</button>}</div>}
   {game.phase==='finished'&&<div className="finale"><p>{champions.length>1?'Tonight’s champions':'Tonight’s champion'}</p><h1>{champions.map((p:any)=>p.name).join(' & ')}</h1><button className="primary big" onClick={leave}>Play another game</button></div>}
  </div>
  <div className="scores">{teamed?teams.map((t:any,i:number)=>({...t,i})).sort((a:any,b:any)=>b.score-a.score).map((t:any)=><div className={winner?.team===t.i?'winning':''} key={t.i}><b className={t.score<0?'neg':''}>{money(t.score)}</b><span>{t.name}</span><small className="members">{game.players.filter((p:any)=>p.team===t.i).map((p:any)=>p.name).join(', ')||'No players yet'}</small>{host&&adjuster(t.name,{team:t.i})}</div>):[...game.players].sort((a:any,b:any)=>b.score-a.score).map((p:any)=><div className={p.id===game.winner?'winning':''} key={p.id}><b className={p.score<0?'neg':''}>{money(p.score)}</b><span>{p.name}</span>{host&&adjuster(p.name,{playerId:p.id})}{host&&<div className="adjust"><button disabled={busy} aria-label={'Let '+p.name+' back in'} onClick={()=>letBackIn(p)}>Let back in</button><button disabled={busy} aria-label={'Remove '+p.name} onClick={()=>removePlayer(p)}>Remove</button></div>}</div>)}</div>
 </main>;
}
