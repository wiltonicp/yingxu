import {ManualProcessingTasks} from './ManualProcessing';
import {useSearchParams} from 'react-router-dom';
import {JobDetail,jobReason,jobErrorLabels as errorLabels} from './JobDetail';
import {StatusBadge} from './StatusBadge';
export {ResourcesPage} from './ResourcePages';
import {Loading} from './Loading';
import {EmptyState,IosSwitch,useConfirm,useToast} from './themes/LiquidGlassPrimitives';
import {useEffect, useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {
 Activity,
 AlertTriangle,
 ArrowRight,
 CheckCircle2,
 Clock,
 Folder,
 Layers,
 ListChecks,
 Play,
 RefreshCw,
 RotateCcw,
 Search,
 ShieldCheck,
 X,
} from 'lucide-react';
import {api,type RunOptions} from './api';
import {DirectoryPicker} from './DirectoryPicker';

type Actions={busy:boolean;run:(work:()=>Promise<unknown>,options?:RunOptions)=>Promise<void>};
type Monitor={enabled:boolean;channels:string[];target_cid:string;target_path:string;poll_interval_seconds:number;auto_transfer:boolean;include_keywords:string[];exclude_keywords:string[]};
type Job={id:number;resource_id:number;title:string;kind:string;status:string;phase?:string;attempt:number;error_code:string;target_cid:string;created_at:number;updated_at:number;skipped_existing?:boolean};
type JobsSummary={total:number;active:number;failed:number;succeeded:number};
const statusLabels:Record<string,string>={queued:'等待执行',running:'执行中',retry_wait:'等待重试',blocked:'已受阻',failed:'执行失败',succeeded:'已完成',cancelled:'已取消'};
const phaseLabels:Record<string,string>={not_started:'待发起接收',receive_started:'已发起接收',verified:'已核对完成',existing_library:'媒体库已存在'};
const lines=(value:string)=>value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
function date(value:number){return new Date(value*1000).toLocaleString('zh-CN',{hour12:false});}
function relativeTime(value:number){
 if(!value)return '—';
 const diff=Math.max(0,Math.floor(Date.now()/1000)-value);
 if(diff<60)return '刚刚';
 if(diff<3600)return `${Math.floor(diff/60)} 分钟前`;
 if(diff<86400)return `${Math.floor(diff/3600)} 小时前`;
 if(diff<86400*7)return `${Math.floor(diff/86400)} 天前`;
 return new Date(value*1000).toLocaleDateString('zh-CN',{month:'2-digit',day:'2-digit'});
}
function kindLabel(kind:string){
 if(kind.startsWith('re0'))return 'RE0 转存';
 if(kind.startsWith('archive'))return '手动资源转存';
 return '订阅自动转存';
}

export function ChannelsPage({busy,run}:Actions){
 const showToast=useToast();
 const query=useQuery({queryKey:['channels'],queryFn:({signal})=>api<{config:Monitor;collector_status:string}>('/settings/channels',{signal})});
 const policy=useQuery({queryKey:['processing-policy'],queryFn:({signal})=>api<{scheduling:{incoming:{cid:string;path:string}[]}}>('/settings/processing-policy',{signal})});
 const [config,setConfig]=useState<Monitor|null>(null),[include,setInclude]=useState(''),[exclude,setExclude]=useState(''),[message,setMessage]=useState(''),[picking,setPicking]=useState(false),[isDirty,setIsDirty]=useState(false);
 useEffect(()=>{
  if(query.data&&!isDirty){
   setConfig(structuredClone(query.data.config));
   setInclude(query.data.config.include_keywords.join('\n'));
   setExclude(query.data.config.exclude_keywords.join('\n'));
  }
 },[query.data,isDirty]);
 const collector=useQuery({queryKey:['collector-status'],queryFn:({signal})=>api<{channels:{channel:string;status:string;cursor:string;error?:string}[];automatic_in_api:boolean;worker_error:string;stop_requested:boolean}>('/collector/status',{signal}),refetchInterval:q=>q.state.data?.automatic_in_api?5000:false});
 if(query.error)return <><h1>115 频道监控</h1><p className="error">{query.error.message}</p></>;
 if(!config)return <Loading label="正在加载频道配置…"/>;
 const markDirty=()=>{setIsDirty(true);setMessage('有未保存修改');};
 const incomingDirs=(policy.data?.scheduling.incoming||[]).filter(d=>d.cid);
 const savedEnabled=!!query.data?.config.enabled;
 const runOnceDisabled=busy||!savedEnabled;
 const startDisabled=busy||collector.isPending||!!collector.error||!savedEnabled||!!collector.data?.automatic_in_api;
 const disabledHint=!savedEnabled
  ?'请先开启「启用频道监控配置」并点击底部「保存监控配置」，之后才可执行采集或启动后台轮询。'
  :collector.data?.automatic_in_api
   ?'后台轮询已在运行中，如需停用请点击「停止监控」。'
   :collector.error
    ?'采集器状态读取异常，暂无法启动监控。'
    :'';
  return <>
   <div className="page-title"><div><h1>115 频道监控</h1><p className="subtitle">公开 TG 频道 → 全量资源留档 → 匹配订阅 → 转存队列。</p></div><span className="badge">公开预览采集 · 115 云端转存</span></div>
   <form className="channels-form" onSubmit={e=>{e.preventDefault();void run(async()=>{await api('/settings/channels','PUT',{...config,include_keywords:lines(include),exclude_keywords:lines(exclude)});setIsDirty(false);const msg='频道监控配置已保存，历史已确认资源已重新匹配。';setMessage(msg);showToast('频道监控配置已保存','success');},{domains:['channels']});}}>
    <section className="panel channels-control-bar" aria-label="运行控制与状态">
     <div className="channels-control-main">
      <div className="channels-control-info">
       <div className="channels-control-head">
        <h2>运行控制与状态</h2>
        <StatusBadge status={collector.isPending?'waiting':collector.error?'error':collector.data?.automatic_in_api?(collector.data.stop_requested?'stopping':'running'):'stopped'} label={collector.isPending?'读取状态中':collector.error?'状态读取失败':collector.data?.automatic_in_api?(collector.data.stop_requested?'正在停止':'后台轮询运行中'):'后台轮询未启动'}/>
       </div>
       <div className="channels-enable-toggle">
        <IosSwitch ariaLabel="启用频道监控配置" checked={config.enabled} onChange={next=>{setConfig({...config,enabled:next});markDirty();}}/>
        <div className="channels-enable-copy">
         <b>启用频道监控配置</b>
         <small>开启并保存后允许已确认且匹配订阅的资源入队；公开采集与 115 转存分开执行。</small>
        </div>
       </div>
      </div>
      <div className="collector-controls channels-control-actions">
       <button type="button" className="primary" disabled={runOnceDisabled} title={!savedEnabled?'请先开启并保存频道监控配置':undefined} onClick={()=>void run(async()=>{const result=await api<{channels:{channel:string;status:string;archived:number;error?:string}[]}>('/collector/run','POST');const summary=result.channels.map(x=>x.channel+'：'+({ok:'采集完成',catching_up:'历史补差中',waiting:'未到检查时间',busy:'已有采集任务',error:'采集失败',stopped:'已停止'}[x.status]||x.status)+(x.error?'（'+x.error+'）':'')).join('；')||'采集请求已完成';setMessage(summary);showToast(summary,'info');})}>采集一次</button>
       <button type="button" className="button-success" disabled={startDisabled} title={disabledHint||undefined} onClick={()=>void run(async()=>{await api('/collector/start','POST');setMessage('频道监控已启动。');showToast('频道后台轮询已启动','success');})}>启动监控</button>
       <button type="button" className="button-danger" disabled={busy||collector.isPending||!!collector.error||!collector.data?.automatic_in_api} title={!collector.data?.automatic_in_api?'后台轮询当前未运行':undefined} onClick={()=>void run(async()=>{await api('/collector/stop','POST');setMessage('已请求停止，当前只读请求结束后不再发起新请求。');showToast('已请求停止频道监控','info');})}>停止监控</button>
      </div>
     </div>
     {(disabledHint||collector.data?.worker_error||collector.error||(collector.data?.channels?.length||0)>0)&&<div className="channels-control-meta">
      {(collector.data?.channels?.length||0)>0&&<div className="channels-health-strip" aria-label="频道健康状态">
       <span className="channels-health-label">频道状态</span>
       <div className="channels-health-chips">
        {collector.data!.channels.map(x=><div className="channel-health-chip" key={x.channel}><code>{x.channel}</code><StatusBadge status={x.status} label={({ok:'正常',catching_up:'补差中',idle:'未检查',error:'异常',running:'采集中',waiting:'等待中',stopped:'已停止'} as Record<string,string>)[x.status]||x.status}/>{x.error&&<small title={x.error}>{x.error}</small>}</div>)}
       </div>
      </div>}
      {disabledHint&&<p className="muted channels-disabled-hint">{disabledHint}</p>}
      {collector.data?.worker_error&&<p className="error">{collector.data.worker_error}</p>}
      {collector.error&&<p className="error">{collector.error.message}</p>}
     </div>}
    </section>

    <div className="channels-grid">
     <section className="panel channels-list-panel">
      <div className="channels-panel-head">
       <div className="channels-panel-title">
        <h2>监控公开频道</h2>
        <span className="channels-count-pill">{config.channels.length} 个</span>
       </div>
       <button type="button" className="button-soft" onClick={()=>{setConfig({...config,channels:[...config.channels,'']});markDirty();}}>＋ 添加频道</button>
      </div>
      <div className="channels-field-list">
       {config.channels.map((channel,i)=><div className="channel-field-card" key={i}>
        <label htmlFor={`channel-url-${i}`}>公开频道 {i+1}</label>
        <div className="channel-field-row">
         <input id={`channel-url-${i}`} aria-label={'公开频道 '+(i+1)} value={channel} placeholder="https://t.me/channel_name 或 @用户名" onChange={e=>{setConfig({...config,channels:config.channels.map((v,n)=>n===i?e.target.value:v)});markDirty();}} required maxLength={100}/>
         <button type="button" className="danger" aria-label={'移除频道 '+(i+1)} onClick={()=>{setConfig({...config,channels:config.channels.filter((_,n)=>n!==i)});markDirty();}}>移除</button>
        </div>
       </div>)}
       {config.channels.length===0&&<div className="channels-empty-box"><p className="muted">暂无监控频道，点击右上角「添加频道」填入公开频道链接或 @用户名。</p></div>}
      </div>
      <p className="muted channels-panel-footnote">支持 <code>https://t.me/channel_name</code> 或 <code>@用户名</code>，仅只读采集公开预览消息，不触发 TG 账号登录。</p>
     </section>

     <section className="panel channels-settings-panel">
      <div className="channels-settings-block">
       <h2>转存目录与自动转存</h2>
       <div className="channels-cid-group">
        <label htmlFor="channels-target-cid">转存目标 CID</label>
        <div className="channels-cid-row">
         <input id="channels-target-cid" name="cid" aria-label="115 待整理目录CID" inputMode="numeric" value={config.target_cid} onChange={e=>{setConfig({...config,target_cid:e.target.value,target_path:''});markDirty();}} placeholder="115 目录 ID，根目录为 0" maxLength={40} required={config.enabled}/>
         <button type="button" className="button-soft" onClick={()=>setPicking(true)}>浏览 115 目录</button>
        </div>
        <small className="channels-field-help">{config.target_path?`当前目录：${config.target_path}`:'新接收的文件将保存到此目录；可从网盘浏览选择或手动填写 CID。'}</small>
       </div>
       {incomingDirs.length>0&&<div className="channel-incoming-reuse"><span className="muted">一键复用整理设置中的待整理目录</span><div className="channel-incoming-chips">{incomingDirs.map(dir=><button key={dir.cid} type="button" className={'filter-chip'+(config.target_cid===dir.cid?' selected':'')} onClick={()=>{setConfig({...config,target_cid:dir.cid,target_path:dir.path});markDirty();}}>{dir.path||('CID '+dir.cid)}{dir.path?` (${dir.cid})`:''}</button>)}</div></div>}
       <div className="switch-row channels-auto-transfer-row">
        <span><b>自动执行匹配订阅的 115 转存任务</b><small>开启并保存后会实际写入待整理目录；结果不明时阻塞，不重复接收、不覆盖同名文件。</small></span>
        <IosSwitch ariaLabel="自动执行匹配订阅的 115 转存任务" checked={config.auto_transfer} onChange={next=>{setConfig({...config,auto_transfer:next});markDirty();}}/>
       </div>
      </div>

      <div className="channels-panel-divider" aria-hidden="true"/>

      <div className="channels-settings-block">
       <h2>采集间隔与消息筛选</h2>
       <div className="channels-interval-field">
        <label htmlFor="channels-poll-interval">轮询间隔（秒）</label>
        <input id="channels-poll-interval" type="number" min={30} max={3600} value={config.poll_interval_seconds} onChange={e=>{setConfig({...config,poll_interval_seconds:Number(e.target.value)});markDirty();}}/>
        <small className="channels-field-help">默认 60 秒；点击「启动监控」后按此间隔循环检查，服务重启自动恢复。</small>
       </div>
       <div className="field-grid channels-keywords-grid">
        <label className="channels-keyword-field"><span>包含关键词</span><textarea value={include} onChange={e=>{setInclude(e.target.value);markDirty();}} placeholder="每行一个，留空不限"/><small>命中任意包含词即可，英文不区分大小写。</small></label>
        <label className="channels-keyword-field"><span>排除关键词</span><textarea value={exclude} onChange={e=>{setExclude(e.target.value);markDirty();}} placeholder="每行一个，命中任意词则不入队"/><small>排除优先；仅影响任务匹配，不删除资源档案。</small></label>
       </div>
      </div>
     </section>
    </div>

    <div className="save-bar channels-save-bar"><button className="primary" disabled={busy}>{busy?<Loading kind="compact" label="正在保存…"/>:'保存监控配置'}</button><span role="status">{message||(isDirty?'有未保存修改':'已同步服务器配置')}</span></div>
   </form>
   {picking&&<DirectoryPicker title="选择频道待整理目录" close={()=>setPicking(false)} onPick={dir=>{setConfig({...config,target_cid:dir.cid,target_path:dir.path});markDirty();}}/>}
  </>;
}

const jobStatusFilters=[
 ['all','全部'],
 ['active','进行中'],
 ['failed','受阻与失败'],
 ['succeeded','已完成'],
] as const;

export function JobsPage({busy,run}:Actions){
 const askConfirm=useConfirm(),showToast=useToast();
 const [params,setParams]=useSearchParams();
 const organizing=params.get('view')==='organize';
 const jobParam=params.get('job');
 const [page,setPage]=useState(0),[statusFilter,setStatusFilter]=useState<'all'|'active'|'failed'|'succeeded'>('all'),[draft,setDraft]=useState(''),[q,setQ]=useState(''),[message,setMessage]=useState(''),[detail,setDetail]=useState<number|null>(()=>{
  const parsed=jobParam?Number(jobParam):NaN;
  return Number.isInteger(parsed)&&parsed>0?parsed:null;
 });
 useEffect(()=>{
  if(!jobParam)return;
  const parsed=Number(jobParam);
  if(Number.isInteger(parsed)&&parsed>0)setDetail(parsed);
 },[jobParam]);
 function openDetail(id:number){
  setDetail(id);
  const next=new URLSearchParams(params);
  next.set('job',String(id));
  setParams(next,{replace:true});
 }
 function closeDetail(){
  setDetail(null);
  if(params.has('job')){
   const next=new URLSearchParams(params);
   next.delete('job');
   setParams(next,{replace:true});
  }
 }
 const query=useQuery({
  queryKey:['jobs',page,statusFilter,q],
  queryFn:({signal})=>api<{items:Job[];total:number;summary?:JobsSummary}>('/jobs?offset='+page*30+'&limit=30&status='+encodeURIComponent(statusFilter==='all'?'':statusFilter)+'&q='+encodeURIComponent(q),{signal}),
  enabled:!organizing,
  refetchInterval:state=>state.state.data?.items.some(j=>['queued','running','retry_wait'].includes(j.status))?5000:false,
 });
 const items=query.data?.items||[];
 const hasActiveJobs=items.some(j=>['queued','running','retry_wait'].includes(j.status))||(query.data?.summary?.active||0)>0;
 const summary:JobsSummary=query.data?.summary||{
  total:query.data?.total??0,
  active:items.filter(j=>['queued','running','retry_wait'].includes(j.status)).length,
  failed:items.filter(j=>['blocked','failed'].includes(j.status)).length,
  succeeded:items.filter(j=>j.status==='succeeded').length,
 };
 async function executeJob(x:Job){
  const ok=await askConfirm({
   title:`执行 115 转存（任务 #${x.id}）？`,
   description:`将实际接收《${x.title}》分享至 115 待整理目录 CID ${x.target_cid}，不覆盖现有同名文件。`,
   confirmLabel:'确认执行转存',
   tone:'warning',
  });
  if(!ok)return;
  await run(async()=>{
   const r=await api<{status:string;error_code?:string;skipped_existing?:boolean}>('/jobs/'+x.id+'/execute','POST');
   const msg=r.skipped_existing?'相同视频已在媒体库，未重复转存':r.status==='succeeded'?'转存已完成并核对，尚未执行整理与 STRM 生成':'转存未完成：'+(errorLabels[r.error_code||'']||r.error_code||r.status);
   setMessage(msg);
   showToast(msg,r.status==='succeeded'||r.skipped_existing?'success':'warning');
  },{domains:['jobs']});
 }
 async function retryWithOverride(x:Job){
  const ok=await askConfirm({
   title:`忽略季集/库存核对并继续转存（任务 #${x.id}）？`,
   description:`《${x.title}》当前因「${errorLabels[x.error_code]||jobReason(x.status,x.error_code)}」受阻。\n确认后将跳过未识别文件的季集拦截，重新排队转存：已能识别且 Emby 已有的集数仍会自动跳过，缺失集数及未识别文件会转存至待整理目录，后续可在整理记录中修正。`,
   confirmLabel:'忽略核对并转存',
   tone:'warning',
  });
  if(!ok)return;
  await run(async()=>{
   await api('/jobs/'+x.id+'/retry','POST',{override_inventory:true});
   setMessage(`任务 #${x.id} 已标记忽略库存核对并重新排队。`);
   showToast(`任务 #${x.id} 已忽略核对并重新排队`,'success');
  },{domains:['jobs']});
 }
 const statCards=[
  {key:'all' as const,label:'全部任务',count:summary.total,tone:'all',icon:Layers,pulse:false},
  {key:'active' as const,label:'进行中',count:summary.active,tone:'active',icon:Activity,pulse:summary.active>0},
  {key:'failed' as const,label:'受阻与失败',count:summary.failed,tone:'failed',icon:AlertTriangle,pulse:false},
  {key:'succeeded' as const,label:'已完成',count:summary.succeeded,tone:'succeeded',icon:CheckCircle2,pulse:false},
 ];
 return <div className="jobs-center-page">
  {detail!==null&&<JobDetail id={detail} close={closeDetail}/>}
  <div className="page-title jobs-page-head">
   <div>
    <h1>任务中心</h1>
    <p className="subtitle">统一查看 115 转存队列、单文件与批量后台整理进度</p>
   </div>
   {!organizing&&<div className="jobs-head-actions">
    {hasActiveJobs&&<span className="jobs-live-pill" role="status"><i className="jobs-pulse-dot" aria-hidden="true"/>5s 自动刷新</span>}
    <button type="button" className="button-soft jobs-refresh-btn" disabled={query.isFetching} onClick={()=>void query.refetch()}>
     <RefreshCw size={15} className={query.isFetching?'jobs-spin':''} aria-hidden="true"/>
     <span>刷新状态</span>
    </button>
   </div>}
  </div>
  <nav className="workspace-tabs task-center-tabs" aria-label="任务类型">
   <button type="button" className={!organizing?'active':''} aria-pressed={!organizing} onClick={()=>setParams({})}>115 转存</button>
   <button type="button" className={organizing?'active':''} aria-pressed={organizing} onClick={()=>setParams({view:'organize'})}>后台整理</button>
  </nav>
  {organizing?<ManualProcessingTasks center/>:<>
   <section className="jobs-stat-grid" role="group" aria-label="按任务状态概览筛选">
    {statCards.map(card=>{
     const Icon=card.icon;
     const selected=statusFilter===card.key;
     return <button
      key={card.key}
      type="button"
      className={`jobs-stat-card is-${card.tone}${selected?' is-selected':''}`}
      aria-pressed={selected}
      onClick={()=>{setStatusFilter(card.key);setPage(0);}}
     >
      <div className="jobs-stat-top">
       <span className="jobs-stat-icon" aria-hidden="true"><Icon size={17}/></span>
       <span className="jobs-stat-label">{card.label}</span>
       {card.pulse&&<span className="jobs-pulse-dot" aria-label="有活跃任务"/>}
      </div>
      <strong className="jobs-stat-value">{query.isPending&&!query.data?'—':card.count}</strong>
     </button>;
    })}
   </section>

   <section className="list-filter-panel jobs-filter-panel">
    <form className="record-search jobs-search-capsule" onSubmit={e=>{e.preventDefault();setQ(draft.trim());setPage(0);}}>
     <Search size={17} aria-hidden="true"/>
     <input aria-label="搜索任务" value={draft} maxLength={100} onChange={e=>setDraft(e.target.value)} placeholder="搜索片名、任务 ID、资源 ID 或目录 CID"/>
     {(draft||q)&&<button type="button" className="icon-button jobs-search-clear" aria-label="清空搜索" onClick={()=>{setDraft('');setQ('');setPage(0);}}><X size={15}/></button>}
     <button className="primary">搜索</button>
    </form>
    <div className="jobs-filter-bar">
     <div className="expanded-filter-row">
      <span className="expanded-filter-label">状态</span>
      <div className="expanded-filter-options" role="group" aria-label="任务状态筛选">
       {jobStatusFilters.map(([key,label])=><button key={key} type="button" className={'filter-chip'+(statusFilter===key?' selected':'')} aria-pressed={statusFilter===key} onClick={()=>{setStatusFilter(key);setPage(0);}}>{label}</button>)}
      </div>
     </div>
     {query.data&&<span className="jobs-result-count">共 {query.data.total} 条记录</span>}
    </div>
   </section>

   {query.error&&<p className="error" role="alert">{query.error.message}</p>}
   {query.isPending?<div className="table-loading-state"><Loading kind="compact" label="正在读取任务…"/></div>:query.error?null:items.length===0?<EmptyState icon={<ListChecks size={26}/>} title={statusFilter==='all'&&!q?'暂无转存任务':'没有符合条件的任务'} description={statusFilter==='all'&&!q?'只有已确认媒体且匹配有效订阅，或手动触发转存的资源才会进入队列。':'试试切换状态分段或清空关键词筛选。'} action={(statusFilter!=='all'||q)&&<button type="button" className="button-soft" onClick={()=>{setStatusFilter('all');setDraft('');setQ('');setPage(0);}}>查看全部任务</button>}/>:<div className="jobs-card-list" role="list" aria-label="转存任务列表">
    {items.map(x=>{
     const isActive=['queued','running','retry_wait'].includes(x.status);
     const isFailed=['blocked','failed'].includes(x.status);
     const isSuccess=x.status==='succeeded';
     const statusTone=x.skipped_existing?'skipped':isActive?'active':isFailed?'failed':isSuccess?'succeeded':'cancelled';
     const ts=x.updated_at||x.created_at;
     const reasonText=x.skipped_existing?'已有所需集数，未重复转存':errorLabels[x.error_code]||jobReason(x.status,x.error_code);
     const phaseText=x.phase?(phaseLabels[x.phase]||x.phase):'';
     return <article className={`job-card is-${statusTone}`} data-job-status={x.status} role="listitem" key={x.id}>
      <div className="job-card-main">
       <div className="job-card-head">
        <span className={`job-status-pill is-${statusTone}`}>
         {isActive&&<i className="jobs-pulse-dot" aria-hidden="true"/>}
         {x.skipped_existing?'已跳过':statusLabels[x.status]||x.status}
        </span>
        <h3 className="job-card-title" title={x.title}>{x.title}</h3>
        <span className="job-id-chip">#{x.id}</span>
        <span className="job-kind-chip">{kindLabel(x.kind)}</span>
       </div>
       <div className="job-card-summary">
        {phaseText&&<span className="job-phase-tag">{phaseText}</span>}
        <p className={'job-card-reason'+(isFailed?' is-error':'')}>{reasonText}</p>
       </div>
       <div className="job-card-meta">
        <span><Folder size={13} aria-hidden="true"/>目录 <code>{x.target_cid}</code></span>
        <span>资源 #{x.resource_id}</span>
        <span>尝试 {x.attempt} 次</span>
        <time dateTime={new Date(ts*1000).toISOString()} title={date(ts)}>
         <Clock size={13} aria-hidden="true"/>
         {relativeTime(ts)}
        </time>
       </div>
      </div>
      <div className="job-card-actions">
       {x.status==='queued'&&<button type="button" className="button-success job-action-btn" disabled={busy} onClick={()=>void executeJob(x)}><Play size={13} aria-hidden="true"/><span>执行转存</span></button>}
       {x.error_code==='result_unknown'&&<button type="button" className="button-soft job-action-btn" disabled={busy} onClick={()=>void run(async()=>{const r=await api<{verified:boolean;status:string;not_started?:boolean}>('/jobs/'+x.id+'/reconcile','POST');const msg=r.verified?'已只读核对到接收结果，没有重复转存':r.not_started?'确认未发起接收，已重新排队':'尚未核对完成，保持阻塞';setMessage(msg);showToast(msg,'info');})}><ShieldCheck size={14} aria-hidden="true"/><span>只读核对</span></button>}
       {isFailed&&['episode_identity_missing','mixed_existing_media','content_identity_conflict'].includes(x.error_code)&&<button type="button" className="button-soft job-action-btn" disabled={busy} onClick={()=>void retryWithOverride(x)}><Play size={13} aria-hidden="true"/><span>忽略核对并转存</span></button>}
       {isFailed&&x.error_code!=='result_unknown'&&x.attempt<5&&<button type="button" className="button-soft job-action-btn" disabled={busy} onClick={()=>void run(async()=>{await api('/jobs/'+x.id+'/retry','POST');setMessage('已重新排队，未执行转存。');showToast(`任务 #${x.id} 已重新排队`,'success');})}><RotateCcw size={13} aria-hidden="true"/><span>重新排队</span></button>}
       <button type="button" className="job-detail-pill" onClick={()=>openDetail(x.id)}><span>查看详情</span><ArrowRight size={14} aria-hidden="true"/></button>
      </div>
     </article>;
    })}
   </div>}
   {message&&<p role="status" className="muted jobs-status-note">{message}</p>}
   {query.data&&query.data.total>30&&!query.isPending&&<div className="pagination"><button type="button" disabled={page===0} onClick={()=>setPage(p=>p-1)}>上一页</button><span>第 {page+1} 页 · 共 {query.data.total} 条</span><button type="button" disabled={!query.data||(page+1)*30>=query.data.total} onClick={()=>setPage(p=>p+1)}>下一页</button></div>}
  </>}
 </div>;
}
