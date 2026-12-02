import type {Subscription} from './api';
import {Link} from 'react-router-dom';
import {MediaPoster} from './SubscriptionPages';
import {StatusBadge} from './StatusBadge';

export type LatestMedia={emby_id:string;title:string;year:string;media_type:'movie'|'tv';poster_url:string};
export type PosterRecord={title:string;year:string;kind:'movie'|'tv';poster:string;embyId?:string;status:'active'|'paused'|'unknown'|'visible';detail?:string;progress?:string};
export const isEmbyId=(id:unknown):id is string=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(id);
export const tmdbPoster=(path:unknown)=>typeof path==='string'&&/^\/[\w.-]{1,120}\.(?:jpg|jpeg|png|webp)$/i.test(path)?path:'';

function statusText(sub:Subscription,admin:boolean){
 const c=sub.completion;
 if(sub.status==='paused')return '已暂停追踪。';
 switch(c?.state){
  case 'check_error': {
   // Storage may contain a legacy diagnostic with the title and exception
   // type. Use it only to select approved copy; never render the diagnostic.
   const detail=(c.message||'').replace(sub.media.title+'：','');
   const code=/[（(]([a-zA-Z_0-9]+)[）)]\s*$/.exec(detail)?.[1];
   if(code==='P115AuthenticationError')return '115 授权异常，订阅已保留。'+(admin?'请在经典设置重新授权 115。':'可请管理员检查 115 授权。');
   if(code==='PermissionError')return '核对时访问权限不足，订阅已保留。'+(admin?'请检查媒体库或存储的访问权限。':'可请管理员核对访问权限。');
   if(code==='tmdb_not_configured')return '影视资料服务尚未配置，订阅已保留。'+(admin?'请检查经典设置中的 TMDB 连接。':'可请管理员检查影视资料服务。');
   if(detail.startsWith('115未连接且未启用Emby库存核对'))return '尚未连接 115，也未启用 Emby 库存核对，订阅已保留。'+(admin?'请在经典设置检查馆藏来源。':'可请管理员检查馆藏连接。');
   if(/(?:超时|[（(]TimeoutError[）)]$)/.test(detail))return '入库核对超时，订阅已保留，稍后会再核对。';
   return '暂时未核实完结或入库情况，订阅已保留。'+(admin?'请检查馆藏来源和影视资料。':'如果持续异常，可请管理员检查。');
  }
  case 'checking':return '正在核对入库。';
  case 'quality_waiting':return '正在等待符合画质要求的版本。';
  case 'collecting':return typeof c.missing_count==='number'&&c.missing_count>0?'还有 '+c.missing_count+' 集待补齐。':'正在补齐剧集。';
  case 'completed':return '订阅已完成。';
  case 'tracking':
  case undefined:return sub.status==='active'?(sub.media.media_type==='tv'?'继续追踪更新。':'等待入库核对。'):'订阅状态待核对。';
  default:return '订阅进度待核对。';
 }
}

function progressText(sub:Subscription){
 const c=sub.completion;
 const count=(v:unknown): v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
 const received=count(c?.received)?c.received:undefined;
 const expected=count(c?.expected)&&c.expected>0?c.expected:undefined;
 const unit=sub.media.media_type==='tv'?'集':'部';
 if(received!==undefined)return '已核对 '+received+(expected!==undefined?' / '+expected:'')+' '+unit;
 if(expected!==undefined)return '预计 '+expected+' '+unit+'，入库数待核对';
 return '';
}

export function subscriptionRecords(items:Subscription[],admin:boolean):PosterRecord[]{
 return items.filter(x=>x.mine).map(sub=>({title:sub.media.title,year:sub.media.year,kind:sub.media.media_type,
  poster:tmdbPoster(sub.media.poster),status:sub.status==='active'||sub.status==='paused'?sub.status:'unknown',
  progress:progressText(sub),detail:statusText(sub,admin)}));
}

export function latestRecords(items:LatestMedia[]):PosterRecord[]{
 return items.filter(x=>isEmbyId(x.emby_id)).map(x=>({title:x.title,year:x.year,kind:x.media_type,embyId:x.emby_id,
  poster:x.poster_url==='/api/library/images/'+x.emby_id?x.poster_url:'',status:'visible'}));
}

const labels={active:'追踪中',paused:'已暂停',unknown:'待核对',visible:'Emby 可见'};
export function XiaoyingPosterRecords({items}:{items:PosterRecord[]}){
 if(!items.length)return <p>小映暂时没看到相关记录。</p>;
 return <div className="subscription-grid af-poster-grid" data-single={items.length===1}>{items.map((item,i)=><article className="subscription-card" key={item.embyId??i}>
  <div className="subscription-cover"><MediaPoster key={item.poster} media={item} src={item.embyId?item.poster:undefined} decorative/></div>
  <div className="subscription-card-body">
   <h3>{item.embyId?<Link className="subscription-title-link" to={'/library/'+encodeURIComponent(item.embyId)}>{item.title}</Link>:item.title}</h3>
   <small>{item.year&&item.year+' · '}{item.kind==='movie'?'电影':'剧集'}</small>
   <div className="af-poster-status"><StatusBadge status={item.status} label={labels[item.status]}/></div>
   {(item.progress||item.detail)&&<div className="subscription-progress">{item.progress&&<p>{item.progress}</p>}{item.detail&&<p>{item.detail}</p>}</div>}
  </div>
 </article>)}</div>;
}
