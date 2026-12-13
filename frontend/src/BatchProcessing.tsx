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
 async function runPreview(targetIds:string[],opts?:{kind?:string;tid?:string;season?:string}){
  const nextKind=opts?.kind??kind,nextTid=(opts?.tid??tid).trim(),nextSeason=opts?.season??season;
  if(!targetIds.length){setPreview(null);setError('当前批次已无待处理文件。');return null;}
  setBusy(true);setError('');
  try{
   const res=await api<Preview>('/processing/batch/preview','POST',{file_ids:targetIds,media_type:nextKind,tmdb_id:nextTid,season:nextSeason?Number(nextSeason):null,allow_succeeded:true});
   setPreview(res);
   return res;
  }catch(e){setError((e as Error).message);setPreview(null);return null;}
  finally{setBusy(false);}
 }
 async function executeAll(){
  if(!preview?.ticket)return;
  const ok=await askConfirm({title:`确认整理这 ${activeIds.length} 个文件？`,description:'将逐文件移动、改名并输出 STRM；遇到异常即停止，已完成文件不自动撤销。',confirmLabel:'确认提交后台',tone:'warning'});
  if(!ok)return;
  setBusy(true);setError('');
  try{
   await submitProcessing({kind:'batch',ticket:preview.ticket});
   showToast(`已提交 ${activeIds.length} 个文件的后台整理任务`,'success');
   setPreview(null);close();
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function executePassedOnly(){
  const passedIds=rows.filter(r=>!r.error_code&&r.status==='identified').map(r=>r.file_id);
  const failedCount=rows.length-passedIds.length;
  if(!passedIds.length)return;
  const ok=await askConfirm({
   title:`整理已识别的 ${passedIds.length} 个文件？`,
   description:`系统将按所选影视与文件名解析出的集号整理这 ${passedIds.length} 个文件；未能判断集号的 ${failedCount} 个文件保持失败状态，后续可在任务中心单独处理。`,
   confirmLabel:`确认整理 ${passedIds.length} 个`,
   tone:'warning',
  });
  if(!ok)return;
  setBusy(true);setError('');
  try{
   const fresh=await api<Preview>('/processing/batch/preview','POST',{file_ids:passedIds,media_type:kind,tmdb_id:tid.trim(),season:season?Number(season):null,allow_succeeded:true});
   if(!fresh.ready||!fresh.ticket){setPreview(fresh);setError('部分文件状态发生变化，请核对最新预览。');return;}
   await submitProcessing({kind:'batch',ticket:fresh.ticket});
   showToast(`已提交 ${passedIds.length} 个文件后台整理（${failedCount} 个未识别文件保留失败）`,'success');
   setPreview(null);close();
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 function reset(){setPreview(null);setError('');}
 function excludeFile(fileId:string){
  const next=activeIds.filter(id=>id!==fileId);
  setActiveIds(next);
  if(next.length)void runPreview(next);
  else{setPreview(null);setError('已移出全部文件，请关闭弹框后重新选择。');}
 }
 const rows=preview?.files||[];
 const passedRows=rows.filter(r=>!r.error_code&&r.status==='identified');
 const failedRows=rows.filter(r=>Boolean(r.error_code||r.status!=='identified'));
 return <dialog ref={ref} className="processing-record-dialog batch-dialog" onCancel={e=>{e.preventDefault();if(!busy)close();}}><div className="dialog-head"><h2>批量整理 · {activeIds.length} 个文件</h2><button disabled={busy} onClick={close} aria-label="关闭批量整理">关闭</button></div><div className="dialog-body"><p>搜索并选择对应的电影或剧集，系统会按文件名自动判断具体集号；无法判断的文件会保留为失败，方便下次手动处理。</p><MediaIdentitySearch kind={kind} disabled={busy} onSelect={media=>{const nextSeason=media.media_type==='tv'?season:'';setKind(media.media_type);setTid(media.tmdb_id);if(media.media_type!=='tv')setSeason('');setError('');void runPreview(activeIds,{kind:media.media_type,tid:media.tmdb_id,season:nextSeason});}}/><form className="record-repair" onSubmit={e=>{e.preventDefault();void runPreview(activeIds);}}><div className="record-form-grid" data-cols={kind==='tv'?3:2}><label><span>媒体类别</span><select disabled={busy} value={kind} onChange={e=>{setKind(e.target.value);setSeason('');reset();}}><option value="auto">每个文件自动判断</option><option value="movie">电影</option><option value="tv">剧集</option></select></label><label><span>TMDB ID（可留空）</span><input disabled={busy} value={tid} pattern="[1-9][0-9]{0,11}" maxLength={12} onChange={e=>{setTid(e.target.value);reset();}} placeholder="搜索上方影视自动填入"/></label>{kind==='tv'&&<label><span>季号（可留空）</span><input disabled={busy} type="number" min={0} max={999} value={season} onChange={e=>{setSeason(e.target.value);reset();}} placeholder="自动读取"/></label>}</div><button disabled={busy||!activeIds.length} className="button-soft">{busy?'正在逐文件识别…':'刷新识别预览'}</button></form>{error&&<p className="error" role="alert">{error}</p>}{rows.length>0&&<ol className="batch-results">{rows.map(row=>{const conflict=Boolean(row.error_code||row.status!=='identified');return <li key={row.file_id} className={conflict?'is-conflict':''}><div className="batch-item-head"><div><strong>{row.title||row.filename||'文件 #'+row.file_id}</strong><small>#{row.file_id}{row.tmdb_id?' · TMDB '+row.tmdb_id:''}{row.season!=null?' · S'+row.season+'E'+row.episode:''}</small></div>{conflict&&<button type="button" className="button-soft batch-remove-btn" disabled={busy} onClick={()=>excludeFile(row.file_id)}>移出</button>}</div>{row.layout&&<small>{row.layout.remote_name}</small>}<p className={row.error_code?'error':'notice'}>{row.error_code?(row.error_message||processingErrors[row.error_code]||row.error_code):({identified:'已识别',succeeded:'整理完成',skipped:'已跳过',not_executed:'未执行'}[row.status]||row.status)}</p></li>;})}</ol>}{preview&&!preview.ready&&passedRows.length>0&&<div className="card-actions" style={{marginTop:'12px'}}><button type="button" className="primary" disabled={busy} onClick={()=>void executePassedOnly()}>整理已识别的 {passedRows.length} 个文件（其余 {failedRows.length} 个保留失败）</button></div>}{preview&&!preview.ready&&passedRows.length===0&&<p className="error">当前所选文件均未能自动识别集号，请检查所选剧集/季号或到单文件详情手动指定。</p>}{preview?.ready&&<button className="primary" disabled={busy||!activeIds.length} onClick={()=>void executeAll()}>确认整理全部 {activeIds.length} 个文件</button>}</div></dialog>;
}
