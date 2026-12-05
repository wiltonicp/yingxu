import {MediaIdentitySearch} from './MediaIdentitySearch';
import {submitProcessing} from './ManualProcessing';
import {useEffect,useRef,useState} from 'react';
import {api} from './api';
import {processingErrors} from './processingLabels';
import {useConfirm,useToast} from './themes/LiquidGlassPrimitives';

type FileResult={file_id:string;filename?:string;status:string;title?:string;tmdb_id?:string;season?:number;episode?:number;error_code?:string;error_message?:string;layout?:{remote_name:string}};
type Preview={files:FileResult[];ready:boolean;ticket:string|null};
export function BatchProcessingDialog({fileIds,close}:{fileIds:string[];close:()=>void}){
 const askConfirm=useConfirm(),showToast=useToast();
 const ref=useRef<HTMLDialogElement>(null),[activeIds,setActiveIds]=useState<string[]>(fileIds),[kind,setKind]=useState('auto'),[tid,setTid]=useState(''),[season,setSeason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[preview,setPreview]=useState<Preview|null>(null);
 useEffect(()=>{ref.current?.showModal();},[]);
 async function work(execute=false,idsOverride?:string[]){
  const targetIds=idsOverride??activeIds;
  if(!targetIds.length){setPreview(null);setError('当前批次已无待处理文件。');return;}
  if(execute){
   const ok=await askConfirm({title:`确认整理这 ${targetIds.length} 个文件？`,description:'将逐文件移动、改名并输出 STRM；遇到异常即停止，已完成文件不自动撤销。',confirmLabel:'确认提交后台',tone:'warning'});
   if(!ok)return;
  }
  setBusy(true);setError('');
  try{if(execute){await submitProcessing({kind:'batch',ticket:preview!.ticket!});showToast(`已提交 ${targetIds.length} 个文件的后台整理任务`,'success');setPreview(null);close();}else setPreview(await api('/processing/batch/preview','POST',{file_ids:targetIds,media_type:kind,tmdb_id:tid.trim(),season:season?Number(season):null}));}
  catch(e){setError((e as Error).message);setPreview(null);}finally{setBusy(false);}
 }
 function reset(){setPreview(null);setError('');}
 function excludeFile(fileId:string){
  const next=activeIds.filter(id=>id!==fileId);
  setActiveIds(next);
  if(next.length)void work(false,next);
  else{setPreview(null);setError('已移出全部文件，请关闭弹框后重新选择。');}
 }
 const rows=preview?.files||[];
 return <dialog ref={ref} className="processing-record-dialog batch-dialog" onCancel={e=>{e.preventDefault();close();}}><div className="dialog-head"><h2>批量识别与整理 · {activeIds.length} 个文件</h2><button onClick={close} aria-label="关闭批量整理">关闭</button></div><div className="dialog-body"><p>先搜索选片并逐文件验证，再确认提交后台。提交后可关闭弹框或切换页面，在页面上方查看进度。合集逐文件校验，每集保留自己的集号；预览10分钟内有效。</p><><MediaIdentitySearch kind={kind} disabled={busy} onSelect={media=>{setKind(media.media_type);setTid(media.tmdb_id);if(media.media_type!=='tv')setSeason('');reset();}}/><form className="record-repair" onSubmit={e=>{e.preventDefault();void work();}}><div className="record-form-grid" data-cols={kind==='tv'?3:2}><label><span>媒体类别</span><select disabled={busy} value={kind} onChange={e=>{setKind(e.target.value);setSeason('');reset();}}><option value="auto">每个文件自动判断</option><option value="movie">电影</option><option value="tv">剧集</option></select></label><label><span>共同 TMDB ID（可留空）</span><input disabled={busy} value={tid} pattern="[1-9][0-9]{0,11}" maxLength={12} onChange={e=>{setTid(e.target.value);reset();}} placeholder="仅用于同一部剧，不强行覆盖冲突"/></label>{kind==='tv'&&<label><span>季号（可留空）</span><input disabled={busy} type="number" min={0} max={999} value={season} onChange={e=>{setSeason(e.target.value);reset();}} placeholder="自动读取"/></label>}</div><button disabled={busy||!activeIds.length} className="button-soft">{busy?'正在逐文件核对…':'只读预览（不移动）'}</button></form></>{error&&<p className="error" role="alert">{error}</p>}{rows.length>0&&<ol className="batch-results">{rows.map(row=>{const conflict=Boolean(row.error_code||row.status!=='identified');return <li key={row.file_id} className={conflict?'is-conflict':''}><div className="batch-item-head"><div><strong>{row.title||row.filename||'文件 #'+row.file_id}</strong><small>#{row.file_id}{row.tmdb_id?' · TMDB '+row.tmdb_id:''}{row.season!=null?' · S'+row.season+'E'+row.episode:''}</small></div>{conflict&&<button type="button" className="button-soft batch-remove-btn" disabled={busy} onClick={()=>excludeFile(row.file_id)}>移出本批</button>}</div>{row.layout&&<small>{row.layout.remote_name}</small>}<p className={row.error_code?'error':'notice'}>{row.error_code?(row.error_message||processingErrors[row.error_code]||row.error_code):({identified:'验证通过',succeeded:'整理完成',skipped:'已跳过',not_executed:'未执行'}[row.status]||row.status)}</p></li>;})}</ol>}{preview&&!preview.ready&&<p className="error">存在未通过验证的文件，本批尚未执行。可点击冲突项右侧「移出本批」自动重算预览，或在单文件详情修正。</p>}{preview?.ready&&<button className="primary" disabled={busy||!activeIds.length} onClick={()=>void work(true)}>确认结果并整理全部 {activeIds.length} 个文件</button>}</div></dialog>;
}
