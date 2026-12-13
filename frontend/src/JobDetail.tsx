import {Suspense,lazy,useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {X} from 'lucide-react';
import {api} from './api';
import {Loading} from './Loading';
import {StatusBadge} from './StatusBadge';
import {useToast} from './themes/LiquidGlassPrimitives';
import {processingErrors} from './processingLabels';
const RecordDetailContent=lazy(()=>import('./ProcessingRecords').then(m=>({default:m.RecordDetailContent})));
export const jobErrorLabels:Record<string,string>={share_expired:'分享已过期，已跳过此链接',empty_share:'分享中没有可接收的文件',share_already_received:'115 提示已接收，未重复转存',quality_waiting:'未确认达到订阅画质，已跳过，继续等待其他资源',multiple_shares:'此记录有多个分享链接，请到资源归档确认目标',network_retry:'接收前网络异常，等待自动重试',drive115_auth_expired:'115 登录已失效，请用原账号重新扫码，再重试任务',preflight_interrupted:'接收前检查中断，未发起转存，可重新排队',episode_identity_missing:'已有剧集，但候选文件的季号、集号或片名未明确；未重复接收，请核对资源',subscription_completed:'订阅已完成，后续任务已取消',drive115_not_connected:'尚未扫码授权115，未发起转存',result_unknown:'上游结果不明，先核对实际文件，禁止直接重试',source_revision_changed:'原消息已更新，旧版本任务停止',subscription_inactive:'订阅已暂停、删除或无人关注',monitor_disabled:'监控关闭或配置更新，任务停止',precondition_changed:'资源版本或订阅前置条件已变化',target_conflict:'目标目录有同名对象，未覆盖',manifest_incomplete:'分享缺少文件大小或SHA1信息，未接收',share_unavailable:'分享检查被115拒绝，请核对链接和提取码',share_cancelled:'分享已被发布者取消，记录保留但不转存',transfer_preflight_failed:'转存预检查失败，未发起接收',directory_mismatch:'115返回的目录与目标CID不符',mixed_existing_media:'分享包含已入库与未入库的混合集，待逐文件确认',share_has_no_video:'分享未包含支持的视频文件',content_identity_conflict:'文件内容与媒体身份记录冲突',manifest_too_large:'分享文件树超过首版500条扫描上限，未接收',manifest_too_deep:'分享目录超过首版4层扫描上限，未接收',library_account_changed:'入库记录属于之前的115账号，需核对',library_content_stale:'已入库文件位置或内容已变化，未误报成功'};
export function jobReason(status:string,error:string){
 if(error)return jobErrorLabels[error]||processingErrors[error]||error;
 return ({succeeded:'转存已完成并核对',queued:'等待执行',running:'正在检查或接收文件',retry_wait:'等待重试',cancelled:'任务已取消',blocked:'任务受阻，请查看详情',failed:'执行失败，请查看详情'} as Record<string,string>)[status]||'状态待核对';
}
type FileOverride={skip?:boolean;season?:number|null;episode?:number|null};
type Detail={id:number;title:string;resource_title:string;resource_id:number;kind:string;status:string;error_code:string;attempt:number;target_cid:string;created_at:number;updated_at:number;phase:string;verified_at?:number;reused_video_count:number;processing:{status:string;total:number;completed:number;failed:number;pending:number;failures:{file_id?:string;record_id?:number|null;filename:string;error_code:string;step:string}[]};files:{name:string;size?:number}[];blocked_files?:string[];file_overrides?:Record<string,FileOverride>};
type DraftRow={skip:boolean;season:string;episode:string};
const date=(n?:number)=>n?new Date(n*1000).toLocaleString('zh-CN',{hour12:false}):'—';
const states:Record<string,string>={succeeded:'完成',queued:'等待执行',running:'执行中',blocked:'受阻',failed:'失败',cancelled:'已取消',waiting:'等待整理',not_started:'尚未开始'};
function ReconcileTransfer({id,close}:{id:number;close:()=>void}){
 const cache=useQueryClient(),toast=useToast();
 const [pending,setPending]=useState(false),[message,setMessage]=useState('');
 async function check(){
  setPending(true);setMessage('');
  try{
   const result=await api<{status:string}>('/jobs/'+id+'/reconcile','POST');
   if(result.status==='blocked')setMessage('目录与原接收清单尚未完全匹配。请核对网盘内容，稍后再检查。未重复转存。');
   else toast(result.status==='queued'?'确认未发起接收，任务已重新排队':'接收清单核对成功','success');
   await Promise.all(['job-detail','processing-records','overview','subscriptions','jobs','resources'].map(key=>cache.invalidateQueries({queryKey:[key]})));
  }catch(e){setMessage((e as Error).message);}
  finally{setPending(false);}
 }
 return <section className="panel">
  <h3>115 接收结果待核对</h3>
  <p>核对只读取网盘。若确认尚未发起接收，任务会重新排队。结果不明时暂停后续写入。</p>
  <div className="card-actions"><button className="primary" disabled={pending} onClick={()=>void check()}>{pending?'正在核对…':'只读核对'}</button>
   <Link className="text-link" to="/settings/drive115" onClick={close}>用原账号重新授权</Link></div>
  {message&&<p role="alert" className="error">{message}</p>}
 </section>;
}

export function JobDetail({id,close}:{id:number;close:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const cache=useQueryClient(),showToast=useToast();
 const query=useQuery({queryKey:['job-detail',id],queryFn:()=>api<Detail>('/jobs/'+id),refetchInterval:q=>['queued','running','retry_wait'].includes(q.state.data?.status||'')?5000:false});
 const [drafts,setDrafts]=useState<Record<string,DraftRow>>({});
 const [saving,setSaving]=useState(false),[saveError,setSaveError]=useState(''),[repairRecordId,setRepairRecordId]=useState<number|null>(null);
 useEffect(()=>{dialog.current?.showModal();},[]);
 const row=query.data;
 useEffect(()=>{
  if(!row?.blocked_files?.length)return;
  setDrafts(prev=>{
   const next={...prev};
   for(const name of row.blocked_files!){
    if(next[name])continue;
    const saved=row.file_overrides?.[name];
    next[name]={
     skip:Boolean(saved?.skip),
     season:saved?.season!=null?String(saved.season):'1',
     episode:saved?.episode!=null?String(saved.episode):'',
    };
   }
   return next;
  });
 },[row?.blocked_files,row?.file_overrides]);
 async function saveOverrides(){
  if(!row?.blocked_files?.length)return;
  const items=[];
  for(const path of row.blocked_files){
   const d=drafts[path]||{skip:false,season:'1',episode:''};
   if(d.skip){items.push({path,skip:true});continue;}
   const season=Number(d.season),episode=Number(d.episode);
   if(!Number.isInteger(season)||season<0||!Number.isInteger(episode)||episode<=0){
    setSaveError(`请为「${path}」填写有效的季号（≥0）和集号（≥1），或勾选跳过此文件。`);
    return;
   }
   items.push({path,skip:false,season,episode});
  }
  setSaving(true);setSaveError('');
  try{
   const res=await api<{saved:number;queued:boolean}>(`/jobs/${id}/file-overrides`,'POST',{items,requeue:true});
   await Promise.all([cache.invalidateQueries({queryKey:['job-detail',id]}),cache.invalidateQueries({queryKey:['jobs']}),cache.invalidateQueries({queryKey:['task-center']})]);
   showToast(res.queued?`已保存 ${res.saved} 条矫正并重新排队`:`已保存 ${res.saved} 条文件矫正`,'success');
  }catch(e){setSaveError((e as Error).message);}finally{setSaving(false);}
 }
 const hasFailures=!!row&&row.processing.failures.length>0;
 return <dialog ref={dialog} className="resource-dialog resource-detail-dialog processing-record-dialog" aria-label="任务详情" onCancel={e=>{e.preventDefault();if(repairRecordId!==null){setRepairRecordId(null);}else{close();}}}><div className="dialog-head"><div><small>{repairRecordId!==null?`任务 #${id} · 文件识别修正`:`任务 #${id}`}</small><h2>{repairRecordId!==null?'修正识别':'任务详情'}</h2></div><div style={{display:'flex',alignItems:'center',gap:'8px'}}>{repairRecordId!==null&&<button type="button" className="button-soft" onClick={()=>setRepairRecordId(null)}>← 返回任务详情</button>}<button className="icon-button" aria-label="关闭任务详情" onClick={close}><X/></button></div></div><div className="dialog-body">{row?.error_code==='result_unknown'&&repairRecordId===null&&<ReconcileTransfer key={id} id={id} close={close}/>}{repairRecordId!==null?<Suspense fallback={<Loading kind="compact" label="正在加载文件详情…"/>}><RecordDetailContent id={repairRecordId} focusRepair onDone={()=>{setRepairRecordId(null);void query.refetch();void cache.invalidateQueries({queryKey:['task-center']});void cache.invalidateQueries({queryKey:['jobs']});}}/></Suspense>:query.isPending?<Loading/>:query.error?<p className="error">{query.error.message}</p>:row&&<><h3>{row.title}</h3><p className="muted">{row.resource_title}</p><StatusBadge status={row.status} label={states[row.status]||row.status}/><div className="resource-facts-grid"><div><small>创建时间</small><b>{date(row.created_at)}</b></div><div><small>操作时间</small><b>{date(row.updated_at)}</b></div><div><small>任务来源</small><b>{row.kind.startsWith('re0')?'RE0':row.kind.startsWith('archive')?'手动资源转存':'订阅自动转存'}</b></div><div><small>目标目录 CID</small><code>{row.target_cid}</code></div></div><section className="resource-detail-section"><h3>状态与进度</h3><p>{jobReason(row.status,row.error_code)}{row.reused_video_count>0?`（已复用 ${row.reused_video_count} 个视频）`:''}</p><p className="muted">整理：{states[row.processing.status]||row.processing.status} · 完成 {row.processing.completed}/{row.processing.total}{row.processing.pending?` · 待处理 ${row.processing.pending}`:''}{row.processing.failed?` · 失败 ${row.processing.failed}`:''}</p>{row.processing.failures.map((f,i)=><div className="job-failure-row" key={i}><p className="error"><b>{f.filename}</b> · {processingErrors[f.error_code]||jobErrorLabels[f.error_code]||f.error_code}</p>{f.record_id?<button type="button" className="button-soft" onClick={()=>setRepairRecordId(f.record_id!)}>原地修正识别</button>:<Link className="text-link" to={'/jobs?q='+encodeURIComponent(f.filename)} onClick={close}>在任务中心查找 →</Link>}</div>)}</section>{!!row.blocked_files?.length&&<section className="resource-detail-section"><h3>未识别季集的文件（可手动矫正）</h3><p className="muted">为下方未识别文件指定季号与集号（特辑/先导片可填第 0 季），或勾选跳过不转存；保存后会自动按对应季集核对并在整理阶段复用。</p>{row.blocked_files.map((name,i)=>{const d=drafts[name]||{skip:false,season:'1',episode:''};return <div key={i} style={{display:'flex',flexDirection:'column',gap:'6px',padding:'8px 0',borderBottom:'1px solid var(--border-subtle,rgba(128,128,128,.18))'}}><code style={{overflowWrap:'anywhere'}}>{name}</code><div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:'8px'}}><label style={{display:'inline-flex',alignItems:'center',gap:'4px',fontSize:'13px'}}><input type="checkbox" checked={d.skip} onChange={e=>setDrafts(p=>({...p,[name]:{...d,skip:e.target.checked}}))}/>跳过此文件</label>{!d.skip&&<><label style={{display:'inline-flex',alignItems:'center',gap:'4px',fontSize:'13px'}}>季<input type="number" min={0} max={999} value={d.season} onChange={e=>setDrafts(p=>({...p,[name]:{...d,season:e.target.value}}))} style={{width:'68px'}}/></label><label style={{display:'inline-flex',alignItems:'center',gap:'4px',fontSize:'13px'}}>集<input type="number" min={1} max={9999} placeholder="如 19" value={d.episode} onChange={e=>setDrafts(p=>({...p,[name]:{...d,episode:e.target.value}}))} style={{width:'78px'}}/></label></>}</div></div>;})}{saveError&&<p className="error" role="alert">{saveError}</p>}<div style={{marginTop:'10px'}}><button type="button" className="primary" disabled={saving} onClick={()=>void saveOverrides()}>{saving?'正在保存…':'保存矫正并重新排队'}</button></div></section>}<section className="resource-detail-section"><h3>文件清单</h3>{row.files.length?row.files.map((f,i)=><div key={i} style={{overflowWrap:'anywhere',padding:'8px 0'}}><b>{f.name}</b><small>{f.size!=null?(f.size/1024**3).toFixed(2)+' GiB':'大小待确认'}</small></div>):<p className="muted">尚未生成已核对的文件清单。</p>}</section></>}</div><div className="dialog-foot">{repairRecordId!==null?<button type="button" className="button-soft" onClick={()=>setRepairRecordId(null)}>← 返回任务详情</button>:hasFailures&&<span className="muted">点上方「原地修正识别」即可在当前窗口内处理</span>}{repairRecordId===null&&<button onClick={()=>query.refetch()}>刷新</button>}<button onClick={close}>关闭</button></div></dialog>;
}
