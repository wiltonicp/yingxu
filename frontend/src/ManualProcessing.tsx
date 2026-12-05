import {useEffect,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {
 Activity,
 AlertTriangle,
 ArrowRight,
 CheckCircle2,
 ChevronDown,
 ChevronUp,
 Clock,
 FileVideo,
 Layers,
 ListChecks,
 LoaderCircle,
 RefreshCw,
} from 'lucide-react';
import {api} from './api';
import {Loading} from './Loading';
import {EmptyState} from './themes/LiquidGlassPrimitives';
import {processingSteps,processingErrors} from './processingLabels';

export type ManualTask={id:string;kind:string;status:string;created_at:number;file_ids:string[];error_message?:string;error_code?:string;progress:{finished:number;total:number;files?:Record<string,{status:string;error_code?:string}>;filename?:string;step?:string};result?:{status:string;files?:{file_id:string;status:string;error_code?:string}[]}};
export async function submitProcessing(payload:{kind:'batch'|'retry'|'scan'|'resume';file_id?:string;ticket?:string}){
 const task=await api<ManualTask>('/processing/tasks','POST',{...payload,request_id:Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')});
 window.dispatchEvent(new CustomEvent('manual-processing-submitted',{detail:task.id}));return task;
}
const labels:Record<string,string>={queued:'排队中',running:'后台执行中',completed:'已完成',stopped:'已停止',failed:'执行失败',interrupted:'执行中断',succeeded:'已完成',skipped:'已跳过',replaced:'已替换',blocked:'待核对',not_executed:'未执行'};
const kinds:Record<string,string>={retry:'单文件整理',batch:'批量整理',scan:'扫描整理',resume:'继续原任务'};
const active=(task:ManualTask)=>['queued','running'].includes(task.status);
const attention=(task:ManualTask)=>['failed','stopped','interrupted'].includes(task.status);
const succeeded=(task:ManualTask)=>['completed','succeeded'].includes(task.status);

function formatRelative(ts:number){
 if(!ts)return '—';
 const diff=Math.max(0,Math.floor(Date.now()/1000)-ts);
 if(diff<60)return '刚刚';
 if(diff<3600)return `${Math.floor(diff/60)} 分钟前`;
 if(diff<86400)return `${Math.floor(diff/3600)} 小时前`;
 if(diff<86400*7)return `${Math.floor(diff/86400)} 天前`;
 return new Date(ts*1000).toLocaleDateString('zh-CN',{month:'2-digit',day:'2-digit'});
}

export function ManualProcessingTasks({center=false,showSummary=false}:{center?:boolean;showSummary?:boolean}){
 const cache=useQueryClient();
 const [filter,setFilter]=useState<'all'|'active'|'failed'|'succeeded'>('all');
 const [selected,setSelected]=useState('');
 const [collapsed,setCollapsed]=useState(false);
 const q=useQuery({
  queryKey:['manual-processing-tasks'],
  queryFn:({signal})=>api<{items:ManualTask[];worker_error?:string}>('/processing/tasks',{signal}),
  enabled:center||showSummary,
  refetchInterval:query=>query.state.data?.items.some(active)?2000:center?15000:30000,
  refetchIntervalInBackground:false,
 });
 useEffect(()=>{
  const listener=(event:Event)=>{
   if(center){setSelected((event as CustomEvent<string>).detail);setFilter('all');}
   else setCollapsed(false);
   void cache.invalidateQueries({queryKey:['manual-processing-tasks']});
  };
  window.addEventListener('manual-processing-submitted',listener);
  return()=>window.removeEventListener('manual-processing-submitted',listener);
 },[cache,center]);
 const terminalKey=q.data?.items.filter(x=>!active(x)).map(x=>x.id+':'+x.status).join('|')||'';
 useEffect(()=>{if(terminalKey&&!center){for(const key of ['processing-records','processing-record','processing-history','processing-status','subscriptions'])void cache.invalidateQueries({queryKey:[key]});}},[terminalKey,cache,center]);
 const rows=q.data?.items||[],running=rows.filter(active),issues=rows.filter(attention),done=rows.filter(succeeded);
 const error=q.error?.message||q.data?.worker_error;
 if(!center){
  if(!showSummary||(!running.length&&!issues.length&&!error))return null;
  const primary=running[0]||issues[0];
  const finished=primary?.progress?.finished??0;
  const total=primary?.progress?.total||primary?.file_ids?.length||0;
  const pct=total>0?Math.min(100,Math.round(finished/total*100)):null;
  const currentFile=primary?.progress?.filename||'';
  const currentStep=primary?.progress?.step?(processingSteps[primary.progress.step]||primary.progress.step):'';
  const isError=Boolean(error||(issues.length&&!running.length));
  return <section className={'task-shortcut task-progress-capsule'+(collapsed?' is-collapsed':'')+(isError?' is-attention':'')} role="status" aria-live="polite">
   <div className="task-capsule-head">
    <span className="task-capsule-icon" aria-hidden="true">{running.length?<LoaderCircle size={16} className="task-capsule-spin"/>:<AlertTriangle size={16}/>}</span>
    <div className="task-capsule-summary">
     <strong>{error?'后台整理状态异常':running.length?`${kinds[primary.kind]||'后台整理'}进行中${pct!==null?' · '+pct+'%':''}`:`有 ${issues.length} 项整理任务待查看`}</strong>
     {!collapsed&&<small>
      {error?error:running.length?<>
       {total>0?`已处理 ${finished} / ${total} 个文件`:`${running.length} 项运行或排队`}
       {currentFile?` · ${currentFile}`:''}
       {currentStep?`（${currentStep}）`:''}
       {issues.length>0?` · 另有 ${issues.length} 项异常`:''}
      </>:primary?.error_message||`${kinds[primary.kind]||'整理任务'} · ${labels[primary.status]||primary.status}`}
     </small>}
    </div>
    <div className="task-capsule-actions">
     <Link className="task-capsule-link" to="/jobs?view=organize">查看任务中心 <ArrowRight size={13} aria-hidden="true"/></Link>
     <button type="button" className="icon-button task-capsule-toggle" aria-expanded={!collapsed} aria-label={collapsed?'展开整理进度详情':'收起整理进度详情'} onClick={()=>setCollapsed(v=>!v)}>{collapsed?<ChevronDown size={15}/>:<ChevronUp size={15}/>}</button>
    </div>
   </div>
   {!collapsed&&running.length>0&&pct!==null&&<div className="task-capsule-bar" aria-hidden="true"><span style={{width:pct+'%'}}/></div>}
  </section>;
 }

 const visible=filter==='all'?rows:filter==='active'?running:filter==='failed'?issues:done;
 const statCards=[
  {key:'all' as const,label:'全部整理',count:rows.length,tone:'all',icon:Layers,pulse:false},
  {key:'active' as const,label:'进行中',count:running.length,tone:'active',icon:Activity,pulse:running.length>0},
  {key:'failed' as const,label:'受阻与异常',count:issues.length,tone:'failed',icon:AlertTriangle,pulse:false},
  {key:'succeeded' as const,label:'已完成',count:done.length,tone:'succeeded',icon:CheckCircle2,pulse:false},
 ];

 return <div className="manual-tasks-center" aria-label="整理任务">
  <section className="jobs-stat-grid" role="group" aria-label="按整理状态概览筛选">
   {statCards.map(card=>{
    const Icon=card.icon;
    const isSelected=filter===card.key;
    return <button
     key={card.key}
     type="button"
     className={`jobs-stat-card is-${card.tone}${isSelected?' is-selected':''}`}
     aria-pressed={isSelected}
     onClick={()=>setFilter(card.key)}
    >
     <div className="jobs-stat-top">
      <span className="jobs-stat-icon" aria-hidden="true"><Icon size={17}/></span>
      <span className="jobs-stat-label">{card.label}</span>
      {card.pulse&&<span className="jobs-pulse-dot" aria-label="有运行中的整理任务"/>}
     </div>
     <strong className="jobs-stat-value">{q.isPending&&!q.data?'—':card.count}</strong>
    </button>;
   })}
  </section>

  <section className="list-filter-panel manual-tasks-toolbar">
   <div className="manual-tasks-toolbar-left">
    <div className="expanded-filter-options" role="group" aria-label="整理任务筛选">
     {([['all','全部'],['active','进行中'],['failed','受阻与异常'],['succeeded','已完成']] as const).map(([key,label])=><button key={key} type="button" className={'filter-chip'+(filter===key?' selected':'')} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}
    </div>
   </div>
   <div className="manual-tasks-toolbar-right">
    {running.length>0&&<span className="jobs-live-pill"><i className="jobs-pulse-dot" aria-hidden="true"/>实时刷新中</span>}
    <button type="button" className="button-soft jobs-refresh-btn" onClick={()=>void q.refetch()} disabled={q.isFetching}>
     <RefreshCw size={14} className={q.isFetching?'jobs-spin':''} aria-hidden="true"/>
     <span>刷新整理任务</span>
    </button>
   </div>
  </section>

  {error&&<p className="error" role="alert">{error} · <Link className="text-link" to="/logs">查看日志 →</Link></p>}

  {q.isPending?<div className="table-loading-state"><Loading kind="compact" label="正在读取整理任务…"/></div>:!visible.length&&!error?<EmptyState icon={<ListChecks size={26}/>} title={filter==='all'?'暂无后台整理任务':'该分类暂无整理任务'} description="在整理设置或整理记录中触发手动整理、批量整理或恢复任务后，这里将实时呈现执行进度。" action={filter!=='all'?<button type="button" className="button-soft" onClick={()=>setFilter('all')}>查看全部整理任务</button>:<Link className="button-link button-soft" to="/processing">前往整理设置 →</Link>}/>:<div className="jobs-card-list manual-task-list" role="list" aria-label="后台整理任务列表">
   {visible.map(task=>{
    const files=new Map(Object.entries(task.progress.files||{}));
    for(const file of task.result?.files||[])files.set(file.file_id,file);
    for(const id of task.file_ids)if(!files.has(id))files.set(id,{status:active(task)?'pending':'unconfirmed'});
    const isAct=active(task),isFail=attention(task),isDone=succeeded(task);
    const tone=isAct?'active':isFail?'failed':isDone?'succeeded':'cancelled';
    const totalFiles=task.progress.total||task.file_ids.length||0;
    const finishedFiles=task.progress.finished||0;
    const pct=totalFiles>0?Math.min(100,Math.round(finishedFiles/totalFiles*100)):isDone?100:0;
    const expanded=selected===task.id;
    const fullTime=new Date(task.created_at*1000).toLocaleString('zh-CN',{hour12:false});
    return <article className={`job-card manual-task-card is-${tone}`} role="listitem" key={task.id}>
     <div className="job-card-main">
      <div className="job-card-head">
       <span className={`job-status-pill is-${tone}`}>
        {isAct&&<i className="jobs-pulse-dot" aria-hidden="true"/>}
        {labels[task.status]||task.status}
       </span>
       <h3 className="job-card-title">{kinds[task.kind]||task.kind}</h3>
       <span className="job-id-chip">#{task.id.slice(-8)}</span>
      </div>
      <div className="job-card-summary">
       <p className={'job-card-reason'+(isFail&&task.error_message?' is-error':'')}>
        {task.error_message?task.error_message:isAct&&task.progress.filename?`正在处理 ${task.progress.filename}${task.progress.step?` · ${processingSteps[task.progress.step]||task.progress.step}`:''}`:`已处理 ${finishedFiles}${totalFiles?` / ${totalFiles}`:''} 个文件`}
       </p>
      </div>
      {(totalFiles>0||isAct)&&<div className="manual-task-progress">
       <div className="manual-task-progress-track" aria-hidden="true">
        <span className={`manual-task-progress-fill is-${tone}`} style={{width:`${pct}%`}}/>
       </div>
       <small>{finishedFiles}/{totalFiles||'?'} · {pct}%</small>
      </div>}
      <div className="job-card-meta">
       <span><FileVideo size={13} aria-hidden="true"/>涉及 {Math.max(totalFiles,files.size)} 个文件</span>
       <time dateTime={new Date(task.created_at*1000).toISOString()} title={fullTime}>
        <Clock size={13} aria-hidden="true"/>
        {formatRelative(task.created_at)}
       </time>
      </div>
      {expanded&&<ul className="task-file-results">
       {Array.from(files,([id,file])=><li key={id}>
        <span className="task-file-id">#{id}</span>
        <span className="task-file-status">{labels[file.status]||(file.status==='pending'?'待处理':file.status==='unconfirmed'?'结果待核对':file.status)}{file.error_code?' · '+(processingErrors[file.error_code]||file.error_code):''}</span>
        <Link className="text-link" to={'/processing-records?file='+encodeURIComponent(id)}>查看文件记录 →</Link>
       </li>)}
       {!files.size&&<li><span className="muted">暂无逐文件结果。</span><Link className="text-link" to="/processing-records">查看整理记录 →</Link></li>}
      </ul>}
     </div>
     <div className="job-card-actions">
      <button type="button" className="job-detail-pill" aria-expanded={expanded} onClick={()=>setSelected(expanded?'':task.id)}>
       <span>{expanded?'收起文件':'文件详情'}</span>
       {expanded?<ChevronUp size={14} aria-hidden="true"/>:<ChevronDown size={14} aria-hidden="true"/>}
      </button>
     </div>
    </article>;
   })}
  </div>}
 </div>;
}
