import type {Media} from './api';
import {isEmbyId,tmdbPoster,type PosterRecord} from './XiaoyingSubscriptions';

export type Resource={source:string;title:string;size:number|string|null;specs:string[];points:number;target?:string|null;action?:string|null};
export type Result={state:string;message:string;media?:Media;items?:Media[];resources?:Resource[];context?:string;action?:string;subscribe?:string;subscribe_quality?:string|null;missing?:string[];sources?:Record<string,string>;playback?:{path:string;url?:string};needsRecheck?:boolean};
export type Ack={state:string;action?:string;message?:string;job_id?:number;id?:number;status?:string;quality?:string};
export type RecordPanel='subscriptions'|'latest';
export type Reply={kind:'waiting';message:string}|{kind:'result';result:Result}|{kind:'error';message:string}|{kind:'receipt';ack:Ack;display?:string}|{kind:'records';panel:RecordPanel;items:PosterRecord[]};
export type Turn={id:number;user?:string;reply:Reply;selected?:number;restored?:true};

const VERSION=2, LIMIT=120, MAX_CHARS=2_000_000;
const hidden='［已隐藏链接、凭证或内部路径］';
const privateText=/(?:https?\s*[:：]|:\/\/|www\.|magnet\s*:|ed2k\s*:|[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|cn|io|top|xyz|app|tv|local|internal|invalid)(?![\w.])|\b(?:bearer|api[ _-]?key|token|cookie|password|secret|citation_token|authorization)\b|(?:签名|signature|sessionid|凭证)\s*[:：=]|密码|私有链接|提取码|(?:sk|ghp)[-_][\w-]+|\beyJ[\w-]+\.[\w-]+\.[\w-]+|[A-Za-z0-9_-]{48,}|[\w.-]+@[\w.-]+\.[a-z]{2,}|\b(?:\d{1,3}\.){3}\d{1,3}\b|[a-z]:[\\/]|\\\\|(?:^|[\s（(“"'：:=])\/(?!找片(?:\s|$)|订阅$|入库记录$)[\w\p{L}.%-]+|\b(?:[\w.-]+[\\/]){2,}[\w.-]+)/iu;
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const texts=(v:unknown,max=1500)=>typeof v==='string'?(privateText.test(v)||/[\u0000-\u0008\u000b-\u001f]/.test(v)?hidden:v.slice(0,max)):'';
const list=(v:unknown,max:number)=>Array.isArray(v)?v.slice(0,max):[];
const kind=(v:unknown):Media['media_type']=>v==='movie'?'movie':'tv';
const year=(v:unknown)=>typeof v==='string'&&/^\d{4}$/.test(v)?v:'';
const count=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:0;

// Display DTOs only. Reproject on both write and read: browser data never
// supplies action tokens, request identities, routing context, or permissions.
function media(v:unknown):Media|undefined{
 const m=obj(v),title=texts(m.title,300);
 return title?{title,media_type:kind(m.media_type),year:year(m.year),poster:tmdbPoster(m.poster),tmdb_id:''}:undefined;
}
function records(v:unknown,panel:RecordPanel):PosterRecord[]{
 return list(v,200).flatMap<PosterRecord>(raw=>{
  const r=obj(raw),title=texts(r.title,300);
  if(!title)return [];
  const shared={title,year:year(r.year),kind:kind(r.kind)};
  if(panel==='latest'){
   if(!isEmbyId(r.embyId))return [];
   const route='/api/library/images/'+r.embyId;
   return [{...shared,embyId:r.embyId,poster:r.poster===route?route:'',status:'visible' as const}];
  }
  return [{...shared,poster:tmdbPoster(r.poster),status:r.status==='active'||r.status==='paused'?r.status:'unknown' as const,progress:texts(r.progress,100),detail:texts(r.detail,300)}];
 });
}
function project(input:unknown,admin:boolean):Turn|undefined{
 const turn=obj(input),data=obj(turn.reply);
 if(!count(turn.id))return;
 let reply:Reply;
 switch(data.kind){
  case 'records':{
   if(data.panel!=='subscriptions'&&data.panel!=='latest')return;
   reply={kind:'records',panel:data.panel,items:records(data.items,data.panel)};
   break;
  }
  case 'error':
   reply={kind:'error',message:texts(data.message)};
   break;
  case 'receipt':
   reply={kind:'receipt',ack:{state:''},display:texts(data.display)};
   break;
  case 'result':{
   const r=obj(data.result);
   const resources=admin?list(r.resources,80).map(raw=>{
    const x=obj(raw);
    return {source:texts(x.source,80),title:texts(x.title,400),size:typeof x.size==='number'&&Number.isFinite(x.size)&&x.size>=0?x.size:texts(x.size,80)||null,
     specs:list(x.specs,24).map(s=>texts(s,100)).filter(Boolean),points:count(x.points)};
   }):undefined;
   const sources=admin?Object.fromEntries(Object.entries(obj(r.sources)).filter(([key,value])=>['TG 档案','RE0'].includes(key)&&['not_found','mismatch','unavailable','partial','found'].includes(value as string))) as Record<string,string>:undefined;
   reply={kind:'result',result:{state:texts(r.state,40),message:texts(r.message),media:media(r.media),
    items:list(r.items,20).flatMap(x=>media(x)||[]),missing:list(r.missing,120).map(x=>texts(x,80)).filter(Boolean),
    resources,sources,needsRecheck:r.needsRecheck===true||!!(r.context||r.action||r.subscribe||r.playback)||admin&&list(r.resources,80).some(x=>!!obj(x).action)}};
   break;
  }
  default:return; // Pending replies are never saved.
 }
 return {id:count(turn.id),user:texts(turn.user,300)||undefined,reply,selected:count(turn.selected)||undefined,restored:true};
}

const historyKey=(id:number)=>'yingxu.xiaoying.history.'+id;
export type History={expires:number;turns:Turn[]};
export function clearXiaoyingHistory(id:number){
 try{localStorage.removeItem(historyKey(id));}catch{/* Browser storage is optional. */}
}
export function readXiaoyingHistory(id:number,admin:boolean):History|undefined{
 try{
  const raw=localStorage.getItem(historyKey(id));
  if(raw&&raw.length<=MAX_CHARS){
   const s=obj(JSON.parse(raw)),expires=count(s.expires);
   if(s.version===VERSION&&s.admin===admin&&expires>Date.now()&&Array.isArray(s.turns)){
    const turns=s.turns.slice(-LIMIT).flatMap(x=>project(x,admin)||[]);
    if(turns.length)return {expires,turns};
   }
  }
 }catch{/* Discard corrupt or unavailable storage. */}
 clearXiaoyingHistory(id);
}
export function writeXiaoyingHistory(id:number,admin:boolean,turns:Turn[],expires:number){
 if(expires<=Date.now()){clearXiaoyingHistory(id);return;}
 const projected=turns.slice(-LIMIT).flatMap(x=>project(x,admin)||[]);
 if(!projected.length){clearXiaoyingHistory(id);return;}
 try{
  const encode=()=>JSON.stringify({version:VERSION,admin,expires,turns:projected});
  let data=encode();
  while(data.length>MAX_CHARS){projected.shift();data=encode();}
  localStorage.setItem(historyKey(id),data);
 }catch{/* Browser storage is optional. */}
}

export function resizeXiaoyingHistory(id:number,expires:number){
 // Called by settings in either workspace; derive the original role from
 // the envelope solely to preserve its scope. The reader checks current role.
 try{
  const s=obj(JSON.parse(localStorage.getItem(historyKey(id))||'null'));
  if(s.version!==VERSION||typeof s.admin!=='boolean')return;
  const history=readXiaoyingHistory(id,s.admin);
  if(history)writeXiaoyingHistory(id,s.admin,history.turns,expires);
 }catch{/* Browser storage is optional. */}
}
