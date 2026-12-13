import {IdentityEvidence,RecognitionRules} from './RecognitionRules';
import {submitProcessing} from './ManualProcessing';
import './ProcessingRecords.css';
import {ProcessingReceiptActions} from './ProcessingReceiptActions';
import {StatusBadge} from './StatusBadge';
import {WashingComparison,type Comparison} from './WashingComparison';
import {EmptyState,IosSwitch,useConfirm,useToast} from './themes/LiquidGlassPrimitives';
import copy from 'copy-to-clipboard';
import {Suspense,lazy,useEffect,useRef,useState,type FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Link,useSearchParams} from 'react-router-dom';
import {Search,History,ScrollText,X,RefreshCw,Pause,Play,Film,Clapperboard,Copy,Download,ArrowDown,Wand2} from 'lucide-react';
import {api,type Media} from './api';
import {Loading} from './Loading';
import {processingErrors,processingSteps} from './processingLabels';

const loadBatchProcessingDialog=()=>import('./BatchProcessing').then(m=>({default:m.BatchProcessingDialog}));
const loadRecognitionTestDialog=()=>import('./RecognitionTest').then(m=>({default:m.RecognitionTestDialog}));
const loadRemapOrganizeDialog=()=>import('./RemapOrganizeDialog').then(m=>({default:m.RemapOrganizeDialog}));
const BatchProcessingDialog=lazy(loadBatchProcessingDialog);
const RecognitionTestDialog=lazy(loadRecognitionTestDialog);
const RemapOrganizeDialog=lazy(loadRemapOrganizeDialog);

export type RecordItem={confidence?:string;evidence?:string[];episodes?:number[];no_longer_pending?:boolean;history_count?:number;receipt_updated_at?:number;category?:string;deleted_source_files?:number;deleted_empty_directories?:number;id:number;created_at:number;file_id:string;filename:string;title:string;status:string;step:string;error_code:string;changed:boolean;has_pending_remote:boolean;tmdb_id?:string;media_type?:'movie'|'tv';year?:string;source_path?:string;target_cid?:string;layout?:{strm:string;nfo:string;remote_name:string};deleted_old_files:number;cleanup_pending:boolean;season?:number;episode?:number;washing?:Comparison|null;current?:{state:string;changed:boolean;pending_remote:boolean;dismissed?:boolean;updated_at?:number}|null};
const names:Record<string,string>={ignored:'已忽略',succeeded:'已完成',replaced:'已被新版替换',blocked:'整理失败',failed_identification:'识别待修正',skipped:'已跳过'};
const TERMINAL_RECORD_STATUSES=new Set(['succeeded','skipped','replaced','ignored','blocked','failed_identification']);

function hasActiveProcessingTasks(cache:ReturnType<typeof useQueryClient>){
 const manualActive=cache.getQueryData<{items?:{status:string}[]}>(['manual-processing-tasks'])?.items?.some(t=>t.status==='queued'||t.status==='running');
 const schedulerRunning=cache.getQueryData<{running?:boolean}>(['processing-status'])?.running;
 return Boolean(manualActive||schedulerRunning);
}

export function ProcessingRecordsPage({embedded=false}:{embedded?:boolean}={}){
 const cache=useQueryClient();
 const [params]=useSearchParams();const file=params.get('file')||'';
 const [testOpen,setTestOpen]=useState(false);
 const [checked,setChecked]=useState<string[]>([]),[batchOpen,setBatchOpen]=useState(false);

 const [status,setStatus]=useState('all'),[kind,setKind]=useState('all'),[draft,setDraft]=useState(file),[q,setQ]=useState(file),[offset,setOffset]=useState(0),[selected,setSelected]=useState<{id:number;focusRepair:boolean}|null>(null),[remapTarget,setRemapTarget]=useState<RecordItem|null>(null);
 const records=useQuery({
  queryKey:['processing-records',status,kind,q,offset],
  queryFn:({signal})=>api<{items:RecordItem[];total:number;limit:number;summary?:{total:number;succeeded:number;failed:number;skipped:number}}>('/processing/records?status='+status+'&kind='+encodeURIComponent(kind)+'&q='+encodeURIComponent(q)+'&offset='+offset,{signal}),
  refetchInterval:query=>{
   const hasRunningRow=query.state.data?.items.some(row=>!TERMINAL_RECORD_STATUSES.has(row.status));
   return hasActiveProcessingTasks(cache)||hasRunningRow?5000:30000;
  },
 });
 useEffect(()=>{setDraft(file);setQ(file);setOffset(0);setStatus('all');setKind('all');setSelected(null);},[file]);
 useEffect(()=>setChecked([]),[status,kind,q]);
 const eligible=(row:RecordItem)=>!row.no_longer_pending&&['blocked','failed_identification'].includes(row.status)&&!row.changed&&!row.has_pending_remote&&!row.deleted_source_files;
 useEffect(()=>{const stale=records.data?.items.filter(row=>row.no_longer_pending);if(stale?.length)setChecked(old=>old.filter(id=>!stale.some(row=>row.file_id===id)));},[records.data]);
 const canSelectPage=!!records.data?.items.some(row=>eligible(row)&&!checked.includes(row.file_id));
 function selectPage(){setChecked(old=>[...new Set([...old,...(records.data?.items.filter(eligible).map(row=>row.file_id)||[])])].slice(0,50));}
 const total=records.data?.total??0,limit=records.data?.limit??30;
 return <div className={'processing-records-page'+(checked.length?' has-batch-selection':'')}>{embedded?<div className="records-embedded-bar"><p className="muted">按单个视频文件查看历史入库明细、批量修正或运行识别测试。</p><div className="card-actions user-heading-actions"><button className="primary" onMouseEnter={()=>{void loadRecognitionTestDialog();}} onFocus={()=>{void loadRecognitionTestDialog();}} onClick={()=>setTestOpen(true)}>识别测试</button><button className="button-soft" disabled={records.isFetching} onClick={()=>records.refetch()}><RefreshCw size={16}/>刷新记录</button></div></div>:<div className="page-title"><div><h1>整理记录</h1></div><div className="card-actions user-heading-actions"><button className="primary" onMouseEnter={()=>{void loadRecognitionTestDialog();}} onFocus={()=>{void loadRecognitionTestDialog();}} onClick={()=>setTestOpen(true)}>识别测试</button><button className="button-soft" disabled={records.isFetching} onClick={()=>records.refetch()}><RefreshCw size={16}/>刷新记录</button></div></div>}<div className="record-summary" role="group" aria-label="按状态筛选整理记录">{([['全部文件','total','all'],['整理成功','succeeded','succeeded'],['待处理','failed','failed'],['已跳过','skipped','skipped']] as const).map(([title,key,filterKey])=><button type="button" key={key} className={'record-summary-card'+(status===filterKey?' is-active':'')} aria-pressed={status===filterKey} onClick={()=>{setStatus(filterKey);setOffset(0);}}><small>{title}</small><strong>{records.data?.summary?.[key]??'—'}</strong></button>)}</div><section className="record-filter-panel"><form className="record-search" onSubmit={e=>{e.preventDefault();setQ(draft.trim());setOffset(0);}}><Search size={18}/><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="搜索影片、剧集、原文件名或文件ID" maxLength={100}/><button className="primary">搜索记录</button></form><div className="expanded-filter-row"><span className="expanded-filter-label">状态</span><div className="expanded-filter-options">{[['all','全部'],['succeeded','已完成'],['failed','失败 / 待修正'],['skipped','已跳过'],['ignored','已忽略']].map(([key,title])=><button key={key} className={'filter-chip'+(status===key?' selected':'')} aria-pressed={status===key} onClick={()=>{setStatus(key);setOffset(0);}}>{title}</button>)}</div></div><div className="expanded-filter-row"><span className="expanded-filter-label">类别</span><div className="expanded-filter-options">{[['all','全部影视'],['movie','电影'],['tv','剧集'],['动漫','动漫'],['纪录片','纪录片'],['综艺','综艺'],['儿童节目','儿童节目'],['演唱会','演唱会']].map(([key,title])=><button key={key} className={'filter-chip'+(kind===key?' selected':'')} aria-pressed={kind===key} onClick={()=>{setKind(key);setOffset(0);}}>{title}</button>)}</div></div></section>{canSelectPage&&!checked.length&&<div className="record-select-page"><button type="button" onClick={selectPage}>选中本页失败文件</button></div>}
 {checked.length>0&&<div className="batch-toolbar record-selection-toolbar" aria-label="批量操作">
  <span role="status">已选 {checked.length}{checked.length===50?' / 50':''}</span>
  {canSelectPage&&checked.length<50&&<button type="button" className="record-select-more" onClick={selectPage}>加入本页</button>}
  <button type="button" onClick={()=>setChecked([])}>清空</button>
  <button type="button" className="primary" onMouseEnter={()=>{void loadBatchProcessingDialog();}} onFocus={()=>{void loadBatchProcessingDialog();}} onClick={()=>setBatchOpen(true)}>批量预览</button>
 </div>}
{records.error&&<p className="error">{records.error.message}</p>}{records.isPending?<Loading count={5}/>:records.data?.items.length===0?<EmptyState icon={<History size={26}/>} title="暂无符合条件的整理记录" description={status!=='all'||kind!=='all'||q?'试试切换状态/类别筛选或清空搜索关键词。':'执行手动或定时整理后，文件识别与入库记录会展示在这里。'} action={(status!=='all'||kind!=='all'||q)&&<button type="button" className="button-soft" onClick={()=>{setStatus('all');setKind('all');setDraft('');setQ('');setOffset(0);}}>重置筛选</button>}/>:<div className="organize-record-list">{records.data?.items.map(row=><ProcessingRecordCard key={row.file_id} row={row} select={()=>setSelected({id:row.id,focusRepair:false})} repair={()=>setSelected({id:row.id,focusRepair:true})} remap={()=>{void loadRemapOrganizeDialog();setRemapTarget(row);}} checked={checked.includes(row.file_id)} toggle={eligible(row)?()=>setChecked(old=>old.includes(row.file_id)?old.filter(x=>x!==row.file_id):old.length<50?[...old,row.file_id]:old):undefined}/>)}</div>}{total>limit&&<div className="pagination"><button disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-limit))}>上一页</button><span>共 {total} 条 · 第 {Math.floor(offset/limit)+1} 页</span><button disabled={offset+limit>=total} onClick={()=>setOffset(offset+limit)}>下一页</button></div>}{batchOpen&&<Suspense fallback={null}><BatchProcessingDialog fileIds={checked} close={()=>{setBatchOpen(false);setChecked([]);void records.refetch();}}/></Suspense>}{testOpen&&<Suspense fallback={null}><RecognitionTestDialog close={()=>setTestOpen(false)}/></Suspense>}{remapTarget&&<Suspense fallback={null}><RemapOrganizeDialog row={remapTarget} close={()=>setRemapTarget(null)} onSuccess={()=>{void records.refetch();}}/></Suspense>}{selected!==null&&<RecordDialog id={selected.id} focusRepair={selected.focusRepair} close={()=>setSelected(null)}/>}</div>;
}

function ProcessingRecordCard({row,select,repair,remap,checked,toggle}:{row:RecordItem;select:()=>void;repair:()=>void;remap:()=>void;checked:boolean;toggle?:()=>void}){
 const ignored=row.status==='ignored',failed=['blocked','failed_identification'].includes(row.status),canRepair=!row.deleted_source_files&&!['replaced','ignored'].includes(row.status),canRemap=!row.no_longer_pending&&!row.deleted_source_files&&['failed_identification','blocked','ignored','checking','verified_partial','pending'].includes(row.status);
 const episode=row.season!=null&&row.episode!=null?'S'+String(row.season).padStart(2,'0')+'E'+String(row.episode).padStart(2,'0'):'';
 const fullDate=new Date(row.created_at*1000),stamp=fullDate.toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
 return <article className="organize-record-card" data-record-status={row.status}>
  {toggle&&<label className="batch-file-select"><input type="checkbox" checked={checked} onChange={toggle}/>选择此文件</label>}
  <div className="record-card-heading"><div className="record-card-identity"><div className={'record-type-icon '+(row.media_type==='tv'?'record-tv':'')} aria-hidden="true">{row.media_type==='tv'?<Clapperboard size={19}/>:<Film size={19}/>}</div><div className="record-card-title"><h3 title={row.title||row.filename}>{row.title||'待识别文件'}</h3><div className="record-card-tags"><span>{row.category||(row.media_type==='tv'?'剧集':row.media_type==='movie'?'电影':'待分类')}</span>{row.year&&<span>{row.year}</span>}{episode&&<b>{episode}</b>}</div></div></div><StatusBadge status={row.no_longer_pending?'inactive':row.status} label={row.no_longer_pending?'已不在待处理列表':names[row.status]||row.status}/></div>
  <p className="record-filename" title={row.filename}>{row.filename}</p>
  <div className="record-card-facts"><span>{row.tmdb_id?'TMDB '+row.tmdb_id:'影视身份待确认'}</span><span>文件 #{row.file_id}</span></div>
  <div className="record-card-note">{ignored?<p className="record-note-muted">已忽略此条提示，原始记录保留。</p>:row.error_code?<p className="record-note-error">{processingErrors[row.error_code]||row.error_code}</p>:row.cleanup_pending?<p className="record-note-warning">旧版清理待核对</p>:row.step!=='done'?<p className="record-note-muted">{processingSteps[row.step]||row.step}</p>:null}{(!!row.deleted_source_files||!!row.deleted_empty_directories)&&<small>清理源文件 {row.deleted_source_files||0} 个 · 空目录 {row.deleted_empty_directories||0} 个</small>}</div>
  <div className="record-card-bottom"><time dateTime={fullDate.toISOString()} title={fullDate.toLocaleString('zh-CN',{hour12:false})}>{stamp}</time><div className="record-card-actions"><button className="action-inspect" onClick={select}>详情</button>{canRemap?<button type="button" className="action-remap" onMouseEnter={()=>{void loadRemapOrganizeDialog();}} onFocus={()=>{void loadRemapOrganizeDialog();}} onClick={remap}><Wand2 size={14} aria-hidden="true"/>人工纠偏入库</button>:!row.no_longer_pending&&<button className="action-resume" disabled={!canRepair} title={!canRepair?'源文件已清理、记录已忽略或版本已替换；请先查看详情':failed?'核对并修正此文件':'重新选择影视身份并整理'} onClick={repair}>重新整理</button>}{!row.no_longer_pending&&['blocked','failed_identification','ignored'].includes(row.status)&&<ProcessingReceiptActions fileId={row.file_id} updatedAt={row.receipt_updated_at||0} ignored={ignored} dismissOnly compact/>}</div></div>
 </article>;
}

export function RecordDetailContent({id,focusRepair=false,onDone}:{id:number;focusRepair?:boolean;onDone?:()=>void}){
 const cache=useQueryClient(),askConfirm=useConfirm(),showToast=useToast(),repairRef=useRef<HTMLElement>(null),searchInputRef=useRef<HTMLInputElement>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[filename,setFilename]=useState(''),[tid,setTid]=useState(''),[kind,setKind]=useState<'movie'|'tv'>('movie'),[season,setSeason]=useState(''),[episode,setEpisode]=useState(''),[preview,setPreview]=useState<{alias_hint?:string;media_type?:'tv'|'movie';status:string;title?:string;year?:string;tmdb_id?:string;error_code?:string;layout?:{remote_name:string}}|null>(null);
 const [keywords,setKeywords]=useState(''),[candidates,setCandidates]=useState<(Media&{score?:number})[]>([]),[searching,setSearching]=useState(false);
 const focusedOnce=useRef(false);
 const detail=useQuery({
  queryKey:['processing-record',id],
  queryFn:({signal})=>api<RecordItem>('/processing/records/'+id,{signal}),
  refetchInterval:query=>{
   const d=query.state.data;
   const rowActive=d&&(!TERMINAL_RECORD_STATUSES.has(d.status)||Boolean(d.has_pending_remote));
   return hasActiveProcessingTasks(cache)||rowActive?4000:false;
  },
 }),row=detail.data;
 useEffect(()=>{if(row){setKeywords(row.title||'');setFilename(row.filename);setTid(row.tmdb_id||'');setKind(row.media_type||'movie');setSeason(row.season==null?'':String(row.season));setEpisode(row.episode==null?'':String(row.episode));}},[row?.file_id]);
 useEffect(()=>{
  if(!focusRepair||!row||focusedOnce.current)return;
  focusedOnce.current=true;
  const timer=window.setTimeout(()=>{
   repairRef.current?.scrollIntoView({behavior:'smooth',block:'start'});
   searchInputRef.current?.focus();
  },60);
  return()=>window.clearTimeout(timer);
 },[focusRepair,row]);
 async function work(action:()=>Promise<unknown>,success:string){setBusy(true);setError('');try{const result=await action();const text=result&&typeof result==='object'&&'status' in result&&['blocked','failed','stopped'].includes(String(result.status))?'本次处理尚未完成，请查看最新记录和错误原因。':success;setMessage(text);showToast(text,'success');await Promise.all([cache.invalidateQueries({queryKey:['processing-records']}),cache.invalidateQueries({queryKey:['task-center']}),cache.invalidateQueries({queryKey:['jobs']}),cache.invalidateQueries({queryKey:['processing-history']})]);await detail.refetch();if(result&&typeof result==='object'&&'kind' in result&&'id' in result)onDone?.();return result;}catch(e){const msg=(e as Error).message;setError(msg);showToast(msg,'error');}finally{setBusy(false);}}
 async function identify(e:FormEvent){e.preventDefault();setPreview(null);const result=await work(()=>api<{file:NonNullable<typeof preview>}>('/processing/files/'+row!.file_id+'/identify','POST',{filename:filename.trim(),media_type:kind,tmdb_id:tid.trim(),season:season?Number(season):null,episode:episode?Number(episode):null}),'识别预览完成，尚未移动或改名。') as {file:NonNullable<typeof preview>}|undefined;if(result)setPreview(result.file);}
 const current=row?.current,finished=current&&['succeeded','replaced','skipped'].includes(current.state),recovery=!finished&&(!!current?.changed||!!current?.pending_remote);
 async function searchRemote(){setSearching(true);setError('');try{const data=await api<{items:(Media&{score?:number})[]}>('/catalog/browse?q='+encodeURIComponent(keywords.trim())+'&category='+kind);setCandidates(data.items);if(!data.items.length)setMessage('没有找到匹配结果，请调整关键词或电影/剧集类别。');}catch(e){setError((e as Error).message);}finally{setSearching(false);}}
 async function selectCandidate(film:Media){setTid(film.tmdb_id);setKind(film.media_type);setPreview(null);const result=await work(()=>api<{file:NonNullable<typeof preview>}>('/processing/files/'+row!.file_id+'/identify','POST',{filename:filename.trim(),media_type:film.media_type,tmdb_id:film.tmdb_id,season:season?Number(season):null,episode:episode?Number(episode):null}),'已选择TMDB结果并验证；确认预览后才执行整理。') as {file:NonNullable<typeof preview>}|undefined;if(result)setPreview(result.file);}
 async function handleResume(){
  if(!row)return;
  const ok=await askConfirm({
   title:'从原任务继续整理？',
   description:'将从已核对的原任务继续，可能移动、改名或清理已验证的旧版文件。',
   confirmLabel:'确认继续',
   tone:'warning',
  });
  if(!ok)return;
  await work(()=>submitProcessing({kind:'resume',file_id:row.file_id}),'已提交继续整理，请查看最新记录。');
 }
 async function handleRetry(){
  if(!row)return;
  const ok=await askConfirm({
   title:'确认入库此文件？',
   description:'仅重试此文件，将执行真实整理、改名和 STRM 输出。',
   confirmLabel:'确认入库',
   tone:'warning',
  });
  if(!ok)return;
  await work(()=>submitProcessing({kind:'retry',file_id:row.file_id}),'已提交整理任务，请查看最新记录。');
 }
 return <>{detail.isPending?<Loading/>:detail.error?<p className="error">{detail.error.message}</p>:row&&<><h3 className="record-long-name">{row.title||row.filename}</h3><p className="muted" style={{overflowWrap:'anywhere'}}>{row.filename}</p><IdentityEvidence item={row}/><StatusBadge status={row.no_longer_pending?'inactive':row.status} label={row.no_longer_pending?'已不在待处理列表':names[row.status]||row.status}/><div className="resource-facts-grid"><div><small>文件 ID</small><code>{row.file_id}</code></div><div><small>阶段</small><b>{processingSteps[row.step]||row.step}</b></div><div><small>源路径</small><b style={{overflowWrap:'anywhere'}}>{row.source_path||'未记录'}</b></div><div><small>目标目录 CID</small><code>{row.target_cid||'尚未移动'}</code></div>{row.tmdb_id&&<div><small>识别结果</small><b>{row.title} · {row.year} · TMDB {row.tmdb_id}</b></div>}{row.layout&&<div><small>目标文件名</small><b style={{overflowWrap:'anywhere'}}>{row.layout.remote_name}</b></div>}</div>{row.error_code&&<p className="error">{processingErrors[row.error_code]||row.error_code}</p>}{row.washing&&<WashingComparison rows={[row]} embedded/>}<RecordHistory id={id} count={row.history_count||1}/>{!!row.deleted_old_files&&<p>已清理旧版文件：{row.deleted_old_files} 个</p>}{finished&&<p className="notice">该文件当前已处理完成，保留历史记录供核对。</p>}{!row.no_longer_pending&&row.status==='failed_identification'&&<ProcessingReceiptActions fileId={row.file_id} updatedAt={row.receipt_updated_at||0} dismissOnly/>}{row.status==='ignored'&&<><p className="notice">此条已忽略，原始错误及未确认的操作日志仍保留；不是整理成功。恢复后才能核对或继续。</p><ProcessingReceiptActions fileId={row.file_id} updatedAt={row.current?.updated_at||row.receipt_updated_at||0} ignored dismissOnly/></>}{!row.no_longer_pending&&!row.deleted_source_files&&row.status!=='replaced'&&row.status!=='ignored'&&(recovery?<section className="record-repair" ref={repairRef}><h3>继续原任务</h3><p>已有远程变更，不重新识别或重复移动。先只读核对，再从原记录继续。</p><div className="card-actions"><button disabled={busy} onClick={()=>work(()=>api('/processing/receipts/'+row.file_id+'/inspect','POST'),'只读核对已返回；若结果明确，可继续原任务。')}>只读核对</button><button className="primary" disabled={busy} onClick={()=>void handleResume()}>继续整理</button></div></section>:<section ref={repairRef}><form className="record-repair" onSubmit={identify}><h3>修正识别 · 选择影视身份</h3><div className="tmdb-search-form"><input ref={searchInputRef} aria-label="TMDB关键词" value={keywords} maxLength={100} onChange={e=>setKeywords(e.target.value)} placeholder="输入电影或剧集名称"/><button className="primary" type="button" disabled={busy||searching||!keywords.trim()} onClick={searchRemote}>{searching?'搜索中…':'搜索TMDB'}</button></div><div className="tmdb-candidate-list">{candidates.map(film=><button key={film.media_type+film.tmdb_id} type="button" className="tmdb-candidate" disabled={busy} onClick={()=>selectCandidate(film)}>{film.poster&&<img src={'https://image.tmdb.org/t/p/w92'+film.poster} alt="" loading="lazy" decoding="async"/>}<span><b>{film.title}</b><small>{film.year||'年份未提供'} · {film.media_type==='movie'?'电影':'剧集'} · TMDB {film.tmdb_id}</small></span><span className="text-link">使用此结果</span></button>)}</div><p className="muted">只修正识别输入，不直接修改115原文件名。填写名称或指定TMDB ID；剧集可补充季集。</p><label>识别名称<input value={filename} maxLength={300} onChange={e=>{setFilename(e.target.value);setPreview(null);}} placeholder="影片名.年份.mkv"/></label><div className="record-form-grid" data-cols={kind==='tv'?4:2}><label><span>类别</span><select value={kind} onChange={e=>{setKind(e.target.value as 'movie'|'tv');setPreview(null);}}><option value="movie">电影</option><option value="tv">剧集</option></select></label><label><span>TMDB ID</span><input value={tid} inputMode="numeric" pattern="[1-9][0-9]{0,11}" maxLength={12} onChange={e=>{setTid(e.target.value);setPreview(null);}} placeholder="留空按名称匹配"/></label>{kind==='tv'&&<><label><span>季</span><input type="number" min={0} max={999} value={season} onChange={e=>{setSeason(e.target.value);setPreview(null);}} placeholder="自动"/></label><label><span>集</span><input type="number" min={1} max={9999} value={episode} onChange={e=>{setEpisode(e.target.value);setPreview(null);}} placeholder="自动"/></label></>}</div><button className="button-soft" disabled={busy}>验证识别（不移动）</button>{preview&&<div className={preview.status==='identified'?'notice':'error'}>{preview.status==='identified'?<><b>{preview.title} · {preview.year} · TMDB {preview.tmdb_id}</b><small>整理后名称：{preview.layout?.remote_name}</small></>:processingErrors[preview.error_code||'']||preview.error_code}</div>}{preview?.status==='identified'&&preview.tmdb_id&&<RecognitionRules key={preview.tmdb_id} initial={{alias:preview.alias_hint||'',tmdb_id:preview.tmdb_id,media_type:preview.media_type||kind}}/>}{preview?.status==='identified'&&<button className="primary" type="button" disabled={busy} onClick={()=>void handleRetry()}>确认入库</button>}</form></section>)}</>}{error&&<p className="error" role="alert">{error}</p>}{message&&<p className="notice" role="status">{message}</p>}{busy&&<Loading kind="compact" label="正在提交或核对预览…"/>}</>;
}

export function RecordDialog({id,focusRepair=false,close}:{id:number;focusRepair?:boolean;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{ref.current?.showModal();},[]);
 return <dialog className="resource-dialog resource-detail-dialog processing-record-dialog" ref={ref} aria-label="任务详情" onCancel={e=>{e.preventDefault();close();}}><div className="dialog-head"><div><small>目录整理 · 记录 #{id}</small><h2>任务详情</h2></div><button className="icon-button" onClick={close} aria-label="关闭任务详情"><X/></button></div><div className="dialog-body"><RecordDetailContent id={id} focusRepair={focusRepair} onDone={close}/></div><div className="dialog-foot"><Link className="text-link" to="/logs" onClick={close}>查看日志 →</Link><button onClick={close}>关闭</button></div></dialog>;
}

type HistoryEntry=RecordItem&{occurrence_count:number;first_at:number;last_at:number;first_record_id:number};
function RecordHistory({id,count}:{id:number;count:number}){
 const cache=useQueryClient();
 const [open,setOpen]=useState(false),[offset,setOffset]=useState(0);
 const query=useQuery({queryKey:['processing-history',id,offset],enabled:open,queryFn:({signal})=>api<{items:HistoryEntry[];total_groups:number;total_events:number;offset:number;limit:number}>('/processing/records/'+id+'/history?offset='+offset,{signal}),refetchInterval:()=>open&&hasActiveProcessingTasks(cache)?5000:false});
 const total=query.data?.total_events??count;
 return <details className="record-history" onToggle={e=>setOpen(e.currentTarget.open)}><summary>识别与处理历史 · 累计 {total} 次记录</summary><p className="muted">按时间倒序；连续相同错误合并计数，原始处理记录保留。</p>{query.isPending&&open?<Loading kind="compact" label="正在读取历史…"/>:query.error?<p className="error">{query.error.message}</p>:query.data&&<><ol>{query.data.items.map(item=><li key={item.id}><div className="record-history-heading"><StatusBadge status={item.status} label={names[item.status]||item.status}/><strong>{item.error_code?'相同错误累计':'处理记录'} {item.occurrence_count} 次</strong></div><p className="record-long-name">{item.title||item.filename}</p>{item.error_code&&<p className="error">{processingErrors[item.error_code]||item.error_code}</p>}<small>最近阶段：{processingSteps[item.step]||item.step}</small><time>{new Date(item.first_at*1000).toLocaleString()}{item.occurrence_count>1?' ～ '+new Date(item.last_at*1000).toLocaleString():''}</time></li>)}</ol><div className="pagination"><button type="button" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-20))}>较新历史</button><span>共 {query.data.total_groups} 组 · {query.data.total_events} 次记录</span><button type="button" disabled={offset+20>=query.data.total_groups} onClick={()=>setOffset(offset+20)}>较早历史</button></div></>}</details>;
}

type LogEntry={id:string;time:number;level:string;component:string;message:string};
const KNOWN_LOG_COMPONENTS:[string,string][]=[
 ['organizer','整理 (organizer)'],
 ['identify','识别 (identify)'],
 ['scheduler','定时调度 (scheduler)'],
 ['collector','频道采集 (collector)'],
 ['api','接口 (api)'],
 ['system','系统 (system)'],
 ['subscriptions','订阅追踪 (subscriptions)'],
 ['yingxu.transfers','115 转存 (yingxu.transfers)'],
 ['re0-auto','RE0 自动订阅 (re0-auto)'],
 ['emby-proxy','Emby 反代 (emby-proxy)'],
 ['emby-cover','Emby 封面 (emby-cover)'],
 ['daily-checkin','每日签到 (daily-checkin)'],
 ['archive-identity','档案身份 (archive-identity)'],
 ['douban','豆瓣元数据 (douban)'],
 ['yingxu.notifications','TG 通知 (yingxu.notifications)'],
 ['yingxu.review','自动审核 (yingxu.review)'],
 ['yingxu.cleanup','旧版清理 (yingxu.cleanup)'],
 ['yingxu.manual_processing','手动整理 (yingxu.manual_processing)'],
 ['yingxu.transfer_runner','转存执行器 (yingxu.transfer_runner)'],
];
const LOG_COMPONENT_MAP=new Map<string,string>(KNOWN_LOG_COMPONENTS);

function formatLogLines(rows:LogEntry[]){
 return rows.map(row=>`${new Date(row.time*1000).toLocaleString('zh-CN',{hour12:false})} [${row.level}] [${row.component}] ${row.message}`).join('\n');
}

export function LogCenterPage(){
 const showToast=useToast();
 const [rows,setRows]=useState<LogEntry[]>([]),[components,setComponents]=useState<string[]>(()=>KNOWN_LOG_COMPONENTS.map(([k])=>k)),[paused,setPaused]=useState(false),[level,setLevel]=useState(''),[component,setComponent]=useState(''),[draft,setDraft]=useState(''),[q,setQ]=useState(''),[error,setError]=useState(''),[follow,setFollow]=useState(true),[reload,setReload]=useState(0),[updated,setUpdated]=useState<number|null>(null);
 const box=useRef<HTMLDivElement>(null);
 const programmaticScroll=useRef(false);

 useEffect(()=>{
  if(paused)return;
  let alive=true,timer:ReturnType<typeof setTimeout>;
  let controller:AbortController|null=null;
  let cursor='';
  setRows([]);
  async function poll(){
   controller=new AbortController();
   try{
    const data=await api<{items:LogEntry[];cursor:string;reset:boolean;components?:string[]}>('/logs?after='+encodeURIComponent(cursor)+'&level='+level+'&component='+encodeURIComponent(component)+'&q='+encodeURIComponent(q),{signal:controller.signal});
    if(!alive)return;
    cursor=data.cursor;
    if(Array.isArray(data.components)&&data.components.length){
     setComponents(prev=>{
      const merged=[...KNOWN_LOG_COMPONENTS.map(([k])=>k)];
      for(const c of [...prev,...data.components!]){if(c&&!merged.includes(c))merged.push(c);}
      return merged;
     });
    }
    setRows(old=>[...new Map([...(data.reset?[]:old),...data.items].map(x=>[x.id,x])).values()].slice(-1000));
    setError('');
    setUpdated(Date.now());
   }catch(e){
    if(alive&&(e as Error).name!=='AbortError')setError((e as Error).message);
   }finally{
    if(alive)timer=setTimeout(poll,2000);
   }
  }
  void poll();
  return()=>{alive=false;controller?.abort();clearTimeout(timer);};
 },[paused,level,component,q,reload]);

 useEffect(()=>{
  if(follow&&box.current){
   programmaticScroll.current=true;
   box.current.scrollTop=box.current.scrollHeight;
   window.requestAnimationFrame(()=>{
    if(box.current&&follow)box.current.scrollTop=box.current.scrollHeight;
    programmaticScroll.current=false;
   });
  }
 },[rows,follow]);

 function handleStreamScroll(){
  const el=box.current;
  if(!el||programmaticScroll.current)return;
  const distanceFromBottom=el.scrollHeight-el.scrollTop-el.clientHeight;
  if(distanceFromBottom>48&&follow){
   setFollow(false);
  }
 }

 function jumpToLatest(){
  setFollow(true);
  if(box.current){
   programmaticScroll.current=true;
   box.current.scrollTo({top:box.current.scrollHeight,behavior:'smooth'});
   window.setTimeout(()=>{
    if(box.current)box.current.scrollTop=box.current.scrollHeight;
    programmaticScroll.current=false;
   },360);
  }
 }

 async function copyFilteredLogs(){
  if(!rows.length){showToast('当前没有可复制的日志','info');return;}
  const text=formatLogLines(rows);
  try{
   if(navigator.clipboard?.writeText){
    await navigator.clipboard.writeText(text);
    showToast(`已复制 ${rows.length} 条日志`,'success');
    return;
   }
  }catch{/* Fallback to copy-to-clipboard */}
  const ok=await Promise.resolve(copy(text,{format:'text/plain'}));
  if(ok){showToast(`已复制 ${rows.length} 条日志`,'success');}
  else{showToast('剪贴板写入被拦截，请使用导出功能','warning');}
 }

 function exportLogs(){
  if(!rows.length){showToast('当前没有可导出的日志','info');return;}
  const text=formatLogLines(rows);
  const stamp=new Date().toISOString().replace(/[:.]/g,'-').slice(0,19);
  const blob=new Blob([text],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download=`yingxu-logs-${stamp}.log`;
  document.body.appendChild(a);a.click();a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  showToast(`已导出 ${rows.length} 条日志 (.log)`,'success');
 }

 return <>
  <div className="page-title">
   <div><h1>日志中心</h1><p className="subtitle">打开后每 2 秒增量刷新，保留近期运行、识别、整理和错误日志；凭证自动脱敏。</p></div>
   <div className="card-actions user-heading-actions">
    <button type="button" className="button-soft" disabled={!rows.length} onClick={copyFilteredLogs}><Copy size={15}/>复制筛选结果</button>
    <button type="button" className="button-soft" disabled={!rows.length} onClick={exportLogs}><Download size={15}/>导出 .log</button>
    <button type="button" onClick={()=>setPaused(!paused)}>{paused?<Play size={16}/>:<Pause size={16}/>} {paused?'继续刷新':'暂停刷新'}</button>
    <button type="button" onClick={()=>{setPaused(false);setReload(x=>x+1);}}><RefreshCw size={16}/>刷新</button>
   </div>
  </div>
  <form className="toolbar" onSubmit={e=>{e.preventDefault();setQ(draft.trim());}}>
   <select aria-label="日志级别" value={level} onChange={e=>setLevel(e.target.value)}><option value="">全部级别</option><option>INFO</option><option>WARNING</option><option>ERROR</option></select>
   <select aria-label="日志模块" value={component} onChange={e=>setComponent(e.target.value)}>
    <option value="">全部模块</option>
    {components.map(c=><option key={c} value={c}>{LOG_COMPONENT_MAP.get(c)||c}</option>)}
   </select>
   <input placeholder="搜索日志内容" value={draft} maxLength={100} onChange={e=>setDraft(e.target.value)}/>
   <button className="primary"><Search size={16}/>搜索</button>
  </form>
  <div className="log-center-status">
   <StatusBadge status={paused?'stopped':'running'} label={paused?'已暂停':'实时刷新中'}/>
   <span>{updated?'更新于 '+new Date(updated).toLocaleTimeString():'正在连接…'} · 当前 {rows.length} 条</span>
   <div className="log-follow-toggle">
    <span>{follow?'自动跟底':'已暂停跟底'}</span>
    <IosSwitch ariaLabel="跟随最新日志" checked={follow} onChange={next=>next?jumpToLatest():setFollow(false)}/>
   </div>
  </div>
  {error&&<p className="error">{error}</p>}
  <div className="log-stream-wrap">
   <div className="log-stream" ref={box} onScroll={handleStreamScroll} aria-label="实时运行日志">
    {rows.length?rows.map(row=><div className={'log-entry log-'+row.level.toLowerCase()+(/开始|结束|后再检查/.test(row.message)?' log-summary':'')} key={row.id}><time>{new Date(row.time*1000).toLocaleString()}</time><span className="log-level">{row.level}</span><span className="log-component">{row.component}</span><pre>{row.message}</pre></div>):<EmptyState icon={<ScrollText size={26}/>} title="暂无匹配的运行日志" description={level||component||q?'当前筛选条件下暂无日志，试试切换级别或模块。':'等待新的运行日志产生。'}/>}
   </div>
   {!follow&&rows.length>0&&<button type="button" className="log-jump-latest liquid-glass-strong" onClick={jumpToLatest}><ArrowDown size={14} aria-hidden="true"/><span>回到最新</span></button>}
  </div>
 </>;
}
