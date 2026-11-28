'use client';
import {useState,type Dispatch,type SetStateAction} from 'react';
import {money,parseDraft,ready,shrinkImage,type Category,type Clue,type Draft} from '../lib/board';

function Picture({label,value,onChange,onError}:{label:string;value?:string;onChange:(v?:string)=>void;onError:(m:string)=>void}){
 return <div className="picture">{value&&<img src={value} alt={label+' preview'}/>}<div className="picture-actions"><label className="filebutton">{value?'Change picture':'Add picture'}<input type="file" accept="image/*" aria-label={label} onChange={async e=>{const input=e.currentTarget,file=input.files?.[0];if(!file)return;try{onChange(await shrinkImage(file));}catch{onError('Could not use that picture. Try a JPG or PNG.');}input.value='';}}/></label>{value&&<button type="button" onClick={()=>onChange(undefined)}>Remove picture</button>}</div></div>;
}

type Props={draft:Draft;setDraft:Dispatch<SetStateAction<Draft>>;busy:boolean;onHost:()=>void;onBack:()=>void;onError:(m:string)=>void};
export default function Editor({draft,setDraft,busy,onHost,onBack,onError}:Props){
 const [at,setAt]=useState({cat:0,row:0});
 const {board,title,teams}=draft,cat=Math.min(at.cat,board.length-1),category=board[cat],clue=category.clues[at.row];
 const left=board.reduce((n,c)=>n+c.clues.filter(q=>!ready(q)).length,0);
 const patch=(change:Partial<Draft>)=>setDraft(d=>({...d,...change}));
 // Indexes are captured here so a slow picture still lands on the clue it was chosen for.
 const editCategory=(ci:number,change:(c:Category)=>Category)=>setDraft(d=>({...d,board:d.board.map((c,i)=>i===ci?change(c):c)}));
 const editClue=(change:Partial<Clue>,ci=cat,row=at.row)=>editCategory(ci,c=>({...c,clues:c.clues.map((q,i)=>i===row?{...q,...change}:q)}));
 function host(){if(!left)return onHost();const ci=board.findIndex(c=>c.clues.some(q=>!ready(q)));setAt({cat:ci,row:board[ci].clues.findIndex(q=>!ready(q))});onError('This clue still needs a question and an answer. Use text, a picture, or both.');}
 function download(){const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(draft)],{type:'application/json'}));link.download=(title.trim().replace(/[^a-z0-9]+/gi,'-')||'board')+'.jeopardy.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);}
 const toggle=(key:'hide'|'manual'|'rebuzz',name:string,help:string)=><label className="rule"><input type="checkbox" aria-label={name} checked={draft[key]} onChange={e=>patch({[key]:e.target.checked})}/><span><b>{name}</b>{help}</span></label>;
 return <section className="editor">
  <div className="editor-top"><button onClick={onBack}>Back</button><label className="gametitle">Game title<input value={title} maxLength={80} onChange={e=>patch({title:e.target.value})}/></label><button onClick={download}>Save board file</button><label className="filebutton">Open board file<input type="file" accept=".json,application/json" aria-label="Open board file" onChange={async e=>{const input=e.currentTarget,file=input.files?.[0];if(!file)return;try{const next=parseDraft(JSON.parse(await file.text()));if(window.confirm('Replace the board you are editing with this file?')){setDraft(next);setAt({cat:0,row:0});}}catch{onError('Could not open that file. Choose a saved board file.');}input.value='';}}/></label><button className="primary" disabled={busy} onClick={host}>{busy?'Creating room…':'Host this game'}</button></div>
  <div className="editor-body">
   <div className="editor-side">
    <div className="minigrid" style={{gridTemplateColumns:`repeat(${board.length},minmax(0,1fr))`}}>{board.map((c,ci)=><div key={ci}><button className={'minihead'+(ci===cat?' current':'')} onClick={()=>setAt({cat:ci,row:at.row})}>{c.name||'Unnamed'}</button>{c.clues.map((q,row)=><button key={row} aria-current={ci===cat&&row===at.row} aria-label={`${c.name} ${money(q.value)}${ready(q)?'':', needs content'}`} className={(ready(q)?'':'empty ')+(ci===cat&&row===at.row?'current':'')} onClick={()=>setAt({cat:ci,row})}>{money(q.value)}{(q.questionImage||q.answerImage)&&<small>Picture</small>}</button>)}</div>)}</div>
    <div className="editor-meta"><span>{left?`${left} ${left===1?'clue needs':'clues need'} a question and answer (dashed above)`:`All ${board.length*5} clues are ready`}</span>{board.length<6&&<button onClick={()=>{patch({board:[...board,{name:'New category',clues:Array.from({length:5},(_,i)=>({question:'',answer:'',value:(i+1)*200}))}]});setAt({cat:board.length,row:0});}}>Add category</button>}</div>
    <fieldset className="rules"><legend>Game rules</legend>{toggle('hide','Disappear on buzz','Hide the clue on phones and the TV once someone buzzes.')}{toggle('manual','Open buzzers manually','Buzzers stay locked until you open them.')}{toggle('rebuzz','Allow rebuzz','A wrong answer loses points, but that player or team can try again.')}
     <label className="rule"><span><b>Answer timer</b>How long someone has to answer after buzzing. You still judge the answer.</span><select aria-label="Answer timer" value={draft.timer} onChange={e=>patch({timer:Number(e.target.value)})}>{[...new Set([0,5,10,15,20,30,45,60,90,120,draft.timer])].sort((a,b)=>a-b).map(n=><option key={n} value={n}>{n?n+' seconds':'Off'}</option>)}</select></label>
     <label className="rule"><input type="checkbox" aria-label="Play in teams" checked={teams.length>0} onChange={e=>patch({teams:e.target.checked?['Team 1','Team 2']:[]})}/><span><b>Play in teams</b>Everyone keeps their own buzzer. Points go to the team, and a wrong answer locks out the whole team.</span></label>
     {teams.length>0&&<div className="teamnames">{teams.map((team,i)=><div key={i}><input aria-label={'Team '+(i+1)+' name'} value={team} maxLength={24} onChange={e=>patch({teams:teams.map((t,j)=>j===i?e.target.value:t)})}/>{teams.length>2&&<button type="button" aria-label={'Remove team '+(i+1)} onClick={()=>patch({teams:teams.filter((_,j)=>j!==i)})}>Remove</button>}</div>)}{teams.length<6&&<button type="button" onClick={()=>patch({teams:[...teams,'Team '+(teams.length+1)]})}>Add team</button>}</div>}
    </fieldset>
   </div>
   <div className="clue-form">
    <div className="categoryrow"><label>Category<input value={category.name} maxLength={40} onChange={e=>editCategory(cat,c=>({...c,name:e.target.value}))}/></label>{board.length>1&&<button onClick={()=>{if(window.confirm(`Remove "${category.name}" and its five clues?`)){patch({board:board.filter((_,i)=>i!==cat)});setAt({cat:0,row:0});}}}>Remove category</button>}</div>
    <h2>{money(clue.value)} clue</h2>
    <label>Question<textarea value={clue.question} maxLength={2000} onChange={e=>editClue({question:e.target.value})}/></label>
    <Picture key={`q${cat}-${at.row}`} label="Question picture" value={clue.questionImage} onChange={v=>editClue({questionImage:v})} onError={onError}/>
    <label>Answer<input value={clue.answer} maxLength={1000} onChange={e=>editClue({answer:e.target.value})}/></label>
    <Picture key={`a${cat}-${at.row}`} label="Answer picture" value={clue.answerImage} onChange={v=>editClue({answerImage:v})} onError={onError}/>
    <div className="stepper"><button disabled={cat===0&&at.row===0} onClick={()=>setAt(at.row?{cat,row:at.row-1}:{cat:cat-1,row:4})}>Previous clue</button><button disabled={cat===board.length-1&&at.row===4} onClick={()=>setAt(at.row<4?{cat,row:at.row+1}:{cat:cat+1,row:0})}>Next clue</button></div>
   </div>
  </div>
 </section>;
}
