export type Clue={question:string;answer:string;value:number;questionImage?:string;answerImage?:string};
export type Category={name:string;clues:Clue[]};
export type Draft={board:Category[];title:string;hide:boolean;manual:boolean;rebuzz:boolean;timer:number;teams:string[]};

export const money=(n:number)=>(n<0?'-$':'$')+Math.abs(n).toLocaleString('en-US');
export const ready=(q:Clue)=>!!(q.question.trim()||q.questionImage)&&!!(q.answer.trim()||q.answerImage);

// Check anything read from a file or old storage before the editor trusts it.
export function parseDraft(x:any):Draft{
 const picture=(p:any)=>p===undefined||(typeof p==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(p));
 if(!x||!Array.isArray(x.board)||x.board.length<1||x.board.length>6||!x.board.every((c:any)=>typeof c?.name==='string'&&Array.isArray(c.clues)&&c.clues.length===5&&c.clues.every((q:any)=>typeof q?.question==='string'&&typeof q.answer==='string'&&Number.isInteger(q.value)&&picture(q.questionImage)&&picture(q.answerImage))))throw new Error('That is not a board file.');
 return {board:x.board,title:String(x.title??''),hide:x.hide!==false,manual:x.manual===true,rebuzz:x.rebuzz===true,timer:Number.isInteger(x.timer)&&x.timer>=5&&x.timer<=300?x.timer:0,teams:Array.isArray(x.teams)?x.teams.filter((n:any)=>typeof n==='string').slice(0,6):[]};
}

// IndexedDB rather than localStorage: a few pictures would overflow localStorage's ~5 MB.
function store<T>(mode:IDBTransactionMode,run:(s:IDBObjectStore)=>IDBRequest<T>){return new Promise<T>((resolve,reject)=>{
 const open=indexedDB.open('jeopardy',1);open.onupgradeneeded=()=>open.result.createObjectStore('drafts');open.onerror=()=>reject(open.error);
 open.onsuccess=()=>{const db=open.result,tx=db.transaction('drafts',mode),request=run(tx.objectStore('drafts'));tx.oncomplete=()=>{db.close();resolve(request.result);};tx.onabort=()=>{db.close();reject(tx.error);};};
});}
export const saveDraft=(d:Draft)=>store('readwrite',s=>s.put(d,'current'));
export async function loadDraft():Promise<Draft|null>{
 const saved=await store<any>('readonly',s=>s.get('current'));if(saved)return parseDraft(saved);
 const old=localStorage.getItem('jeopardy-draft')||localStorage.getItem('buzzboard-draft');return old?parseDraft(JSON.parse(old)):null;
}

// Downscale to a JPEG small enough for the server's per-picture limit.
export async function shrinkImage(file:File):Promise<string>{
 const bitmap=await createImageBitmap(file);
 for(const [side,quality] of [[1400,.85],[1100,.75],[800,.65]]){
  const scale=Math.min(1,side/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const c=canvas.getContext('2d')!;c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL('image/jpeg',quality);if(data.length<=600000)return data;
 }
 throw new Error('Picture is too detailed.');
}
