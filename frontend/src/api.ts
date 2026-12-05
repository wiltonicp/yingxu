export type User={id:number;username:string;role:'admin'|'user';enabled:boolean};
export type Media={media_type:'movie'|'tv';tmdb_id:string;title:string;year:string;poster:string};
export type Subscription={id:number;status:string;quality:string;completion?:{state:string;message?:string;received?:number;library_received?:number;expected?:number|null;is_ended?:boolean;missing_count?:number;missing_episodes?:string[]};local_lookup?:{matched_resources:number;queued_jobs:number;completed_jobs:number;waiting_for_new_resources:boolean};media:Media;followers:number;mine:boolean};
export type RequestTracking={subscription_id:number|null;subscription_status:string;state:string;received?:number|null;expected?:number|null;missing_count?:number|null;library_received?:number|null};
export type MediaRequest={id:number;user:string;media:Media;status:string;reason:string;rejection:string;auto_review?:{state:string;reason:string;checked_at:number}|null;tracking?:RequestTracking|null};
export type ApiOptions={signal?:AbortSignal};
export type QueryDomain='subscriptions'|'requests'|'tmdb'|'emby'|'processing'|'output'|'channels'|'jobs'|'re0'|'users'|'media';
export type RunOptions=boolean|{close?:boolean;domains?:QueryDomain[]};

export const DOMAIN_QUERY_KEYS:Record<QueryDomain,readonly string[]>={
 subscriptions:['subscriptions','overview','catalog-library-status','notifications'],
 requests:['requests','review-config','subscriptions','overview','notifications'],
 tmdb:['tmdb','overview','catalog-sources','catalog-feed'],
 emby:['emby','emby-accounts','emby-connection','library-views','library-items','catalog-library-status','overview','overview-insights'],
 processing:['processing-policy','processing-status','processing-records','processing-record','processing-history','manual-processing-tasks','overview','catalog-library-status','notifications'],
 output:['processing-policy','output-address','output-recovery','overview'],
 channels:['channels','collector-status','resources','jobs','overview','notifications'],
 jobs:['jobs','resources','overview','subscriptions','notifications'],
 re0:['re0','re0-status','jobs','overview','notifications'],
 users:['users','emby-accounts'],
 media:['subscriptions','requests','overview','catalog-library-status','notifications'],
};

let csrf='';
export function setCsrf(token:string){csrf=token;}
export async function api<T>(path:string,options:ApiOptions):Promise<T>;
export async function api<T>(path:string,method?:string,body?:unknown,options?:ApiOptions):Promise<T>;
export async function api<T>(path:string,methodOrOptions:string|ApiOptions='GET',body?:unknown,options?:ApiOptions):Promise<T>{
 const method=typeof methodOrOptions==='string'?methodOrOptions:'GET';
 const opts=typeof methodOrOptions==='object'&&methodOrOptions!==null?methodOrOptions:options;
 const response=await fetch('/api'+path,{
  method,
  credentials:'same-origin',
  signal:opts?.signal,
  headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(method==='GET'?{}:{'X-CSRF-Token':csrf})},
  body:body===undefined?undefined:JSON.stringify(body),
 });
 if(response.status===401&&!['/login','/setup'].includes(path))window.dispatchEvent(new Event('yingxu-session-expired'));
 if(!response.ok){const error=await response.json().catch(()=>({detail:'服务响应格式错误'}));throw new Error(typeof error.detail==='string'?error.detail:'输入格式不正确，请检查字段');}
 return response.json();
}
