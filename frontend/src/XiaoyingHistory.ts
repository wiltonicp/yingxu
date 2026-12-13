import type {Media} from './api';
import {isEmbyId,tmdbPoster,type PosterRecord} from './XiaoyingSubscriptions';

export type ShareSeasonOption={season_number:number;name:string;episode_count?:number};
export type ShareCandidate=Media&{seasons?:ShareSeasonOption[]};
export type ShareSummary={
 code:string;
 root_name?:string;
 video_count?:number;
 total_files?:number;
 total_size?:number|null;
 sample_files?:string[];
 specs?:string[];
 reason?:string;
 season?:number|null;
 target_path?:string|null;
 job_id?:number|null;
 transfer_status?:string;
 organize_status?:string;
 skipped_existing?:boolean;
 already_transferred?:boolean;
 already_queued?:boolean;
 received_count?:number;
 reused_video_count?:number;
 auto_confirmed?:boolean;
 needs_password?:boolean;
 password_invalid?:boolean;
};
export type ScheduleCard={
 media_type:Media['media_type'];
 tmdb_id:string;
 title:string;
 year:string;
 poster:string;
 subscribed:boolean;
 date?:string|null;
 date_label?:string;
 days_until?:number|null;
 countdown_label?:string;
 air_time?:string|null;
 episode_code?:string|null;
 episode_short?:string|null;
 episode_name?:string|null;
 received?:number|null;
 aired_episode_count?:number|null;
 total_episodes?:number|null;
 missing_count?:number;
 progress_label?:string;
 schedule_state:string;
 schedule_label:string;
 reason?:string;
 is_projected?:boolean;
 subscribe_action?:string|null;
 request_action?:string|null;
};
export type ScheduleSummary={
 total:number;
 tv_count:number;
 movie_count:number;
 today_count?:number;
 silent_count?:number;
 upcoming_movies_count?:number;
 subscribed_count?:number;
};
export type SchedulePayload={
 scope:string;
 heading:string;
 today:string;
 summary:ScheduleSummary;
 cards:ScheduleCard[];
};
export type BatchShareItem={
 index:number;
 code:string;
 status:string;
 status_label:string;
 hint?:string;
 media?:ShareCandidate|null;
 season?:number|null;
 candidates?:ShareCandidate[];
 season_options?:ShareSeasonOption[];
 share?:ShareSummary;
 error_code?:string|null;
 message?:string;
 user_confirmed?:boolean;
 password_invalid?:boolean;
};
export type BatchShareCounts={
 ready:number;
 needs_confirm:number;
 needs_password:number;
 invalid:number;
 skipped:number;
 transferred:number;
 failed:number;
};
export type BatchSharePayload={
 batch_id:string;
 total:number;
 dedup_dropped?:number;
 counts:BatchShareCounts;
 items:BatchShareItem[];
};
export type Resource={source:string;title:string;size:number|string|null;specs:string[];points:number;target?:string|null;action?:string|null};
export type Result={
 state:string;
 message:string;
 error_code?:string;
 media?:ShareCandidate;
 items?:ShareCandidate[];
 resources?:Resource[];
 context?:string;
 action?:string;
 subscribe?:string;
 subscribe_quality?:string|null;
 subscribe_scope?:string;
 missing?:string[];
 sources?:Record<string,string>;
 playback?:{path:string;url?:string};
 share?:ShareSummary;
 season_options?:ShareSeasonOption[];
 schedule?:SchedulePayload;
 batch?:BatchSharePayload;
 needsRecheck?:boolean;
};
export type Ack={scope_label?:string;state:string;action?:string;message?:string;job_id?:number;id?:number;status?:string;quality?:string};
export type RecordPanel='subscriptions'|'latest';
export type Reply={kind:'waiting';message:string}|{kind:'result';result:Result}|{kind:'error';message:string}|{kind:'receipt';ack:Ack;display?:string}|{kind:'records';panel:RecordPanel;items:PosterRecord[]};
export type Turn={id:number;user?:string;reply:Reply;selected?:number;restored?:true};

const VERSION=2, LIMIT=120, MAX_CHARS=2_000_000;
const hidden='［已隐藏链接、凭证或内部路径］';
const share115Text=/(?:https?:\/\/)?(?:(?:www\.)?(?:115\.com|115cdn\.com|anxia\.com|115vod\.com)\/s\/|share\.115\.com\/)[A-Za-z0-9]+/gi;
const privateText=/(?:https?\s*[:：]|:\/\/|www\.|magnet\s*:|ed2k\s*:|[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|cn|io|top|xyz|app|tv|local|internal|invalid)(?![\w.])|\b(?:bearer|api[ _-]?key|token|cookie|password|secret|citation_token|authorization)\b|(?:签名|signature|sessionid|凭证)\s*[:：=]|密码|私有链接|提取码|(?:sk|ghp)[-_][\w-]+|\beyJ[\w-]+\.[\w-]+\.[\w-]+|[A-Za-z0-9_-]{48,}|[\w.-]+@[\w.-]+\.[a-z]{2,}|\b(?:\d{1,3}\.){3}\d{1,3}\b|[a-z]:[\\/]|\\\\|(?:^|[\s（(“"'：:=])\/(?!找片(?:\s|$)|订阅$|入库记录$|帮助$|help$)[\w\p{L}.%-]+|\b(?:[\w.-]+[\\/]){2,}[\w.-]+)/iu;
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const texts=(v:unknown,max=1500)=>typeof v==='string'?(privateText.test(v)||/[\u0000-\u0008\u000b-\u001f]/.test(v)?hidden:v.slice(0,max)):'';
const safeCloudLabel=(v:unknown,max=200)=>typeof v==='string'&&!/[\u0000-\u0008\u000b-\u001f]/.test(v)&&!/(?:https?:\/\/|bearer|api[_-]?key|cookie|password|secret|\beyJ)/i.test(v)?v.slice(0,max):'';
const userText=(v:unknown,max=300)=>{
 if(typeof v!=='string')return '';
 const matches=v.match(share115Text);
 if(matches&&matches.length){
  const unique=new Set(matches.map(m=>m.toLowerCase()));
  return unique.size>=2?`发送了 ${unique.size} 条 115 分享链接`:'发送了 115 分享链接';
 }
 return texts(v,max);
};
const list=(v:unknown,max:number)=>Array.isArray(v)?v.slice(0,max):[];
const kind=(v:unknown):Media['media_type']=>v==='movie'?'movie':'tv';
const year=(v:unknown)=>typeof v==='string'&&/^\d{4}$/.test(v)?v:'';
const tmdbId=(v:unknown)=>typeof v==='string'&&/^[1-9][0-9]{0,11}$/.test(v)?v:'';
const count=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:0;
const optCount=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:undefined;

function seasonOptions(v:unknown):ShareSeasonOption[]|undefined{
 const items=list(v,50).flatMap<ShareSeasonOption>(raw=>{
  const s=obj(raw),num=optCount(s.season_number);
  if(num===undefined||num<=0)return [];
  const ep=optCount(s.episode_count);
  return [{season_number:num,name:safeCloudLabel(s.name,80)||`第 ${num} 季`,...(ep!==undefined?{episode_count:ep}:{})}];
 });
 return items.length?items:undefined;
}

// Display DTOs only. Reproject on both write and read: browser data never
// supplies action tokens, request identities, routing context, or permissions.
function media(v:unknown):ShareCandidate|undefined{
 const m=obj(v),title=texts(m.title,300);
 if(!title)return undefined;
 const seasons=seasonOptions(m.seasons);
 return {title,media_type:kind(m.media_type),year:year(m.year),poster:tmdbPoster(m.poster),tmdb_id:tmdbId(m.tmdb_id),...(seasons?{seasons}:{})};
}

function projectShare(v:unknown,admin:boolean):ShareSummary|undefined{
 if(!admin)return undefined;
 const s=obj(v),code=typeof s.code==='string'&&/^[A-Za-z0-9]{4,32}$/.test(s.code)?s.code:'';
 if(!code)return undefined;
 const out:ShareSummary={code};
 const root=safeCloudLabel(s.root_name,180);if(root)out.root_name=root;
 const vc=optCount(s.video_count);if(vc!==undefined)out.video_count=vc;
 const tf=optCount(s.total_files);if(tf!==undefined)out.total_files=tf;
 if(typeof s.total_size==='number'&&Number.isFinite(s.total_size)&&s.total_size>=0)out.total_size=s.total_size;
 const samples=list(s.sample_files,6).map(x=>safeCloudLabel(x,140)).filter(Boolean);
 if(samples.length)out.sample_files=samples;
 const specs=list(s.specs,8).map(x=>safeCloudLabel(x,60)).filter(Boolean);
 if(specs.length)out.specs=specs;
 const reason=safeCloudLabel(s.reason,40);if(reason)out.reason=reason;
 const season=optCount(s.season);if(season!==undefined)out.season=season;
 const target=safeCloudLabel(s.target_path,200);if(target)out.target_path=target;
 const jid=optCount(s.job_id);if(jid)out.job_id=jid;
 const ts=safeCloudLabel(s.transfer_status,30);if(ts)out.transfer_status=ts;
 const os=safeCloudLabel(s.organize_status,30);if(os)out.organize_status=os;
 if(s.skipped_existing===true)out.skipped_existing=true;
 if(s.already_transferred===true)out.already_transferred=true;
 if(s.already_queued===true)out.already_queued=true;
 const rc=optCount(s.received_count);if(rc!==undefined)out.received_count=rc;
 const rv=optCount(s.reused_video_count);if(rv!==undefined)out.reused_video_count=rv;
 if(s.auto_confirmed===true)out.auto_confirmed=true;
 if(s.needs_password===true)out.needs_password=true;
 if(s.password_invalid===true)out.password_invalid=true;
 return out;
}

function projectSchedule(v:unknown):SchedulePayload|undefined{
 const s=obj(v);
 const scope=safeCloudLabel(s.scope,32);
 const heading=texts(s.heading,120);
 const today=typeof s.today==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s.today)?s.today:'';
 if(!scope||!heading)return undefined;
 const rawSummary=obj(s.summary);
 const cards=list(s.cards,24).flatMap<ScheduleCard>(raw=>{
  const c=obj(raw),title=texts(c.title,300),tid=tmdbId(c.tmdb_id);
  if(!title||!tid)return [];
  const isoDate=typeof c.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(c.date)?c.date:null;
  const airTime=typeof c.air_time==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(c.air_time)?c.air_time:null;
  return [{
   media_type:kind(c.media_type),
   tmdb_id:tid,
   title,
   year:year(c.year),
   poster:tmdbPoster(c.poster),
   subscribed:c.subscribed===true,
   date:isoDate,
   date_label:safeCloudLabel(c.date_label,60)||undefined,
   days_until:optCount(c.days_until)??null,
   countdown_label:safeCloudLabel(c.countdown_label,40)||undefined,
   air_time:airTime,
   episode_code:safeCloudLabel(c.episode_code,30)||null,
   episode_short:safeCloudLabel(c.episode_short,30)||null,
   episode_name:texts(c.episode_name,120)||null,
   received:optCount(c.received)??null,
   aired_episode_count:optCount(c.aired_episode_count)??null,
   total_episodes:optCount(c.total_episodes)??null,
   missing_count:count(c.missing_count),
   progress_label:safeCloudLabel(c.progress_label,80)||undefined,
   schedule_state:safeCloudLabel(c.schedule_state,32)||'tracking',
   schedule_label:safeCloudLabel(c.schedule_label,32)||'持续追踪',
   reason:texts(c.reason,200)||undefined,
   is_projected:c.is_projected===true,
  }];
 });
 return {
  scope,
  heading,
  today,
  summary:{
   total:count(rawSummary.total),
   tv_count:count(rawSummary.tv_count),
   movie_count:count(rawSummary.movie_count),
   today_count:optCount(rawSummary.today_count),
   silent_count:optCount(rawSummary.silent_count),
   upcoming_movies_count:optCount(rawSummary.upcoming_movies_count),
   subscribed_count:optCount(rawSummary.subscribed_count),
  },
  cards,
 };
}

function projectBatch(v:unknown,admin:boolean):BatchSharePayload|undefined{
 if(!admin)return undefined;
 const b=obj(v);
 const batchId=typeof b.batch_id==='string'&&/^[A-Za-z0-9_-]{4,32}$/.test(b.batch_id)?b.batch_id:'';
 if(!batchId)return undefined;
 const rawCounts=obj(b.counts);
 const items=list(b.items,20).flatMap<BatchShareItem>(raw=>{
  const it=obj(raw);
  const idx=optCount(it.index);
  const code=typeof it.code==='string'&&/^[A-Za-z0-9]{4,32}$/.test(it.code)?it.code:'';
  const status=safeCloudLabel(it.status,24);
  if(!idx||!code||!status)return [];
  const share=projectShare(it.share,admin);
  const itemMedia=media(it.media)||null;
  const cands=list(it.candidates,8).flatMap(x=>media(x)||[]);
  const seasons=seasonOptions(it.season_options);
  return [{
   index:idx,
   code,
   status,
   status_label:safeCloudLabel(it.status_label,32)||status,
   hint:safeCloudLabel(it.hint,120)||undefined,
   media:itemMedia,
   season:optCount(it.season)??null,
   candidates:cands.length?cands:undefined,
   season_options:seasons,
   share,
   error_code:safeCloudLabel(it.error_code,48)||null,
   message:safeCloudLabel(it.message,300)||undefined,
   user_confirmed:it.user_confirmed===true,
   password_invalid:it.password_invalid===true,
  }];
 });
 return {
  batch_id:batchId,
  total:count(b.total)||items.length,
  dedup_dropped:optCount(b.dedup_dropped),
  counts:{
   ready:count(rawCounts.ready),
   needs_confirm:count(rawCounts.needs_confirm),
   needs_password:count(rawCounts.needs_password),
   invalid:count(rawCounts.invalid),
   skipped:count(rawCounts.skipped),
   transferred:count(rawCounts.transferred),
   failed:count(rawCounts.failed),
  },
  items,
 };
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
   const state=texts(r.state,40);
   const isShareResult=state.startsWith('share_');
   const resources=admin?list(r.resources,80).map(raw=>{
    const x=obj(raw);
    return {source:texts(x.source,80),title:texts(x.title,400),size:typeof x.size==='number'&&Number.isFinite(x.size)&&x.size>=0?x.size:texts(x.size,80)||null,
     specs:list(x.specs,24).map(s=>texts(s,100)).filter(Boolean),points:count(x.points)};
   }):undefined;
   const sources=admin?Object.fromEntries(Object.entries(obj(r.sources)).filter(([key,value])=>['TG 档案','RE0'].includes(key)&&['not_found','mismatch','unavailable','partial','found'].includes(value as string))) as Record<string,string>:undefined;
   const share=projectShare(r.share,admin);
   const seasons=admin?seasonOptions(r.season_options):undefined;
   const schedule=projectSchedule(r.schedule);
   const batch=projectBatch(r.batch,admin);
   const hasScheduleAction=list(obj(r.schedule).cards,24).some(c=>!!obj(c).subscribe_action||!!obj(c).request_action);
   const message=isShareResult?safeCloudLabel(r.message,1500):texts(r.message);
   reply={kind:'result',result:{state,message,error_code:safeCloudLabel(r.error_code,60)||undefined,media:media(r.media),
    items:list(r.items,20).flatMap(x=>media(x)||[]),missing:list(r.missing,120).map(x=>texts(x,80)).filter(Boolean),
    resources,sources,share,season_options:seasons,schedule,batch,
    needsRecheck:r.needsRecheck===true||!!(r.context||r.action||r.subscribe||r.playback)||hasScheduleAction||state==='share_batch'||admin&&list(r.resources,80).some(x=>!!obj(x).action)}};
   break;
  }
  default:return; // Pending replies are never saved.
 }
 return {id:count(turn.id),user:userText(turn.user,300)||undefined,reply,selected:count(turn.selected)||undefined,restored:true};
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
