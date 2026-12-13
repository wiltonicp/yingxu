export type User={id:number;username:string;role:'admin'|'user';enabled:boolean};
export type Media={media_type:'movie'|'tv';tmdb_id:string;title:string;year:string;poster:string};
export type ScheduleState='upcoming_silent'|'waiting_air'|'airing_today'|'missing_aired'|'ended'|'tracking';
export type SubscriptionSchedule={silent:boolean;state:ScheduleState;label:string;reason:string;next_air_date:string|null;next_season_number:number|null;next_episode_number:number|null;next_episode_name:string|null;air_time:string|null;air_weekday:number|null;air_weekday_label:string|null;aired_episode_count:number|null;release_date:string|null;days_until:number|null;wake_at:number|null;wake_at_iso:string|null};
export type Subscription={scope_label?:string;id:number;status:string;quality:string;completion?:{state:string;message?:string;received?:number;library_received?:number;expected?:number|null;is_ended?:boolean;missing_count?:number;missing_episodes?:string[]};schedule?:SubscriptionSchedule;local_lookup?:{matched_resources:number;queued_jobs:number;completed_jobs:number;waiting_for_new_resources:boolean};media:Media;followers:number;mine:boolean};
export type CalendarItem={subscription_id:number;media_id:number;tmdb_id:string;media_type:'movie'|'tv';title:string;year:string;poster:string;quality:string;status:string;followers:number;received:number|null;library_received:number|null;aired_episode_count:number|null;total_episodes:number|null;missing_count:number;is_ended:boolean;next_air_date:string|null;next_season_number:number|null;next_episode_number:number|null;next_episode_name:string|null;air_date?:string|null;season_number?:number|null;episode_number?:number|null;episode_numbers?:number[];episode_code?:string|null;episode_short?:string|null;episode_name?:string|null;episode_count_on_day?:number;is_projected?:boolean;air_time:string|null;air_weekday:number|null;air_weekday_label:string|null;release_date:string|null;days_until:number|null;schedule_state:ScheduleState;schedule_label:string;silent:boolean;reason:string;wake_at:number|null;wake_at_iso:string|null};
export type CalendarWeekDay={date:string;weekday:number;weekday_label:string;short_date:string;day_num:number;is_today:boolean;is_past:boolean;items:CalendarItem[]};
export type CalendarDay={date:string;weekday:number;weekday_label:string;relative_label:string;short_date:string;month_day_label:string;day_num:number;offset:number;is_today:boolean;is_yesterday:boolean;is_past:boolean;total_count:number;tv_count:number;movie_count:number;items:CalendarItem[]};
export type SubscriptionCalendar={today:string;today_weekday:number;today_weekday_label:string;week_start:string;week_end:string;window_start?:string;window_end?:string;summary:{today_count:number;silent_count:number;upcoming_movies_count:number;active_tv_count:number;missing_aired_count:number;window_days?:number;window_scheduled_titles?:number;window_tv_titles?:number;window_movie_titles?:number;far_upcoming_movies_count?:number;unscheduled_count?:number};days?:CalendarDay[];today_tv:CalendarItem[];week_days:CalendarWeekDay[];later_tv:CalendarItem[];beyond_window_tv?:CalendarItem[];unscheduled_tv:CalendarItem[];unscheduled?:CalendarItem[];upcoming_movies:CalendarItem[];far_upcoming_movies?:CalendarItem[];items:CalendarItem[]};
export type RequestTracking={subscription_id:number|null;subscription_status:string;state:string;received?:number|null;expected?:number|null;missing_count?:number|null;library_received?:number|null};
export type MediaRequest={id:number;user:string;media:Media;status:string;reason:string;rejection:string;auto_review?:{state:string;reason:string;checked_at:number}|null;tracking?:RequestTracking|null};
export function visibleRequests(requests:MediaRequest[]){
 return requests.filter(({tracking})=>tracking?.subscription_status!=='completed'&&tracking?.state!=='completed');
}
export type ApiOptions={signal?:AbortSignal};
export type QueryDomain='subscriptions'|'requests'|'tmdb'|'emby'|'processing'|'output'|'channels'|'jobs'|'re0'|'users'|'media';
export type RunOptions=boolean|{close?:boolean;domains?:QueryDomain[]};

export const DOMAIN_QUERY_KEYS:Record<QueryDomain,readonly string[]>={
 subscriptions:['subscriptions','subscription-calendar','overview','catalog-library-status','notifications'],
 requests:['pending-count','requests','review-config','subscriptions','subscription-calendar','overview','notifications'],
 tmdb:['tmdb','overview','catalog-sources','catalog-feed'],
 emby:['emby','emby-accounts','emby-connection','library-views','library-items','catalog-library-status','overview','overview-insights'],
 processing:['processing-policy','processing-status','processing-records','processing-record','processing-history','manual-processing-tasks','task-center','overview','catalog-library-status','notifications'],
 output:['processing-policy','output-address','output-recovery','overview'],
 channels:['channels','collector-status','resources','jobs','task-center','overview','notifications'],
 jobs:['processing-records','jobs','task-center','resources','overview','subscriptions','subscription-calendar','notifications'],
 re0:['processing-records','re0','re0-status','jobs','task-center','overview','notifications'],
 users:['users','emby-accounts'],
 media:['subscriptions','subscription-calendar','requests','overview','catalog-library-status','notifications'],
};

// confirm: server marked the refusal as overridable by an explicit second confirmation.
export class ApiError extends Error{constructor(message:string,public status:number,public confirm:string){super(message);this.name='ApiError';}}
const services:[RegExp,string][]=[
 [/^\/re0/,'RE0'],[/^\/(?:ai-|(?:settings\/)?plugins\/ai)/,'AI 服务'],[/^\/(?:settings\/tmdb|catalog|discover)/,'影视数据'],
 [/^\/(?:settings\/emby|library|emby)/,'Emby'],[/^\/(?:integrations\/115|jobs)/,'115 转存'],
 [/^\/(?:output|processing\/output)/,'STRM 输出'],[/^\/processing/,'媒体整理'],
 [/^\/(?:system\/backup|backup)/,'数据备份'],[/^\/(?:system\/update|updates)/,'系统更新'],
];
export function apiMessage(path:string,method:string,status:number,detail?:unknown,retry?:string|null){
 const title=services.find(([pattern])=>pattern.test(path))?.[1]||'映序';
 const safeRead=method==='GET'||path.endsWith('/test')||path.endsWith('-check');
 const hint=safeRead?'请检查网络及服务状态后刷新。':'操作结果尚未确认，请先核对当前状态，避免重复提交。';
 if(status===422&&typeof detail==='string'&&/^(Input should|Field required|String should|Value error|Extra inputs|JSON decode)/i.test(detail)){
  return '输入内容不符合要求，请检查必填项、格式和取值范围。';
 }
 if(typeof detail==='string'&&detail.trim()&&!['Internal Server Error','Bad Gateway','Service Unavailable','Gateway Timeout','Not Found'].includes(detail)){
  return detail;
 }
 if(status===401)return '登录已过期，请重新登录。';
 if(status===403)return '当前账号没有操作权限，或会话已变化，请刷新页面后核对。';
 if(status===404)return title+'未找到对应内容，请刷新并确认服务版本。';
 if(status===429)return retry&&/^\d+$/.test(retry)?'请求过于频繁，请在 '+retry+' 秒后重试。':'请求过于频繁，请稍后重试。';
 if(status===422)return '提交的内容不符合要求，请检查必填项和输入格式。';
 const issue=status===0?'连接中断':status===504?'响应超时':status===200?'返回的数据格式异常':'请求失败（HTTP '+status+'）';
 return title+issue+'。'+hint;
}
let csrf='';
export function setCsrf(token:string){csrf=token;}
export async function api<T>(path:string,options:ApiOptions):Promise<T>;
export async function api<T>(path:string,method?:string,body?:unknown,options?:ApiOptions):Promise<T>;
export async function api<T>(path:string,methodOrOptions:string|ApiOptions='GET',body?:unknown,options?:ApiOptions):Promise<T>{
 const method=typeof methodOrOptions==='string'?methodOrOptions:'GET';
 const opts=typeof methodOrOptions==='object'&&methodOrOptions!==null?methodOrOptions:options;
 const payload=body===undefined?undefined:JSON.stringify(body);
 let response:Response;
 try{response=await fetch('/api'+path,{
  method,
  credentials:'same-origin',
  signal:opts?.signal,
  headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(method==='GET'?{}:{'X-CSRF-Token':csrf})},
  body:payload,
 });}catch(error){
  if(opts?.signal?.aborted||(error instanceof Error&&error.name==='AbortError'))throw error;
  throw new ApiError(apiMessage(path,method,0),0,'');
 }
 if(response.status===401&&!['/login','/setup'].includes(path))window.dispatchEvent(new Event('yingxu-session-expired'));
 const confirm=response.headers.get('X-Yingxu-Confirm')||'';
 let data;
 try{data=await response.json();}catch(error){
  if(opts?.signal?.aborted||(error instanceof Error&&error.name==='AbortError'))throw error;
  throw new ApiError(apiMessage(path,method,response.ok?200:response.status),response.status,confirm);
 }
 if(!response.ok)throw new ApiError(apiMessage(path,method,response.status,data?.detail,response.headers.get('Retry-After')),response.status,confirm);
 return data;
}

