import {useState} from 'react';
import {OverviewInsights} from './OverviewInsights';
import './OverviewDashboard.css';
import {ManualProcessingTasks} from './ManualProcessing';
import {Link} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {ArrowRight,List,CheckCheck,Archive,Bookmark,CloudDownload,ScanSearch,LibraryBig,RefreshCw,Search,Film,SlidersHorizontal,Plug,ScrollText,FileVideo,ChevronDown,ChevronUp} from 'lucide-react';
import {api,visibleRequests,type Media,type Subscription,type MediaRequest} from './api';
import {Loading} from './Loading';
import {MediaCard} from './MediaCard';
type Overview={
 counts:{resources:number;subscriptions:number;queued:number;attention:number;completed:number;pending_requests:number};
 recent_source?:'local'|'emby';
 emby_error?:string;
 poster_warning?:string;
 recent:(Media&{file_id?:string;emby_id?:string;external_url?:string|null;poster_url?:string;score?:number|null;completed_at:number})[];
 jobs:{id:number;title:string;status:string;updated_at:number}[];
 runtime:{collector_running:boolean;configured_channels:number;transfer_status:string;organizer_running:boolean;scheduler_status:string;subscription_lifecycle_running?:boolean;subscription_lifecycle_error?:string};
 connections:{drive115_session_saved:boolean;tmdb_configured:boolean;tmdb_last_check?:{ok:boolean};processing_configured?:boolean;emby_configured?:boolean;re0_configured?:boolean;ai_configured?:boolean;ai_enabled?:boolean};
};
const statuses:Record<string,string>={queued:'等待转存',running:'正在转存',succeeded:'转存已核对',blocked:'待处理',failed:'执行失败',cancelled:'已取消',retry_wait:'等待重试'};
const transferRuntimeLabels:Record<string,string>={waiting_check:'等待核对',checking:'正在核对',waiting_session:'请重新授权 115',busy:'等待网盘空闲',waiting_precondition:'等待执行条件',retry_wait:'等待自动重试',receiving:'正在转存',blocked:'待处理',succeeded:'已转存',idle:'空闲待命',running:'执行中',disabled:'未启用',error:'运行异常',waiting:'等待中'};
const schedulerRuntimeLabels:Record<string,string>={idle:'定时待命',running:'整理中',disabled:'未开启定时',stopped:'已停止',blocked_tmdb:'TMDB 未就绪',error:'调度异常'};
type DashboardMetric=readonly [string,number|string,string,typeof Archive,string];
function DashboardMetrics({metrics}:{metrics:readonly DashboardMetric[]}){
 return <section className="dashboard-metrics" aria-label="进度统计">{metrics.map(([label,count,to,Icon,tone])=>
  <Link className={'dashboard-metric dashboard-metric--'+tone} to={to} key={label}>
   <span className="dashboard-metric-icon"><Icon size={24} aria-hidden="true"/></span>
   <span className="dashboard-metric-copy"><strong>{count}</strong><span>{label}</span></span>
  </Link>
 )}</section>;
}
export function OverviewPage(){
 const query=useQuery({queryKey:['overview'],queryFn:({signal})=>api<Overview>('/overview',{signal}),refetchInterval:15000});
 const [runtimeOpen,setRuntimeOpen]=useState(false);
 const data=query.data;
 const automationActive=!!data&&(data.runtime.collector_running||data.runtime.organizer_running||!['disabled','error'].includes(data.runtime.transfer_status)||!['disabled','error','stopped','blocked_tmdb'].includes(data.runtime.scheduler_status));
 const metrics=data?([
  ['资源归档',data.counts.resources,'/resources',Archive,'archive'],
  ['订阅追踪',data.counts.subscriptions,'/subscriptions',Bookmark,'subscription'],
  ['等待转存',data.counts.queued,'/jobs?status=active',CloudDownload,'transfer'],
  ['待我处理',data.counts.attention,'/jobs?status=failed',ScanSearch,'attention'],
 ] as const):[];
 const subsystems=data?[
  {name:'频道采集器',active:data.runtime.collector_running,state:data.runtime.collector_running?`运行中 · ${data.runtime.configured_channels} 个频道`:`未启动 · ${data.runtime.configured_channels} 个频道`,to:'/channels',action:'频道监控'},
  {name:'转存队列',active:!['disabled','error'].includes(data.runtime.transfer_status),state:transferRuntimeLabels[data.runtime.transfer_status]||data.runtime.transfer_status,to:'/jobs',action:'任务中心'},
  {name:'定时整理',active:data.runtime.organizer_running||!['disabled','error','stopped','blocked_tmdb'].includes(data.runtime.scheduler_status),state:data.runtime.organizer_running?'正在整理中':(schedulerRuntimeLabels[data.runtime.scheduler_status]||data.runtime.scheduler_status),to:'/processing',action:'整理设置'},
  {name:'订阅核对',active:Boolean(data.runtime.subscription_lifecycle_running&&!data.runtime.subscription_lifecycle_error),state:data.runtime.subscription_lifecycle_error?'核对异常':data.runtime.subscription_lifecycle_running?'后台核对运行中':'未启动',to:'/subscriptions',action:'订阅管理'},
 ]:[];
 return <div className="overview-dashboard admin-overview-dashboard">
  <section className="overview-command" aria-labelledby="dashboard-title">
   <div className="overview-command-title">
    <h1 id="dashboard-title">影视工作台</h1>
    <button type="button" className="dashboard-runtime dashboard-runtime-trigger" aria-expanded={runtimeOpen} disabled={!data} onClick={()=>setRuntimeOpen(v=>!v)}>
     <i data-running={automationActive}/>
     <span>{!data?'正在读取':automationActive?'自动化运行中':'自动化已暂停'}</span>
     {data&&(runtimeOpen?<ChevronUp size={13} aria-hidden="true"/>:<ChevronDown size={13} aria-hidden="true"/>)}
    </button>
   </div>
   <div className="overview-command-actions">
    <Link className="button-link button-soft" to="/discover"><Search size={16}/>发现影视</Link>
    <button type="button" className="icon-button overview-refresh" aria-label="刷新总览" title="刷新总览" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw size={18}/></button>
   </div>
  </section>
  {runtimeOpen&&data&&<section className="panel overview-runtime-summary" aria-label="自动化子系统状态">
   <div className="overview-runtime-grid">{subsystems.map(sub=><div className="runtime-subsystem" key={sub.name}>
    <div className="runtime-subsystem-head"><i data-running={sub.active}/><b>{sub.name}</b></div>
    <small>{sub.state}</small>
    <Link className="text-link" to={sub.to}>{sub.action} <ArrowRight size={12}/></Link>
   </div>)}</div>
  </section>}
  {query.error&&<p className="error">{query.error.message}</p>}
  {query.isPending?<Loading count={4} label="正在读取工作空间…"/>:data&&<>
   <DashboardMetrics metrics={metrics}/>
   {data.counts.pending_requests>0&&<div className="overview-review"><CheckCheck size={21}/><div><b>{data.counts.pending_requests} 项订阅待审核</b></div><Link className="button-link" to="/requests">查看审核</Link></div>}
   <div className="overview-module-grid">
   <OverviewInsights/>
   <section className="panel overview-recent-module"><div className="overview-module-head"><h2><span className="overview-module-icon tone-violet"><Film size={18} aria-hidden="true"/></span>最近入库</h2><Link className="text-link" to="/library">媒体库 <ArrowRight size={14}/></Link></div>{data.emby_error&&<p className="error">{data.emby_error}</p>}{data.poster_warning&&<p className="muted">{data.poster_warning}</p>}{data.recent.length?<div className="overview-recent-strip">{data.recent.map(film=><MediaCard key={film.emby_id||film.file_id} film={film} to={!film.tmdb_id&&film.emby_id?'/library/'+film.emby_id:undefined}/>)}</div>:<div className="panel empty dashboard-library-empty"><span className="dashboard-metric-icon"><LibraryBig size={22}/></span><strong>暂无最近入库</strong><p>{data.recent_source==='emby'?'Emby暂无最近入库影视。':'暂无已完成的入库记录；可连接Emby展示现有媒体。'}</p><Link className="text-link" to="/settings/emby">配置Emby →</Link></div>}</section>
 <section className="panel overview-queue"><div className="overview-module-head"><h2><span className="overview-module-icon tone-sky"><List size={18} aria-hidden="true"/></span>活动队列</h2><Link className="text-link" to="/jobs">全部任务 <ArrowRight size={14}/></Link></div><div className="overview-queue-body"><ManualProcessingTasks showSummary/>{data.jobs.length?data.jobs.map(job=><div className="overview-job" key={job.id}><div><b>{job.title}</b><small>任务 #{job.id} · {new Date(job.updated_at*1000).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}</small></div><span className="badge">{statuses[job.status]||job.status}</span></div>):<p className="overview-queue-empty"><CheckCheck size={16} aria-hidden="true"/>暂无转存任务</p>}</div></section>
   <nav className="overview-shortcuts" aria-label="常用操作">
    {([['整理设置','/processing',SlidersHorizontal,'violet'],['STRM 输出','/processing/output',FileVideo,'mint'],['连接设置','/settings',Plug,'sky'],['日志中心','/logs',ScrollText,'amber']] as const).map(([label,to,Icon,tone])=>
     <Link key={to} to={to}><span className={'overview-module-icon tone-'+tone}><Icon size={17} aria-hidden="true"/></span><b>{label}</b><ArrowRight size={15} aria-hidden="true"/></Link>)}
   </nav>
 </div></>}

 </div>;
}


export function PersonalOverviewPage(){
 const subs=useQuery({queryKey:['subscriptions'],queryFn:({signal})=>api<Subscription[]>('/subscriptions',{signal})});
 const requests=useQuery({queryKey:['requests'],queryFn:({signal})=>api<MediaRequest[]>('/requests',{signal}),select:visibleRequests});
 const recent=useQuery({queryKey:['my-library-latest'],queryFn:({signal})=>api<{items:(Media&{emby_id:string;external_url?:string;poster_url?:string;score?:number})[]}>('/library/latest',{signal}),retry:false});
 return <div className="overview-dashboard personal-dashboard">
  <section className="overview-command" aria-labelledby="personal-dashboard-title">
   <div className="overview-command-title"><h1 id="personal-dashboard-title">我的影视工作台</h1></div>
   <div className="overview-command-actions"><Link className="button-link button-soft" to="/discover"><Search size={16}/>发现影视</Link></div>
  </section>
  <DashboardMetrics metrics={[
   ['我的订阅',subs.data?.length??'—','/subscriptions',Bookmark,'subscription'],
   ['等待审核',requests.data?.filter(x=>x.status==='pending').length??'—','/requests',ScanSearch,'attention'],
   ['已通过申请',requests.data?.filter(x=>x.status==='approved').length??'—','/requests',CheckCheck,'library'],
  ]}/>
  {(subs.error||requests.error)&&<p className="error">{(subs.error||requests.error)?.message}</p>}
  <section className="panel personal-overview-module"><div className="overview-module-head"><h2><span className="overview-module-icon tone-violet"><Bookmark size={18} aria-hidden="true"/></span>我的订阅</h2><Link className="text-link" to="/subscriptions">管理订阅 →</Link></div>
   {subs.isPending?<Loading kind="posters" count={4}/>:subs.data?.length?<div className="personal-overview-rail">{subs.data.slice(0,8).map(x=><MediaCard key={x.id} film={{...x.media,subscribed:true}}/>)}</div>:!subs.error&&<div className="panel empty dashboard-library-empty"><span className="dashboard-metric-icon"><Bookmark size={22}/></span><strong>还没有订阅</strong><Link className="text-link" to="/discover">发现影视 →</Link></div>}
  </section>
  <section className="panel personal-overview-module"><div className="overview-module-head"><h2><span className="overview-module-icon tone-mint"><LibraryBig size={18} aria-hidden="true"/></span>媒体库最近更新</h2><Link className="text-link" to="/library">查看媒体库 →</Link></div>
   {recent.isPending?<Loading kind="posters" count={4}/>:recent.error?<p className="notice">{recent.error.message}</p>:recent.data?.items.length?<div className="personal-overview-rail personal-overview-latest">{recent.data.items.map(x=><MediaCard key={x.emby_id} film={x} hideOwnedBadge openInside to={"/library/"+encodeURIComponent(x.emby_id)}/>)}</div>:<div className="panel empty dashboard-library-empty"><span className="dashboard-metric-icon"><LibraryBig size={22}/></span><strong>你的媒体库暂无影视</strong></div>}
  </section>
 </div>;
}
