import {RecognitionRules} from './RecognitionRules';
import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {AlertCircle,Check,Clapperboard,Film,Loader2,Search,Sparkles,Wand2,X} from 'lucide-react';
import {api,type Media} from './api';
import {processingErrors} from './processingLabels';
import {StatusBadge} from './StatusBadge';
import {useToast} from './themes/LiquidGlassPrimitives';
import './RemapOrganizeDialog.css';

export interface RemapRecordTarget{
 id:number;
 file_id:string;
 filename:string;
 title?:string;
 status:string;
 error_code?:string;
 tmdb_id?:string;
 media_type?:'movie'|'tv';
 year?:string;
 season?:number;
 episode?:number;
 changed?:boolean;
 has_pending_remote?:boolean;
}

type SearchCandidate=Media&{score?:number;overview?:string};
type RemapResult={
 status:string;
 file_id:string;
 record_id:number;
 tmdb_id:string;
 media_type:'movie'|'tv';
 title:string;
 year:string;
 season?:number|null;
 episode?:number|null;
 error_code?:string;
 layout?:{remote_name?:string;strm?:string};
};

const STATUS_LABELS:Record<string,string>={
 ignored:'已忽略',
 blocked:'整理失败',
 failed_identification:'未识别 / 待修正',
 checking:'待确认',
 verified_partial:'待确认',
 skipped:'已跳过',
};

function guessInitialQuery(row:RemapRecordTarget):string{
 if(row.title&&row.title.trim()&&row.title.trim()!=='待识别文件')return row.title.trim();
 const stem=row.filename.replace(/\.[A-Za-z0-9]{2,5}$/,'');
 const cleaned=stem
  .replace(/[\[\(【（][^\]\)】）]*[\]\)】）]/g,' ')
  .replace(/\b(?:S\d{1,2}E\d{1,4}|S\d{1,2}|EP?\d{1,4}|1080p|2160p|4K|720p|WEB-?DL|BluRay|HEVC|H\.?26[45]|x26[45]|AAC|DTS|HDR10?)\b.*$/i,'')
  .replace(/[._-]+/g,' ')
  .replace(/\s+/g,' ')
  .trim();
 return cleaned.slice(0,60);
}

export function RemapOrganizeDialog({row,close,onSuccess}:{row:RemapRecordTarget;close:()=>void;onSuccess?:()=>void}){
 const cache=useQueryClient();
 const showToast=useToast();
 const dialogRef=useRef<HTMLDialogElement>(null);
 const searchInputRef=useRef<HTMLInputElement>(null);
 const searchSeq=useRef(0);

 const initialQuery=useMemo(()=>guessInitialQuery(row),[row.id,row.filename,row.title]);
 const [query,setQuery]=useState(initialQuery);
 const [category,setCategory]=useState<'all'|'movie'|'tv'>(row.media_type==='tv'?'tv':row.media_type==='movie'?'movie':'all');
 const [candidates,setCandidates]=useState<SearchCandidate[]>([]);
 const [searching,setSearching]=useState(false);
 const [searchError,setSearchError]=useState('');
 const [hasSearched,setHasSearched]=useState(false);

 const [selected,setSelected]=useState<SearchCandidate|null>(()=>
  row.tmdb_id&&row.media_type?{media_type:row.media_type,tmdb_id:row.tmdb_id,title:row.title||`TMDB ${row.tmdb_id}`,year:row.year||'',poster:''}:null
 );
 const [seasonCount,setSeasonCount]=useState<number>(0);
 const [seasonInput,setSeasonInput]=useState<string>(row.season!=null?String(row.season):'');
 const [episodeInput,setEpisodeInput]=useState<string>(row.episode!=null?String(row.episode):'');
 const [offsetInput,setOffsetInput]=useState<string>('');
 const [showAdvanced,setShowAdvanced]=useState<boolean>(row.episode!=null);

 const [submitting,setSubmitting]=useState(false);
 const [submitError,setSubmitError]=useState('');

 useEffect(()=>{
  dialogRef.current?.showModal();
  const timer=window.setTimeout(()=>searchInputRef.current?.focus(),60);
  return()=>window.clearTimeout(timer);
 },[]);

 async function runSearch(term:string,cat:'all'|'movie'|'tv'){
  const trimmed=term.trim();
  if(!trimmed){
   searchSeq.current++;
   setCandidates([]);
   setSearchError('');
   setHasSearched(false);
   setSearching(false);
   return;
  }
  const seq=++searchSeq.current;
  setSearching(true);
  setSearchError('');
  try{
   const data=await api<{items:SearchCandidate[]}>('/catalog/browse?q='+encodeURIComponent(trimmed)+'&category='+cat);
   if(seq!==searchSeq.current)return;
   setCandidates(data.items||[]);
   setHasSearched(true);
  }catch(e){
   if(seq!==searchSeq.current)return;
   setSearchError((e as Error).message||'TMDB 搜索失败');
   setHasSearched(true);
  }finally{
   if(seq===searchSeq.current)setSearching(false);
  }
 }

 // Debounced live search when query or category changes
 useEffect(()=>{
  const trimmed=query.trim();
  if(!trimmed){
   searchSeq.current++;
   setCandidates([]);
   setSearchError('');
   setHasSearched(false);
   return;
  }
  const timer=window.setTimeout(()=>{
   void runSearch(trimmed,category);
  },360);
  return()=>window.clearTimeout(timer);
 },[query,category]);

 // Fetch season count when a TV candidate is selected
 useEffect(()=>{
  if(!selected||selected.media_type!=='tv'){
   setSeasonCount(0);
   return;
  }
  let cancelled=false;
  api<{seasons?:number}>('/catalog/details/tv/'+encodeURIComponent(selected.tmdb_id))
   .then(detail=>{
    if(!cancelled&&typeof detail.seasons==='number'&&detail.seasons>0){
     setSeasonCount(detail.seasons);
    }
   })
   .catch(()=>{/* best-effort season pills */});
  return()=>{cancelled=true;};
 },[selected?.media_type,selected?.tmdb_id]);

 function handleSearchSubmit(e:FormEvent){
  e.preventDefault();
  void runSearch(query,category);
 }

 async function handleConfirmRemap(){
  if(!selected||submitting)return;
  setSubmitting(true);
  setSubmitError('');

  const payload:{
   tmdb_id:string;
   media_type:'movie'|'tv';
   season_number?:number|null;
   episode_number?:number|null;
   episode_offset?:number|null;
  }={
   tmdb_id:selected.tmdb_id,
   media_type:selected.media_type,
  };

  if(selected.media_type==='tv'){
   if(seasonInput.trim()!==''){
    const n=Number(seasonInput.trim());
    if(!Number.isInteger(n)||n<0||n>999){
     setSubmitError('季号须为 0–999 的整数');
     setSubmitting(false);
     return;
    }
    payload.season_number=n;
   }
   if(episodeInput.trim()!==''){
    const n=Number(episodeInput.trim());
    if(!Number.isInteger(n)||n<1||n>9999){
     setSubmitError('集号须为 1–9999 的整数');
     setSubmitting(false);
     return;
    }
    payload.episode_number=n;
   }
   if(offsetInput.trim()!==''){
    const n=Number(offsetInput.trim());
    if(!Number.isInteger(n)||n<-999||n>999){
     setSubmitError('集数偏移须为 -999 至 999 的整数');
     setSubmitting(false);
     return;
    }
    payload.episode_offset=n;
   }
  }

  try{
   const result=await api<RemapResult>('/processing/records/'+row.id+'/remap-organize','POST',payload);
   await Promise.all([
    cache.invalidateQueries({queryKey:['processing-records']}),
    cache.invalidateQueries({queryKey:['processing-record']}),
    cache.invalidateQueries({queryKey:['processing-history']}),
    cache.invalidateQueries({queryKey:['processing-status']}),
    cache.invalidateQueries({queryKey:['overview']}),
    cache.invalidateQueries({queryKey:['catalog-library-status']}),
   ]);
   if(result.status==='succeeded'){
    const label=result.title+(result.season!=null&&result.episode!=null?` S${String(result.season).padStart(2,'0')}E${String(result.episode).padStart(2,'0')}`:'');
    showToast(`人工纠偏入库成功：${label}`,'success');
    onSuccess?.();
    close();
   }else if(result.status==='skipped'){
    showToast('目标库已有更优版本，本次已跳过整理','info');
    onSuccess?.();
    close();
   }else{
    const errText=processingErrors[result.error_code||'']||result.error_code||'整理尚未完成，请检查日志与目标目录';
    setSubmitError(errText);
    showToast(errText,'warning');
   }
  }catch(e){
   const msg=(e as Error).message||'人工纠偏入库失败';
   setSubmitError(msg);
   showToast(msg,'error');
  }finally{
   setSubmitting(false);
  }
 }

 const failureReason=row.error_code
  ?(processingErrors[row.error_code]||row.error_code)
  :row.status==='ignored'
   ?'此记录此前已被忽略，纠偏入库将自动恢复并重新整理。'
   :'等待指定准确的 TMDB 影视信息后重新入库。';

 const quickSeasons=useMemo(()=>{
  const count=Math.min(Math.max(seasonCount||0,3),12);
  return Array.from({length:count},(_,idx)=>idx+1);
 },[seasonCount]);

 return <dialog
  ref={dialogRef}
  className="remap-organize-dialog"
  aria-labelledby="remap-dialog-title"
  onCancel={e=>{e.preventDefault();if(!submitting)close();}}
 >
  <div className="dialog-head remap-dialog-head">
   <div className="remap-dialog-title-wrap">
    <span className="remap-dialog-icon" aria-hidden="true"><Wand2 size={18}/></span>
    <div className="remap-dialog-heading">
     <h2 id="remap-dialog-title">人工纠偏一键重入库</h2>
     <small>指定正确 TMDB 作品后直接触发重命名、115 入库与 Emby 刷新</small>
    </div>
   </div>
   <button type="button" className="icon-button" disabled={submitting} onClick={close} aria-label="关闭人工纠偏弹窗"><X size={18}/></button>
  </div>

  <div className="dialog-body remap-dialog-body">
   <section className="remap-source-banner" aria-label="原文件信息">
    <div className="remap-source-head">
     <span className="remap-source-label">原文件 · #{row.file_id}</span>
     <StatusBadge status={row.status} label={STATUS_LABELS[row.status]||row.status}/>
    </div>
    <p className="remap-source-filename" title={row.filename}>{row.filename}</p>
    <div className={'remap-source-reason'+(row.error_code?' is-error':'')}>
     <AlertCircle size={15} aria-hidden="true"/>
     <span>{failureReason}</span>
    </div>
    {(row.changed||row.has_pending_remote)&&<div className="remap-source-reason is-warning">
     <AlertCircle size={15} aria-hidden="true"/>
     <span>检测到该文件已有远程变更，建议先在「详情」中执行只读核对，避免重复移动。</span>
    </div>}
   </section>

   <section className="remap-search-section" aria-label="TMDB 搜索">
    <div className="remap-search-bar-row">
     <form className="remap-search-form" onSubmit={handleSearchSubmit}>
      <Search size={16} aria-hidden="true"/>
      <input
       ref={searchInputRef}
       type="search"
       value={query}
       maxLength={100}
       disabled={submitting}
       onChange={e=>setQuery(e.target.value)}
       placeholder="输入中文片名、原名或关键词实时检索 TMDB…"
       aria-label="搜索 TMDB 影视"
      />
      <button type="submit" className="remap-search-btn" disabled={submitting||searching||!query.trim()}>
       {searching?<Loader2 size={14} className="remap-spin"/>:'搜索'}
      </button>
     </form>
     <div className="remap-type-segmented" role="group" aria-label="影视类型筛选">
      {([['all','全部'],['movie','电影'],['tv','剧集']] as const).map(([key,label])=>
       <button
        key={key}
        type="button"
        className={'remap-type-btn'+(category===key?' is-active':'')}
        aria-pressed={category===key}
        disabled={submitting}
        onClick={()=>setCategory(key)}
       >{label}</button>
      )}
     </div>
    </div>

    {searchError&&<p className="error remap-inline-alert" role="alert">{searchError}</p>}

    <div className="remap-candidate-list" role="listbox" aria-label="TMDB 候选作品">
     {searching&&candidates.length===0&&<div className="remap-empty-hint"><Loader2 size={16} className="remap-spin"/><span>正在实时检索 TMDB…</span></div>}
     {!searching&&hasSearched&&candidates.length===0&&!searchError&&<div className="remap-empty-hint"><span>未找到匹配作品，请简化关键词或切换电影 / 剧集筛选。</span></div>}
     {!searching&&!hasSearched&&candidates.length===0&&<div className="remap-empty-hint"><span>输入片名关键词，点击候选海报即可选中。</span></div>}
     {candidates.map(item=>{
      const active=selected?.media_type===item.media_type&&selected?.tmdb_id===item.tmdb_id;
      return <button
       key={item.media_type+':'+item.tmdb_id}
       type="button"
       role="option"
       aria-selected={active}
       disabled={submitting}
       className={'remap-candidate-item'+(active?' is-selected':'')}
       onClick={()=>{setSelected(item);setSubmitError('');}}
      >
       <span className="remap-candidate-poster" aria-hidden="true">
        {item.poster
         ?<img src={'https://image.tmdb.org/t/p/w92'+item.poster} alt="" loading="lazy" decoding="async"/>
         :item.media_type==='tv'?<Clapperboard size={18}/>:<Film size={18}/>}
       </span>
       <span className="remap-candidate-meta">
        <strong title={item.title}>{item.title}</strong>
        <small>
         <span className={'remap-kind-pill '+(item.media_type==='tv'?'is-tv':'is-movie')}>{item.media_type==='tv'?'剧集':'电影'}</span>
         <span>{item.year||'年份未知'}</span>
         <span>TMDB {item.tmdb_id}</span>
         {typeof item.score==='number'&&item.score>0&&<span>★ {item.score.toFixed(1)}</span>}
        </small>
       </span>
       <span className="remap-candidate-check" aria-hidden="true">{active?<Check size={16}/>:<span className="remap-candidate-choose">选择</span>}</span>
      </button>;
     })}
    </div>
   </section>

   {selected&&<section className="remap-selected-panel" aria-label="已选影视与季集设置">
    <div className="remap-selected-summary">
     <Sparkles size={16} aria-hidden="true"/>
     <div className="remap-selected-copy">
      <strong>已选中：{selected.title}</strong>
      <small>{selected.media_type==='tv'?'剧集':'电影'}{selected.year?` · ${selected.year}`:''} · TMDB {selected.tmdb_id}</small>
     </div>
     <button type="button" className="remap-clear-selected" disabled={submitting} onClick={()=>{setSelected(null);setSubmitError('');}}>重选</button>
    </div>

    <RecognitionRules key={selected.tmdb_id} initial={{alias:guessInitialQuery(row),tmdb_id:selected.tmdb_id,media_type:selected.media_type}}/>
    {selected.media_type==='tv'&&<div className="remap-tv-options">
     <div className="remap-season-row">
      <span className="remap-field-label">指定季号（可选）</span>
      <div className="remap-season-pills" role="group" aria-label="快速选择季号">
       <button type="button" className={'remap-season-pill'+(seasonInput===''?' is-active':'')} disabled={submitting} onClick={()=>setSeasonInput('')}>自动识别</button>
       {quickSeasons.map(num=>
        <button
         key={num}
         type="button"
         className={'remap-season-pill'+(seasonInput===String(num)?' is-active':'')}
         disabled={submitting}
         onClick={()=>setSeasonInput(String(num))}
        >第 {num} 季</button>
       )}
      </div>
     </div>
     <div className="remap-tv-inputs">
      <label className="remap-input-box">
       <span>季号 (Season)</span>
       <input
        type="number"
        min={0}
        max={999}
        step={1}
        disabled={submitting}
        value={seasonInput}
        onChange={e=>setSeasonInput(e.target.value)}
        placeholder="留空自动识别，如 1"
       />
      </label>
      {showAdvanced?<>
       <label className="remap-input-box">
        <span>指定集号（可选）</span>
        <input
         type="number"
         min={1}
         max={9999}
         step={1}
         disabled={submitting}
         value={episodeInput}
         onChange={e=>setEpisodeInput(e.target.value)}
         placeholder="留空按文件名解析"
        />
       </label>
       <label className="remap-input-box">
        <span>集数偏移（可选）</span>
        <input
         type="number"
         min={-999}
         max={999}
         step={1}
         disabled={submitting}
         value={offsetInput}
         onChange={e=>setOffsetInput(e.target.value)}
         placeholder="如 -12 / +1"
        />
       </label>
      </>:<button type="button" className="remap-advanced-toggle" disabled={submitting} onClick={()=>setShowAdvanced(true)}>展开集号 / 集数偏移设置</button>}
     </div>
    </div>}
   </section>}

   {submitError&&<p className="error remap-inline-alert" role="alert">{submitError}</p>}
   {submitting&&<div className="remap-progress-banner" role="status"><Loader2 size={16} className="remap-spin"/><span>正在执行 115 重命名、目录入库与 Emby 刷新，请稍候…</span></div>}
  </div>

  <div className="dialog-foot remap-dialog-foot">
   <button type="button" disabled={submitting} onClick={close}>取消</button>
   <button
    type="button"
    className="primary remap-confirm-btn"
    disabled={!selected||submitting}
    onClick={()=>void handleConfirmRemap()}
   >
    {submitting?<><Loader2 size={15} className="remap-spin"/><span>正在重新入库…</span></>:<><Wand2 size={15}/><span>确认并重新入库</span></>}
   </button>
  </div>
 </dialog>;
}
