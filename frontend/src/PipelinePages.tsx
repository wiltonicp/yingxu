import {MoreActions} from './MoreActions';
import {ManualProcessingTasks} from './ManualProcessing';
import './ProcessingRecords.css';
import {Link,useSearchParams} from 'react-router-dom';
import {JobDetail,jobReason,jobErrorLabels as errorLabels} from './JobDetail';
import {ProcessingReceiptActions} from './ProcessingReceiptActions';
import {StatusBadge} from './StatusBadge';
export {ResourcesPage} from './ResourcePages';
import {Loading} from './Loading';
import {EmptyState,IosSwitch,useConfirm,useToast} from './themes/LiquidGlassPrimitives';
import {Suspense, lazy, useEffect, useRef, useState} from 'react';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {
 AlertTriangle,
 CheckCircle2,
 Clapperboard,
 EyeOff,
 Film,
 Layers,
 ListChecks,
 RefreshCw,
 Search,
 X,
} from 'lucide-react';
import {api,type RunOptions} from './api';
import {DirectoryPicker} from './DirectoryPicker';
import {processingErrors,processingSteps} from './processingLabels';
import type {RecordItem} from './ProcessingRecords';

const loadRecordDialog=()=>import('./ProcessingRecords').then(m=>({default:m.RecordDialog}));
const loadRecognitionTestDialog=()=>import('./RecognitionTest').then(m=>({default:m.RecognitionTestDialog}));
const loadBatchProcessingDialog=()=>import('./BatchProcessing').then(m=>({default:m.BatchProcessingDialog}));
const RecordDialog=lazy(loadRecordDialog);
const RecognitionTestDialog=lazy(loadRecognitionTestDialog);
const BatchProcessingDialog=lazy(loadBatchProcessingDialog);

type Actions={busy:boolean;run:(work:()=>Promise<unknown>,options?:RunOptions)=>Promise<void>};
type Monitor={enabled:boolean;channels:string[];target_cid:string;target_path:string;poll_interval_seconds:number;auto_transfer:boolean;include_keywords:string[];exclude_keywords:string[]};
type TransferJob={next_run_at?:number;ignored:boolean;id:number;title:string;status:string;error_code:string;attempt:number;updated_at?:number;created_at?:number};

const recordStatusLabels:Record<string,string>={ignored:'已忽略',succeeded:'成功',replaced:'成功',blocked:'失败',failed_identification:'失败',skipped:'成功',checking:'处理中',verified_partial:'处理中',pending:'处理中'};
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

function DeleteRecordDialog({row,close,onDeleted}:{row:RecordItem;close:()=>void;onDeleted:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),showToast=useToast();
 const [mode,setMode]=useState<'record_only'|'with_media'>('record_only'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{ref.current?.showModal();},[]);
 async function submit(){
  setBusy(true);setError('');
  try{
   const res=await api<{deleted_records:number;cloud_deleted:number;local_deleted:string[];emby_refresh_requested:boolean}>(`/processing/records/${row.id}/delete`,'POST',{mode,confirmed:true});
   const msg=mode==='with_media'
    ?`已彻底删除：115 文件 ${res.cloud_deleted} 个，本地索引 ${res.local_deleted.length} 个${res.emby_refresh_requested?'，已通知 Emby 刷新':''}`
    :'已删除当前记录（115 与 Emby 文件未改动）';
   showToast(msg,'success');
   onDeleted();
   close();
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <dialog ref={ref} className="resource-dialog" aria-label="删除记录" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
  <div className="dialog-head"><div><small>{row.title||'待识别文件'}</small><h2>删除记录</h2></div><button className="icon-button" aria-label="关闭" disabled={busy} onClick={close}><X/></button></div>
  <div className="dialog-body">
   <p className="muted" style={{overflowWrap:'anywhere',margin:'0 0 12px'}}><code>{row.filename}</code></p>
   <div className="delete-mode-options" role="radiogroup" aria-label="删除范围">
    <label className={'delete-mode-card'+(mode==='record_only'?' is-selected':'')}>
     <input type="radio" name="delete-mode" checked={mode==='record_only'} onChange={()=>setMode('record_only')}/>
     <div><b>仅删除当前记录</b><small>只从任务中心移除这条记录，不删除 115 网盘视频，也不改动本地 STRM 和 Emby。</small></div>
    </label>
    <label className={'delete-mode-card is-danger'+(mode==='with_media'?' is-selected':'')}>
     <input type="radio" name="delete-mode" checked={mode==='with_media'} onChange={()=>setMode('with_media')}/>
     <div><b>彻底删除（含 115 视频与 Emby）</b><small>同时删除 115 网盘中的对应视频文件、本地 STRM/NFO 索引，并通知 Emby 刷新媒体库；操作不可撤销。</small>{row.layout?.strm&&<small><code>{row.layout.strm}</code></small>}</div>
    </label>
   </div>
   {error&&<p className="error" role="alert">{error}</p>}
  </div>
  <div className="dialog-foot">
   <button type="button" disabled={busy} onClick={close}>取消</button>
   <button type="button" className={mode==='with_media'?'danger':'primary'} disabled={busy} onClick={()=>void submit()}>{busy?'正在删除…':mode==='with_media'?'确认彻底删除':'确认删除记录'}</button>
  </div>
 </dialog>;
}

function BatchDeleteDialog({rows,close,onDeleted}:{rows:RecordItem[];close:()=>void;onDeleted:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),showToast=useToast();
 const [mode,setMode]=useState<'record_only'|'with_media'>('record_only'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{ref.current?.showModal();},[]);
 async function submit(){
  setBusy(true);setError('');
  try{
   const res=await api<{deleted_records:number;cloud_deleted:number;local_deleted:number;emby_refresh_requested:boolean;errors:string[]}>('/processing/records/batch-delete','POST',{record_ids:rows.map(r=>r.id),mode,confirmed:true});
   const msg=mode==='with_media'
    ?`已批量彻底删除：115 文件 ${res.cloud_deleted} 个，本地索引 ${res.local_deleted} 个${res.emby_refresh_requested?'，已通知 Emby 刷新':''}${res.errors.length?`（${res.errors.length} 项失败）`:''}`
    :`已批量删除 ${rows.length} 条记录（115 与 Emby 文件未改动）`;
   showToast(msg,res.errors.length?'warning':'success');
   onDeleted();
   close();
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <dialog ref={ref} className="resource-dialog" aria-label="批量删除记录" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
  <div className="dialog-head"><div><small>已选 {rows.length} 条记录</small><h2>批量删除</h2></div><button className="icon-button" aria-label="关闭" disabled={busy} onClick={close}><X/></button></div>
  <div className="dialog-body">
   <div className="delete-mode-options" role="radiogroup" aria-label="删除范围">
    <label className={'delete-mode-card'+(mode==='record_only'?' is-selected':'')}>
     <input type="radio" name="batch-delete-mode" checked={mode==='record_only'} onChange={()=>setMode('record_only')}/>
     <div><b>仅删除选中的 {rows.length} 条记录</b><small>只从任务中心移除这些记录，不删除 115 网盘视频，也不改动本地 STRM 和 Emby。</small></div>
    </label>
    <label className={'delete-mode-card is-danger'+(mode==='with_media'?' is-selected':'')}>
     <input type="radio" name="batch-delete-mode" checked={mode==='with_media'} onChange={()=>setMode('with_media')}/>
     <div><b>彻底删除（含 115 视频与 Emby）</b><small>同时删除这 {rows.length} 条对应的 115 网盘视频、本地 STRM/NFO 索引，并通知 Emby 刷新媒体库；操作不可撤销。</small></div>
    </label>
   </div>
   {error&&<p className="error" role="alert">{error}</p>}
  </div>
  <div className="dialog-foot">
   <button type="button" disabled={busy} onClick={close}>取消</button>
   <button type="button" className={mode==='with_media'?'danger':'primary'} disabled={busy} onClick={()=>void submit()}>{busy?'正在删除…':mode==='with_media'?`确认彻底删除 ${rows.length} 项`:`确认删除 ${rows.length} 条记录`}</button>
  </div>
 </dialog>;
}

export function JobsPage({busy, run}:Actions){
 const cache=useQueryClient(),askConfirm=useConfirm(),showToast=useToast();
 const [params,setParams]=useSearchParams();
 const jobParam=params.get('job');
 const qParam=params.get('q')||params.get('file')||'';
 const statusParam=params.get('status');
 const initialStatus=statusParam==='failed'||statusParam==='active'||statusParam==='succeeded'||statusParam==='dismissed'?statusParam:'all';
 const [offset,setOffset]=useState(0),[statusFilter,setStatusFilter]=useState<'all'|'active'|'succeeded'|'failed'|'dismissed'>(initialStatus),[draft,setDraft]=useState(qParam),[q,setQ]=useState(qParam),[repairRecord,setRepairRecord]=useState<{id:number;focusRepair:boolean}|null>(null),[deleteTarget,setDeleteTarget]=useState<RecordItem|null>(null),[batchDeleteOpen,setBatchDeleteOpen]=useState(false),[testOpen,setTestOpen]=useState(false),[selectMode,setSelectMode]=useState(false),[selectedMap,setSelectedMap]=useState<Record<string,RecordItem>>({}),[batchOpen,setBatchOpen]=useState(false),[detailJobId,setDetailJobId]=useState<number|null>(()=>{
  const parsed=jobParam?Number(jobParam):NaN;
  return Number.isInteger(parsed)&&parsed>0?parsed:null;
 });
 useEffect(()=>{
  if(!jobParam)return;
  const parsed=Number(jobParam);
  if(Number.isInteger(parsed)&&parsed>0)setDetailJobId(parsed);
 },[jobParam]);
 useEffect(()=>{
  if(statusParam==='failed'||statusParam==='active'||statusParam==='succeeded'||statusParam==='dismissed'||statusParam==='all'){
   setStatusFilter(statusParam);setOffset(0);
  }
 },[statusParam]);
 useEffect(()=>{
  setDraft(qParam);setQ(qParam);setOffset(0);
 },[qParam]);
 useEffect(()=>{setSelectedMap({});setSelectMode(false);},[statusFilter,q]);
 function clearSearch(){
  setDraft('');setQ('');setOffset(0);
  if(params.has('q')||params.has('file')){
   const next=new URLSearchParams(params);
   next.delete('q');next.delete('file');
   setParams(next,{replace:true});
  }
 }
 function closeJobDetail(){
  setDetailJobId(null);
  if(params.has('job')){
   const next=new URLSearchParams(params);
   next.delete('job');
   setParams(next,{replace:true});
  }
 }
 type Card={kind:'transfer';job:TransferJob}|{kind:'record';row:RecordItem};
 type Feed={items:Card[];total:number;limit:number;summary:Record<string,number>};
 const records=useQuery({
  queryKey:['processing-records','feed',statusFilter,q,offset],
  queryFn:({signal})=>api<Feed>('/task-feed?status='+statusFilter+'&q='+encodeURIComponent(q)+'&offset='+offset,{signal}),
  refetchInterval:query=>query.state.data?.summary.active?5000:30000,
 });
 const firstLoad=useRef(true);
 useEffect(()=>{
  if(!records.data||!firstLoad.current)return;
  firstLoad.current=false;
  if(statusParam||jobParam||q||statusFilter!=='all')return;
  if(records.data.summary.failed)setStatusFilter('failed');
  else if(records.data.summary.active)setStatusFilter('active');
 },[records.data,statusFilter,statusParam,jobParam,q]);
 const mergedCards=(records.data?.items||[]).map(card=>({...card,key:card.kind==='transfer'?'transfer-'+card.job.id:'record-'+card.row.file_id}));
 const items=mergedCards.flatMap(card=>card.kind==='record'?[card.row]:[]);
 const transfers=mergedCards.flatMap(card=>card.kind==='transfer'?[card.job]:[]);
 const total=records.data?.total??0,limit=records.data?.limit??30;
 const summary=records.data?.summary;
 const normalCount=summary?.succeeded??0,ignoredCount=summary?.dismissed??0;
 const failedCount=summary?.failed??0,allCount=summary?.all??0;
 useEffect(()=>{
  if(records.data&&offset>0&&offset>=total)setOffset(Math.max(0,Math.ceil(total/limit)-1)*limit);
 },[records.data,offset,total,limit]);
 const eligible=(row:RecordItem)=>!row.no_longer_pending&&['blocked','failed_identification','succeeded'].includes(row.status)&&!row.changed&&!row.has_pending_remote&&!row.deleted_source_files;
 const selectedRows=Object.values(selectedMap);
 const checkedCount=selectedRows.length;
 const batchOrganizableIds=selectedRows.filter(eligible).map(r=>r.file_id);
 const canSelectPage=items.some(row=>!selectedMap[row.file_id]);
 function toggleRow(row:RecordItem){
  setSelectedMap(old=>{
   if(old[row.file_id]){const next={...old};delete next[row.file_id];return next;}
   if(Object.keys(old).length>=50)return old;
   return {...old,[row.file_id]:row};
  });
 }
 function selectPage(){
  setSelectedMap(old=>{
   const next={...old};
   for(const row of items){
    if(Object.keys(next).length>=50)break;
    next[row.file_id]=row;
   }
   return next;
  });
 }
 const clearableTransferIds=(statusFilter==='dismissed'||statusFilter==='failed'?transfers:[]).filter(j=>j.error_code!=='result_unknown').map(j=>j.id);
 async function batchDeleteTransfers(){
  if(!clearableTransferIds.length)return;
  const ok=await askConfirm({
   title:`清理这 ${clearableTransferIds.length} 条历史转存记录？`,
   description:'仅删除这些已忽略/失败的 115 转存记录，不影响 115 网盘和 Emby 中已有文件。',
   confirmLabel:'确认清理',
   tone:'danger',
  });
  if(!ok)return;
  await run(async()=>{
   const r=await api<{deleted:number}>('/jobs/batch-delete','POST',{ids:clearableTransferIds});
   showToast(`已清理 ${r.deleted} 条转存记录`,'success');
  },{domains:['jobs']});
 }
 const statCards=[
  {key:'failed' as const,label:'待我处理',count:failedCount,tone:'failed',icon:AlertTriangle},
  {key:'active' as const,label:'进行中',count:summary?.active??0,tone:'active',icon:RefreshCw},
  {key:'succeeded' as const,label:'已完成',count:normalCount,tone:'succeeded',icon:CheckCircle2},
  {key:'all' as const,label:'全部记录',count:allCount,tone:'all',icon:Layers},
 ];
 const totalVisible=mergedCards.length;
 return <div className={'processing-records-page jobs-center-page'+(checkedCount?' has-batch-selection':'')}>
  {detailJobId!==null&&<JobDetail id={detailJobId} close={closeJobDetail}/>}
  {repairRecord!==null&&<Suspense fallback={null}><RecordDialog id={repairRecord.id} focusRepair={repairRecord.focusRepair} close={()=>{setRepairRecord(null);void cache.invalidateQueries({queryKey:['processing-records']});}}/></Suspense>}
  {deleteTarget&&<DeleteRecordDialog row={deleteTarget} close={()=>setDeleteTarget(null)} onDeleted={()=>{void cache.invalidateQueries({queryKey:['processing-records']});void cache.invalidateQueries({queryKey:['overview']});}}/>}
  {batchDeleteOpen&&selectedRows.length>0&&<BatchDeleteDialog rows={selectedRows} close={()=>setBatchDeleteOpen(false)} onDeleted={()=>{setSelectedMap({});void cache.invalidateQueries({queryKey:['processing-records']});void cache.invalidateQueries({queryKey:['overview']});}}/>}
  {testOpen&&<Suspense fallback={null}><RecognitionTestDialog close={()=>setTestOpen(false)}/></Suspense>}
  {batchOpen&&batchOrganizableIds.length>0&&<Suspense fallback={null}><BatchProcessingDialog fileIds={batchOrganizableIds} close={()=>{setBatchOpen(false);setSelectedMap({});void records.refetch();}}/></Suspense>}
  <div className="page-title jobs-page-head">
   <div><h1>任务中心</h1></div>
   <div className="jobs-head-actions">
    {(items.length>0||clearableTransferIds.length>0||selectMode)&&<button type="button" className={selectMode?'primary':'button-soft'} onClick={()=>{if(selectMode){setSelectMode(false);setSelectedMap({});}else{setSelectMode(true);}}}>{selectMode?'完成管理':'批量操作'}</button>}
    <button type="button" className="button-soft" onMouseEnter={()=>{void loadRecognitionTestDialog();}} onFocus={()=>{void loadRecognitionTestDialog();}} onClick={()=>setTestOpen(true)}>识别测试</button>
    <button type="button" className="button-soft jobs-refresh-btn" disabled={records.isFetching} onClick={()=>{void records.refetch();}}>
     <RefreshCw size={15} className={records.isFetching?'jobs-spin':''} aria-hidden="true"/>
     <span>刷新</span>
    </button>
   </div>
  </div>
  <ManualProcessingTasks showSummary/>
  <section className="jobs-stat-grid" role="group" aria-label="按状态筛选">
   {statCards.map(card=>{
    const Icon=card.icon;
    const selected=statusFilter===card.key;
    return <button key={card.key} type="button" className={`jobs-stat-card is-${card.tone}${selected?' is-selected':''}`} aria-pressed={selected} onClick={()=>{setStatusFilter(card.key);setOffset(0);}}>
     <div className="jobs-stat-top">
      <span className="jobs-stat-icon" aria-hidden="true"><Icon size={17}/></span>
      <span className="jobs-stat-label">{card.label}</span>
     </div>
     <strong className="jobs-stat-value">{records.isPending&&!records.data?'—':card.count}</strong>
    </button>;
   })}
  </section>

  <section className="jobs-simple-toolbar">
   <button type="button" className="button-soft" aria-pressed={statusFilter==='dismissed'} onClick={()=>{setOffset(0);setStatusFilter(statusFilter==='dismissed'?'all':'dismissed');}}>{statusFilter==='dismissed'?'返回全部':'已忽略 · '+ignoredCount}</button>
   <form className="record-search jobs-search-capsule" onSubmit={e=>{e.preventDefault();setQ(draft.trim());setOffset(0);}}>
    <Search size={16} aria-hidden="true"/>
    <input aria-label="搜索电影或剧集" value={draft} maxLength={100} onChange={e=>setDraft(e.target.value)} placeholder="搜索电影名、剧集名或原文件名…"/>
    {(draft||q)&&<button type="button" className="icon-button jobs-search-clear" aria-label="清空搜索" onClick={clearSearch}><X size={15}/></button>}
    <button className="primary">搜索</button>
   </form>
  </section>

  {selectMode&&<div className="record-select-page" style={{display:'flex',gap:'8px',justifyContent:'flex-end',flexWrap:'wrap'}}>{selectMode&&canSelectPage&&<button type="button" onClick={selectPage}>全选本页</button>}{selectMode&&checkedCount>0&&<button type="button" onClick={()=>setSelectedMap({})}>取消全选</button>}{clearableTransferIds.length>0&&<button type="button" className="action-delete" disabled={busy} onClick={()=>void batchDeleteTransfers()}>清理本页 {clearableTransferIds.length} 条转存记录</button>}</div>}
  {checkedCount>0&&<div className="batch-toolbar record-selection-toolbar" aria-label="批量操作">
   <span role="status">已选 {checkedCount}{checkedCount===50?' / 50':''}</span>
   {canSelectPage&&checkedCount<50&&<button type="button" className="record-select-more" onClick={selectPage}>全选本页</button>}
   <button type="button" onClick={()=>{setSelectedMap({});setSelectMode(false);}}>取消</button>
   {batchOrganizableIds.length>0&&<button type="button" className="primary" onMouseEnter={()=>{void loadBatchProcessingDialog();}} onFocus={()=>{void loadBatchProcessingDialog();}} onClick={()=>setBatchOpen(true)}>批量整理 ({batchOrganizableIds.length})</button>}
   <button type="button" className="danger" onClick={()=>setBatchDeleteOpen(true)}>批量删除 ({checkedCount})</button>
  </div>}

  {records.error&&<p className="error" role="alert">{records.error.message}</p>}
  {records.isPending?<Loading count={4}/>:records.error?null:totalVisible===0?<EmptyState icon={<ListChecks size={26}/>} title={!q&&statusFilter==='failed'?'暂时没有需要你处理的任务':statusFilter==='all'&&!q?'暂无记录':'没有匹配的记录'} description={!q&&statusFilter==='failed'?'可切换到进行中或全部记录查看进度。':statusFilter==='all'&&!q?'转存队列、待处理异常和逐文件整理记录会显示在这里。':'试试切换状态或清空搜索词。'} action={(statusFilter!=='all'||q)&&<button type="button" className="button-soft" onClick={()=>{setStatusFilter('all');clearSearch();}}>重置筛选</button>}/>:<div className="organize-record-list" role="list" aria-label="任务列表">
   {mergedCards.map(card=>{
    if(card.kind==='transfer'){
     const j=card.job;
     const isAutoIgnored=j.ignored;
     const needsAuth=['drive115_auth_expired','drive115_not_connected'].includes(j.error_code);
     const activeTransfer=['running','queued','retry_wait'].includes(j.status);
     const ts=j.updated_at||j.created_at||0;
     const stamp=ts?new Date(ts*1000).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'—';
     const errText=errorLabels[j.error_code]||jobReason(j.status,j.error_code);
     return <article className="organize-record-card" data-record-status={activeTransfer?'pending':isAutoIgnored?'skipped':'blocked'} role="listitem" key={card.key}>
      <div className="record-card-heading">
       <div className="record-card-identity">
        <div className="record-type-icon" aria-hidden="true">{activeTransfer?<RefreshCw size={18}/>:isAutoIgnored?<EyeOff size={18}/>:<AlertTriangle size={18}/>}</div>
        <div className="record-card-title">
         <h3 title={j.title}>{j.title}</h3>
         <div className="record-card-tags"><span>115 转存</span><b>#{j.id}</b></div>
        </div>
       </div>
       <StatusBadge status={activeTransfer?j.status:isAutoIgnored?'skipped':'blocked'} label={activeTransfer?(j.status==='retry_wait'?'等待自动重试':jobReason(j.status,'')):isAutoIgnored?'自动忽略':j.error_code==='result_unknown'?'待核对':'待处理'}/>
      </div>
      {j.status==='retry_wait'&&<p className="simple-note">接收前网络异常，尚未转存。{j.next_run_at?'预计 '+new Date(j.next_run_at*1000).toLocaleTimeString()+' 后重试。':'将自动重试。'}</p>}
      {!activeTransfer&&<div className="record-card-note"><p className={isAutoIgnored?'record-note-muted':'record-note-error'}>{errText}</p></div>}
      <div className="record-card-bottom">
       <time>{stamp}</time>
       <div className="record-card-actions">
        <button type="button" className="action-inspect" onClick={()=>setDetailJobId(j.id)}>{j.error_code==='result_unknown'?'查看并核对':'详情'}</button>
        {needsAuth&&<Link className="text-link" to="/settings/drive115">重新授权</Link>}
        {!activeTransfer&&!isAutoIgnored&&j.error_code!=='result_unknown'&&j.attempt<5&&!needsAuth&&<button type="button" className="action-resume" disabled={busy} onClick={()=>void run(async()=>{await api('/jobs/'+j.id+'/retry','POST');showToast(`任务 #${j.id} 已重新排队`,'success');},{domains:['jobs']})}>重试</button>}
        {!activeTransfer&&j.error_code!=='result_unknown'&&<MoreActions label={j.title}>
        {needsAuth&&j.attempt<5&&<button type="button" className="action-resume" disabled={busy} onClick={()=>void run(async()=>{await api('/jobs/'+j.id+'/retry','POST');showToast('已重新排队','success');},{domains:['jobs']})}>授权后重试</button>}
        {!isAutoIgnored&&j.error_code!=='result_unknown'&&<button type="button" className="action-ignore" disabled={busy} onClick={()=>void run(async()=>{await api('/jobs/'+j.id+'/dismiss','POST');showToast(`已忽略任务 #${j.id}`,'success');},{domains:['jobs']})}>忽略</button>}
        {!activeTransfer&&j.error_code!=='result_unknown'&&<button type="button" className="action-delete" disabled={busy} onClick={()=>void (async()=>{const ok=await askConfirm({title:`删除转存记录（#${j.id}）？`,description:`仅移除《${j.title}》这条 115 转存记录，不影响 115 网盘和 Emby 中已有文件。`,confirmLabel:'确认删除',tone:'danger'});if(!ok)return;await run(async()=>{await api('/jobs/'+j.id+'/delete','POST');showToast(`已删除任务 #${j.id}`,'success');},{domains:['jobs']});})()}>删除</button>}
        </MoreActions>}
       </div>
      </div>
     </article>;
    }
    const row=card.row;
    const ignored=row.status==='ignored',autoSkipped=row.status==='skipped';
    const failed=!row.no_longer_pending&&['blocked','failed_identification'].includes(row.status);
    const active=!row.no_longer_pending&&['checking','verified_partial','pending','retry_wait'].includes(row.status);
    const statusText=failed?'待处理':row.status==='retry_wait'?'等待自动重试':active?'处理中':ignored?'手动忽略':autoSkipped?'自动忽略':'成功';
    const episode=row.season!=null&&row.episode!=null?'S'+String(row.season).padStart(2,'0')+'E'+String(row.episode).padStart(2,'0'):'';
    const canRepair=!row.no_longer_pending&&!row.deleted_source_files&&!['replaced','ignored'].includes(row.status);
    const isChecked=Boolean(selectedMap[row.file_id]);
    const fullDate=new Date(row.created_at*1000),stamp=fullDate.toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
    return <article className={'organize-record-card'+(selectMode?' is-selectable':'')+(isChecked?' is-selected':'')} data-record-status={row.status} role="listitem" key={card.key} onClick={selectMode?()=>toggleRow(row):undefined}>
     <div className="record-card-heading">
      <div className="record-card-identity">
       {selectMode&&<input type="checkbox" className="record-inline-check" aria-label={'选择 '+(row.title||row.filename)} checked={isChecked} onClick={e=>e.stopPropagation()} onChange={()=>toggleRow(row)}/>}
       <div className={'record-type-icon '+(row.media_type==='tv'?'record-tv':'')} aria-hidden="true">{row.media_type==='tv'?<Clapperboard size={19}/>:<Film size={19}/>}</div>
       <div className="record-card-title">
        <h3 title={row.title||row.filename}>{row.title||'待识别文件'}</h3>
        <div className="record-card-tags">
         <span>{row.category||(row.media_type==='tv'?'剧集':row.media_type==='movie'?'电影':'待识别')}</span>
         {row.year&&<span>{row.year}</span>}
         {episode&&<b>{episode}</b>}
        </div>
       </div>
      </div>
      <StatusBadge status={row.no_longer_pending?'inactive':autoSkipped?'skipped':row.status} label={row.no_longer_pending?'已处理':statusText}/>
     </div>
     <p className="record-filename" title={row.filename}>{row.filename}</p>
     <div className="record-card-facts">
      <span>{row.tmdb_id?'TMDB '+row.tmdb_id:'影视身份待确认'}</span>
     </div>
     {(ignored||autoSkipped||row.error_code||active)&&<div className="record-card-note">
      {active&&row.status==='retry_wait'?<p className="record-note-muted">影视资料服务暂时不可用，系统将自动重新核对。</p>:ignored?<p className="record-note-muted">已手动忽略此条记录</p>:autoSkipped?<p className="record-note-muted">媒体库已有对应剧集/版本，自动忽略</p>:row.error_code?<p className="record-note-error">{processingErrors[row.error_code]||row.error_code}</p>:<p className="record-note-muted">{processingSteps[row.step]||row.step}</p>}
     </div>}
     <div className="record-card-bottom">
      <time dateTime={fullDate.toISOString()} title={date(row.created_at)}>{stamp}</time>
      <div className="record-card-actions" onClick={selectMode?e=>e.stopPropagation():undefined}>
       <button type="button" className="action-inspect" onClick={()=>setRepairRecord({id:row.id,focusRepair:false})}>详情</button>
       {canRepair&&failed&&!row.has_pending_remote&&<button type="button" className="action-resume" onClick={()=>setRepairRecord({id:row.id,focusRepair:true})}>{row.status==='failed_identification'?'修正识别':'重新整理'}</button>}
       {!active&&<MoreActions label={row.title||row.filename}>
       {canRepair&&!failed&&<button type="button" onClick={()=>setRepairRecord({id:row.id,focusRepair:true})}>重新整理</button>}
       {!row.no_longer_pending&&['blocked','failed_identification','ignored'].includes(row.status)&&<ProcessingReceiptActions fileId={row.file_id} updatedAt={row.receipt_updated_at||0} ignored={ignored} dismissOnly compact/>}
       <button type="button" className="action-delete" onClick={()=>setDeleteTarget(row)}>删除</button>
       </MoreActions>}
      </div>
     </div>
    </article>;
   })}
  </div>}
  {total>limit&&!records.isPending&&<div className="pagination"><button type="button" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-limit))}>上一页</button><span>第 {Math.floor(offset/limit)+1} 页 · 共 {total} 条</span><button type="button" disabled={offset+limit>=total} onClick={()=>setOffset(offset+limit)}>下一页</button></div>}
 </div>;
}
