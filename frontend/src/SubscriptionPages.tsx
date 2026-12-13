import {MoreActions} from './MoreActions';
import {useCallback,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Link,useSearchParams} from 'react-router-dom';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {AlertTriangle,Bookmark,CalendarDays,CheckCheck,ClipboardCheck,Clock,Copy,List,MoonStar,RefreshCw,Search,Sparkles,Users,X} from 'lucide-react';
import copy from 'copy-to-clipboard';
import {api,visibleRequests,type CalendarItem,type QueryDomain,type RunOptions,type Subscription,type SubscriptionSchedule,type MediaRequest,type RequestTracking} from './api';
import {Loading} from './Loading';
import {MediaPoster,SubscriptionCover} from './MediaPoster';
import {jobReason} from './JobDetail';
import {StatusBadge} from './StatusBadge';
import {SubscriptionCalendarView} from './SubscriptionCalendar';
import {EmptyState,IosSwitch,useToast} from './themes/LiquidGlassPrimitives';

export {MediaPoster,SubscriptionCover};

function compactIssueLabel(state:string|undefined,message:string):string{
 if(state==='quality_waiting')return '等待目标画质';
 if(/Authentication|auth|401|认证|登录|会话|Cookie/i.test(message))return '认证异常';
 if(/timeout|timed out|network|connect|超时|网络|连接/i.test(message))return '连接异常';
 if(/未通过|失败/.test(message))return '核对失败';
 return '核对异常';
}

function SubscriptionIssueBadge({state,message}:{state:'check_error'|'quality_waiting';message:string}){
 const showToast=useToast();
 const isError=state==='check_error';
 const shortLabel=compactIssueLabel(state,message);
 const triggerRef=useRef<HTMLButtonElement>(null);
 const popoverRef=useRef<HTMLDivElement>(null);
 const closeTimer=useRef<number|null>(null);
 const [hovered,setHovered]=useState(false);
 const [pinned,setPinned]=useState(false);
 const [pos,setPos]=useState<{top:number;left:number;placement:'top'|'bottom'}|null>(null);
 const open=hovered||pinned;

 const cancelClose=useCallback(()=>{
  if(closeTimer.current!==null){window.clearTimeout(closeTimer.current);closeTimer.current=null;}
 },[]);

 const scheduleClose=useCallback(()=>{
  cancelClose();
  closeTimer.current=window.setTimeout(()=>setHovered(false),160);
 },[cancelClose]);

 const updatePosition=useCallback(()=>{
  const trigger=triggerRef.current;
  if(!trigger)return;
  const rect=trigger.getBoundingClientRect();
  const margin=12;
  const maxWidth=Math.min(340,window.innerWidth-margin*2);
  const estHeight=popoverRef.current?.offsetHeight||132;
  const spaceBelow=window.innerHeight-rect.bottom-margin;
  const spaceAbove=rect.top-margin;
  const placement=spaceBelow>=estHeight||spaceBelow>=spaceAbove?'bottom':'top';
  let left=rect.left;
  if(left+maxWidth>window.innerWidth-margin)left=window.innerWidth-margin-maxWidth;
  if(left<margin)left=margin;
  const top=placement==='bottom'
   ?Math.min(window.innerHeight-estHeight-margin,rect.bottom+8)
   :Math.max(margin,rect.top-estHeight-8);
  setPos({top,left,placement});
 },[]);

 useLayoutEffect(()=>{
  if(!open)return;
  updatePosition();
  const raf=window.requestAnimationFrame(updatePosition);
  return()=>window.cancelAnimationFrame(raf);
 },[open,updatePosition,message]);

 useEffect(()=>{
  if(!open)return;
  const onScrollOrResize=()=>updatePosition();
  const onKeyDown=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){setPinned(false);setHovered(false);triggerRef.current?.focus();}
  };
  const onPointerDown=(e:PointerEvent)=>{
   const target=e.target as Node|null;
   if(target&&(triggerRef.current?.contains(target)||popoverRef.current?.contains(target)))return;
   setPinned(false);setHovered(false);
  };
  window.addEventListener('resize',onScrollOrResize);
  window.addEventListener('scroll',onScrollOrResize,true);
  document.addEventListener('keydown',onKeyDown);
  document.addEventListener('pointerdown',onPointerDown);
  return()=>{
   window.removeEventListener('resize',onScrollOrResize);
   window.removeEventListener('scroll',onScrollOrResize,true);
   document.removeEventListener('keydown',onKeyDown);
   document.removeEventListener('pointerdown',onPointerDown);
  };
 },[open,updatePosition]);

 useEffect(()=>()=>cancelClose(),[cancelClose]);

 async function handleCopy(){
  try{
   if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(message);showToast('已复制完整错误信息','success');return;}
  }catch{/* fallback below */}
  const ok=await Promise.resolve(copy(message,{format:'text/plain'}));
  if(ok)showToast('已复制完整错误信息','success');
  else showToast('复制失败，请手动选中文本','warning');
 }

 return <div className="subscription-issue-slot">
  <button
   ref={triggerRef}
   type="button"
   className={'subscription-issue-pill'+(isError?' is-error':' is-warning')+(pinned?' is-pinned':'')}
   aria-expanded={open}
   aria-haspopup="dialog"
   aria-label={`${shortLabel}：查看完整说明`}
   onMouseEnter={()=>{cancelClose();setHovered(true);}}
   onMouseLeave={scheduleClose}
   onFocus={()=>{cancelClose();setHovered(true);}}
   onBlur={e=>{
    const next=e.relatedTarget as Node|null;
    if(next&&popoverRef.current?.contains(next))return;
    if(!pinned)scheduleClose();
   }}
   onClick={e=>{e.stopPropagation();cancelClose();setPinned(v=>!v);}}
  >
   {isError?<AlertTriangle size={12} aria-hidden="true"/>:<Clock size={12} aria-hidden="true"/>}
   <span>{shortLabel}</span>
  </button>
  {open&&typeof document!=='undefined'&&createPortal(
   <div
    ref={popoverRef}
    role="dialog"
    aria-label={isError?'订阅核对异常详情':'等待目标画质说明'}
    className={'subscription-issue-popover'+(isError?' is-error':' is-warning')+(pos?` is-${pos.placement}`:'')}
    style={pos?{top:`${pos.top}px`,left:`${pos.left}px`}:{top:'-9999px',left:'-9999px'}}
    onMouseEnter={()=>{cancelClose();setHovered(true);}}
    onMouseLeave={()=>{if(!pinned)scheduleClose();}}
   >
    <div className="subscription-issue-popover-head">
     <span className="subscription-issue-popover-title">
      {isError?<AlertTriangle size={14} aria-hidden="true"/>:<Clock size={14} aria-hidden="true"/>}
      <strong>{isError?`${shortLabel} · 完整信息`:'画质等待说明'}</strong>
     </span>
     <div className="subscription-issue-popover-tools">
      <button type="button" className="subscription-issue-popover-btn" aria-label="复制完整信息" title="复制完整信息" onClick={()=>void handleCopy()}><Copy size={13} aria-hidden="true"/><span>复制</span></button>
      <button type="button" className="subscription-issue-popover-close" aria-label="关闭错误说明" onClick={()=>{setPinned(false);setHovered(false);}}><X size={13} aria-hidden="true"/></button>
     </div>
    </div>
    <p className="subscription-issue-popover-body">{message}</p>
   </div>,
   document.body
  )}
 </div>;
}

function formatListScheduleHint(sub:Subscription):{tone:string;text:string;title:string}|null{
 if(sub.status!=='active')return null;
 const s:SubscriptionSchedule|undefined=sub.schedule;
 if(!s)return null;
 if(sub.media.media_type==='movie'){
  if(s.state==='upcoming_silent'&&s.release_date){
   return {tone:'upcoming',text:`待上映 · ${s.release_date} · ${s.label}`,title:s.reason};
  }
  if(s.state==='airing_today'&&s.release_date){
   return {tone:'today',text:`今日上映 · ${s.label}`,title:s.reason};
  }
  return null;
 }
 const shortDate=s.next_air_date?s.next_air_date.slice(5):'';
 const timePart=s.air_time?` ${s.air_time}`:'';
 if(s.state==='waiting_air'&&shortDate){
  return {tone:'silent',text:`下集 ${shortDate}${timePart} · ${s.label}`,title:s.reason};
 }
 if(s.state==='airing_today'){
  return {tone:'today',text:`今日更新${timePart} · ${s.label}`,title:s.reason};
 }
 if(s.state==='missing_aired'){
  const airedPart=s.aired_episode_count!=null?`已播 ${s.aired_episode_count} 集 · `:'';
  return {tone:'missing',text:`${airedPart}${s.label}`,title:s.reason};
 }
 return null;
}

function SubscriptionEditFields({
 initialStatus,
 initialQuality,
 initialAirTime,
 isTv,
 onChange,
}:{
 initialStatus:string;
 initialQuality:string;
 initialAirTime:string;
 isTv:boolean;
 onChange:(next:{status:string;quality:string;airTime:string})=>void;
}){
 const [status,setStatus]=useState(initialStatus);
 const [quality,setQuality]=useState(initialQuality);
 const [airTime,setAirTime]=useState(initialAirTime);
 function update(next:{status?:string;quality?:string;airTime?:string}){
  const merged={status:next.status??status,quality:next.quality??quality,airTime:next.airTime??airTime};
  setStatus(merged.status);setQuality(merged.quality);setAirTime(merged.airTime);
  onChange(merged);
 }
 return <>
  <label>追踪状态<select value={status} onChange={e=>update({status:e.target.value})}><option value="active">追踪中</option><option value="paused">暂停</option></select></label>
  <label>目标质量<select value={quality} onChange={e=>update({quality:e.target.value})}>{['统一策略','1080p','2160p'].map(x=><option key={x}>{x}</option>)}</select></label>
  {isTv&&<div className="sub-airtime-field">
   <label>更新时间（几点，剧集可选）
    <div className="sub-airtime-input-row">
     <input type="time" value={airTime} onChange={e=>update({airTime:e.target.value})} aria-label="更新时间"/>
     {airTime&&<button type="button" className="button-soft" onClick={()=>update({airTime:''})}>清除</button>}
    </div>
   </label>
   <p className="sub-airtime-hint">留空则按 TMDB 播出日期 00:00 自动唤醒搜索；填写后（如 12:00）将在该时刻自动开搜。</p>
  </div>}
 </>;
}

type Open=(s:{title:string;body:ReactNode;action:()=>Promise<unknown>;label?:string;domains?:QueryDomain[]})=>void;
type Props={admin:boolean;busy:boolean;open:Open;run:(work:()=>Promise<unknown>,options?:RunOptions)=>Promise<void>};
type Timeline={decisions?:{title:string;at:number;total:number;items:{label:string;count:number}[]}[];events:{at:number;label:string;job?:number;error?:string}[];hint:string;next_check?:number;lookup:{matched_resources:number;queued_jobs:number;completed_jobs:number}};
function SubscriptionTimeline({sub,close}:{sub:Subscription;close:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{dialog.current?.showModal();},[]);
 const query=useQuery({queryKey:['subscription-timeline',sub.id],queryFn:({signal})=>api<Timeline>('/subscriptions/'+sub.id+'/timeline',{signal}),refetchInterval:30000});
 const data=query.data;
 const stamp=(n:number)=>new Date(n*1000).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
 return <dialog ref={dialog} className="resource-dialog resource-detail-dialog processing-record-dialog" aria-label="订阅进度" onCancel={close}>
  <div className="dialog-head"><div><small>订阅进度 · {sub.scope_label||'整部'} · {sub.quality}</small><h2>{sub.media.title}</h2></div><button className="icon-button" onClick={close} aria-label="关闭"><X/></button></div>
  <div className="dialog-body">
   {query.isPending&&<Loading count={3}/>}
   {query.error&&<p className="error">{query.error.message}</p>}
   {data&&<>
    <section className="panel"><h3>{data.hint}</h3>
     <p>匹配 {data.lookup.matched_resources} 条 · 排队或处理中 {data.lookup.queued_jobs} 条 · 已完成转存 {data.lookup.completed_jobs} 条</p>
     <p>入库 {sub.completion?.received??'待核对'} / {sub.completion?.expected??(sub.media.media_type==='movie'?1:'待确认')}{sub.completion?.library_received!=null?' · Emby 库存 '+sub.completion.library_received:''}</p>
     {!!sub.completion?.missing_episodes?.length&&<p>缺集 {sub.completion.missing_episodes.join('、')}</p>}
     {data.next_check&&<small>预计下次核对 {stamp(data.next_check)}</small>}
    </section>
    {data.decisions?.map(group=><section className="panel" key={group.title}>
     <h3>{group.title} · {group.total} 条</h3>
     <small>更新于 {stamp(group.at)}</small>
     {group.items.map(item=><p key={item.label} style={{display:'flex',justifyContent:'space-between',gap:12}}><span>{item.label}</span><strong>{item.count}</strong></p>)}
    </section>)}
    <h3>本轮订阅 · 近期记录</h3>
    {!data.events.length&&<p>暂无可用记录</p>}
    <ol className="subscription-events">{data.events.map((event,i)=><li key={i}>
     <time>{stamp(event.at)}</time><span>{event.label}{event.error&&event.error!=='result_unknown'&&<small style={{display:'block'}}>{jobReason('blocked',event.error)}</small>} {event.job&&<Link className="text-link" to={'/jobs?job='+event.job} onClick={close}>任务 #{event.job} →</Link>}</span>
    </li>)}</ol>
   </>}
  </div>
  <div className="dialog-foot"><button className="button-soft" disabled={query.isFetching} onClick={()=>void query.refetch()}>刷新记录</button><button className="primary" onClick={close}>关闭</button></div>
 </dialog>;
}

export function Subscriptions({admin,busy,open}:Props){
 const cache=useQueryClient(),showToast=useToast();
 const [searchParams,setSearchParams]=useSearchParams();
 const view=searchParams.get('view')==='calendar'?'calendar':'list';
 const query=useQuery({queryKey:['subscriptions'],queryFn:({signal})=>api<Subscription[]>('/subscriptions',{signal}),refetchInterval:q=>q.state.data?.some(s=>s.local_lookup?.queued_jobs||s.completion?.state==='checking')?10000:60000});
 const [q,setQ]=useState(''),[filter,setFilter]=useState('all'),[kind,setKind]=useState('all');
 const [timelineId,setTimelineId]=useState<number|null>(null);
 const timeline=timelineId?query.data?.find(x=>x.id===timelineId):undefined;
 const [expandedMissing,setExpandedMissing]=useState<Record<number,boolean>>({});
 const [rechecking,setRechecking]=useState<number|null>(null),[recheckError,setRecheckError]=useState('');
 const rows=query.data||[],visible=rows.filter(x=>(filter==='all'||x.status===filter)&&(kind==='all'||x.media.media_type===kind)&&(!q||x.media.title.toLowerCase().includes(q.toLowerCase())||x.media.year.includes(q)));
 const silentCount=rows.filter(x=>x.status==='active'&&x.schedule?.silent).length;

 function switchView(next:'list'|'calendar'){
  const params=new URLSearchParams(searchParams);
  if(next==='calendar')params.set('view','calendar');
  else params.delete('view');
  setSearchParams(params,{replace:true});
 }

 async function recheckTarget(target:{id:number;title:string}){
  setRechecking(target.id);setRecheckError('');
  try{
   await api('/subscriptions/'+target.id+'/recheck','POST');
   await Promise.all([
    cache.invalidateQueries({queryKey:['subscriptions']}),
    cache.invalidateQueries({queryKey:['subscription-calendar']}),
   ]);
   showToast(`已触发《${target.title}》立即核对`,'success');
  }catch(e){const msg=(e as Error).message;setRecheckError(msg);showToast(msg,'error');}
  finally{setRechecking(null);}
 }

 function openEditModal(target:{id:number;status:string;quality:string;mediaType:'movie'|'tv';airTime:string}){
  const draft={status:target.status,quality:target.quality,airTime:target.airTime};
  open({
   title:'修改订阅',
   domains:['subscriptions'],
   body:<SubscriptionEditFields
    initialStatus={draft.status}
    initialQuality={draft.quality}
    initialAirTime={draft.airTime}
    isTv={target.mediaType==='tv'}
    onChange={next=>{draft.status=next.status;draft.quality=next.quality;draft.airTime=next.airTime;}}
   />,
   action:()=>api('/subscriptions/'+target.id,'PATCH',{
    status:draft.status,
    quality:draft.quality,
    ...(target.mediaType==='tv'?{air_time:draft.airTime||null}:{}),
   }),
  });
 }

 function handleCalendarEditAirTime(item:CalendarItem){
  openEditModal({
   id:item.subscription_id,
   status:item.status,
   quality:item.quality,
   mediaType:item.media_type,
   airTime:item.air_time||'',
  });
 }

 return <>
  {timeline&&<SubscriptionTimeline sub={timeline} close={()=>setTimelineId(null)}/>}
  <div className="page-title">
   <div>
    <h1>{admin?'订阅管理':'我的订阅'}</h1>
    <p className="subtitle">电影入库后结束追踪，剧集按播出时间自动补齐。</p>
   </div>
   <Link className="button-link button-soft" to="/discover">发现影视 →</Link>
  </div>

  <div className="sub-view-bar">
   <div className="sub-view-segmented" role="tablist" aria-label="订阅视图切换">
    <button
     type="button"
     role="tab"
     aria-selected={view==='list'}
     className={'sub-view-tab'+(view==='list'?' is-active':'')}
     onClick={()=>switchView('list')}
    >
     <List size={15} aria-hidden="true"/>
     <span>订阅列表</span>
     {rows.length>0&&<span className="sub-view-tab-badge">{rows.length}</span>}
    </button>
    <button
     type="button"
     role="tab"
     aria-selected={view==='calendar'}
     className={'sub-view-tab'+(view==='calendar'?' is-active':'')}
     onClick={()=>switchView('calendar')}
    >
     <CalendarDays size={15} aria-hidden="true"/>
     <span>订阅日历</span>
     {silentCount>0&&<span className="sub-view-tab-badge" title="静默省流中">{silentCount}</span>}
    </button>
   </div>
  </div>

  {view==='calendar'?(
   <SubscriptionCalendarView
    admin={admin}
    busy={busy}
    recheckingId={rechecking}
    onRecheck={target=>void recheckTarget(target)}
    onEditAirTime={handleCalendarEditAirTime}
    onSwitchToList={()=>switchView('list')}
   />
  ):(
   <>
    <div className="subscription-summary"><div><Bookmark size={17}/><span>全部订阅<b>{rows.length}</b></span></div><div><CheckCheck size={17}/><span>追踪中<b>{rows.filter(x=>x.status==='active').length}</b></span></div><div><Users size={17}/><span>{admin?'关联关注':'我的关注'}<b>{admin?rows.reduce((n,x)=>n+x.followers,0):rows.length}</b></span></div></div>
    <section className="list-filter-panel"><label className="list-search"><Search size={17}/><input value={q} maxLength={100} onChange={e=>setQ(e.target.value)} placeholder="搜索订阅片名或年份" aria-label="搜索订阅"/></label><div className="expanded-filter-row"><span className="expanded-filter-label">状态</span><div className="expanded-filter-options">{[['all','全部'],['active','追踪中'],['paused','已暂停']].map(([k,v])=><button key={k} className={'filter-chip'+(filter===k?' selected':'')} onClick={()=>setFilter(k)}>{v}</button>)}</div></div><div className="expanded-filter-row"><span className="expanded-filter-label">类别</span><div className="expanded-filter-options">{[['all','全部'],['movie','电影'],['tv','剧集']].map(([k,v])=><button key={k} className={'filter-chip'+(kind===k?' selected':'')} onClick={()=>setKind(k)}>{v}</button>)}</div></div></section>
    {(query.error||recheckError)&&<p className="error" role="alert">{recheckError||query.error?.message}</p>}
    {query.isPending?<Loading kind="posters" count={6}/>:<div className="subscription-grid subscription-grid--manage">{visible.map(sub=>{
     const missing=sub.completion?.missing_episodes||[];
     const isExpanded=!!expandedMissing[sub.id];
     const shownMissing=isExpanded?missing:missing.slice(0,4);
     const issueState=sub.completion?.state==='check_error'||sub.completion?.state==='quality_waiting'?sub.completion.state:null;
     const issueMessage=issueState?(sub.completion?.message||(issueState==='check_error'?'核对异常，已保留订阅':'等待满足目标画质')):'';
     const receivedText=sub.completion?.received??'待核对';
     const expectedText=sub.media.media_type==='movie'?1:(sub.completion?.expected??'待确认');
     const unit=sub.media.media_type==='tv'?'集':'部';
     const scheduleHint=sub.local_lookup?.queued_jobs&&!sub.schedule?.silent?null:formatListScheduleHint(sub);
     const percent=typeof expectedText==='number'&&expectedText>0&&typeof receivedText==='number'?Math.min(100,Math.max(0,100*receivedText/expectedText)):null;
     const statusHint=sub.status==='paused'?'已暂停':issueState?null:sub.local_lookup?.queued_jobs?'等待转存':sub.completion?.state==='checking'?'正在核对':sub.completion?.missing_count?'正在补集':sub.local_lookup?.waiting_for_new_resources?'等待资源':sub.media.media_type==='tv'?'等待更新':'等待入库';
     return <article className="subscription-card subscription-card--horizontal" key={sub.id}>
      <Link className="subscription-cover" to={'/media/'+sub.media.media_type+'/'+sub.media.tmdb_id}><SubscriptionCover sub={sub} showKind={false}/></Link>
      <div className="subscription-card-body">
       <div className="subscription-card-head">
        <div className="subscription-card-title-row">
         <Link className="subscription-title-link" to={'/media/'+sub.media.media_type+'/'+sub.media.tmdb_id}><h3 title={sub.media.title}>{sub.media.title}</h3></Link>
         <span className="subscription-kind-badge">{sub.media.media_type==='movie'?'电影':'剧集'}</span>
        </div>
        {issueState&&issueMessage&&<SubscriptionIssueBadge state={issueState} message={issueMessage}/>}
       </div>
       <p className="subscription-meta">{sub.media.year||'年份待定'} · {sub.followers} 人关注 · {sub.scope_label&&sub.scope_label!=='整部'?sub.scope_label+' · ':''}{sub.quality}</p>
       <p className="subscription-progress">
        <span>入库 {receivedText} / {expectedText} {unit}{sub.completion?.library_received!=null&&sub.completion.library_received>0?` · Emby ${sub.completion.library_received} 集`:''}</span>
        {statusHint&&!scheduleHint&&<span className="subscription-progress-state">{statusHint}</span>}
       </p>
       {percent!==null&&<div className="subscription-meter" role="progressbar" aria-label="入库进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}><i style={{width:percent+'%'}}/></div>}
       {scheduleHint&&<div className="subscription-schedule-row">
        <span className={`subscription-schedule-pill tone-${scheduleHint.tone}`} title={scheduleHint.title}>
         {(scheduleHint.tone==='silent'||scheduleHint.tone==='upcoming')&&<MoonStar size={11} aria-hidden="true"/>}
         {scheduleHint.tone==='today'&&<Sparkles size={11} aria-hidden="true"/>}
         <span>{scheduleHint.text}</span>
        </span>
       </div>}
       {missing.length>0&&<div className="subscription-missing"><span className="subscription-missing-label">缺集</span><div className="subscription-missing-chips">{shownMissing.map(ep=><span key={ep}>{ep}</span>)}{missing.length>4&&<button type="button" className="subscription-missing-toggle" onClick={()=>setExpandedMissing(old=>({...old,[sub.id]:!old[sub.id]}))}>{isExpanded?'收起':`+${missing.length-4}`}</button>}</div></div>}
       <div className="subscription-card-actions">
        <button className="button-soft" type="button" onClick={()=>setTimelineId(sub.id)}>查看进度</button>
        <MoreActions label={sub.media.title}>
        {admin&&sub.status==='active'&&<button type="button" className="button-soft subscription-action-recheck" disabled={busy||rechecking===sub.id} onClick={()=>void recheckTarget({id:sub.id,title:sub.media.title})}><RefreshCw size={12} aria-hidden="true"/><span>{rechecking===sub.id?'核对中…':'立即核对'}</span></button>}
        {admin&&<button type="button" className="button-soft" disabled={busy} onClick={()=>openEditModal({id:sub.id,status:sub.status,quality:sub.quality,mediaType:sub.media.media_type,airTime:sub.schedule?.air_time||''})}>修改</button>}
        {(!admin||sub.mine)&&<button type="button" className="button-warning" disabled={busy} aria-label={'取消对'+sub.media.title+'的关注'} onClick={()=>open({title:'取消自己的订阅？',body:<p>只取消你对「{sub.media.title}」的关注，其他人的订阅和所有媒体文件保留。</p>,label:'取消订阅',action:()=>api('/subscriptions/'+sub.id+'/mine','DELETE')})}>取消关注</button>}
        {admin&&<button type="button" className="danger subscription-action-delete" disabled={busy} onClick={()=>open({title:'删除共享订阅？',body:<p>将影响 {sub.followers} 位关联用户。不会删除资源档案、115视频或STRM。</p>,label:'确认删除',action:()=>api('/subscriptions/'+sub.id,'DELETE')})}>删除共享订阅</button>}
        </MoreActions>
       </div>
      </div>
     </article>;
    })}</div>}
    {!query.isPending&&!query.error&&!visible.length&&<EmptyState icon={<Bookmark size={26}/>} title="暂无符合条件的订阅" description={rows.length?'试试调整筛选条件或清空搜索关键词。':'前往资源发现找到想看的影视并加入订阅追踪。'} action={!rows.length&&<Link className="button-link primary" to="/discover">去发现影视 →</Link>}/>}
   </>
  )}
 </>;
}
function trackingSummary(t:RequestTracking|null|undefined,mediaType:'movie'|'tv'){
 if(!t)return null;
 if(t.subscription_status==='paused')return {tone:'paused',label:'追踪已暂停'};
 if(t.state==='check_error')return {tone:'warning',label:'核对异常'};
 if(t.missing_count&&t.missing_count>0)return {tone:'tracking',label:`追踪中 · 缺 ${t.missing_count} 集`};
 if(t.received!=null&&t.expected!=null&&t.expected>0)return {tone:'tracking',label:`入库 ${t.received}/${t.expected} ${mediaType==='tv'?'集':'部'}`};
 return {tone:'tracking',label:'订阅追踪中'};
}
export function Requests({admin,busy,run,open}:Props){
 const showToast=useToast();
 const query=useQuery({queryKey:['requests'],queryFn:({signal})=>api<MediaRequest[]>('/requests',{signal}),select:visibleRequests,refetchInterval:q=>q.state.data?.some(r=>r.status==='pending')?5000:false});
 const review=useQuery({queryKey:['review-config'],enabled:admin,queryFn:({signal})=>api<{enabled:boolean;worker_error?:string}>('/settings/review',{signal}),refetchInterval:15000});
 const [filter,setFilter]=useState('all'),[search,setSearch]=useState('');
 const rows=query.data||[];
 const visible=rows.filter(r=>(filter==='all'||r.status===filter)&&(!search||r.media.title.toLowerCase().includes(search.toLowerCase())||r.user.toLowerCase().includes(search.toLowerCase())));
 return <><div className="page-title"><div><h1>{admin?'订阅审核':'申请记录'}</h1><p className="subtitle">待审申请与处理记录</p></div><button className="button-soft" disabled={query.isFetching} onClick={()=>query.refetch()}>刷新记录</button></div><div className="review-dashboard"><div className="review-stat-grid">{[['pending','待审核'],['approved','已通过'],['rejected','已拒绝']].map(([key,title])=><button className={'review-stat review-stat-'+key} key={key} onClick={()=>setFilter(key)}><span>{title}</span><b>{rows.filter(x=>x.status===key).length}</b></button>)}</div>{admin&&<section className="review-auto-compact"><div><h3>自动审核</h3><small>未入库时自动通过，查询异常转人工审核。</small></div><div className="review-auto-switch"><span>{review.data?.enabled?'已开启':'已关闭'}</span><IosSwitch ariaLabel="自动审核订阅" checked={review.data?.enabled||false} disabled={busy||review.isPending||!!review.error} onChange={next=>void run(async()=>{await api('/settings/review','PUT',{enabled:next});showToast(next?'已开启自动审核':'已关闭自动审核','success');})}/></div></section>}</div>{admin&&(review.error||review.data?.worker_error)&&<p className="error">{review.error?.message||review.data?.worker_error}</p>}<section className="review-toolbar"><label className="list-search"><Search size={17}/><input value={search} maxLength={100} onChange={e=>setSearch(e.target.value)} placeholder="搜索影视或申请人" aria-label="搜索审核记录"/></label><div className="expanded-filter-options">{[['all','全部'],['pending','待审核'],['approved','已通过'],['rejected','已拒绝']].map(([k,v])=><button key={k} className={'filter-chip'+(filter===k?' selected':'')} onClick={()=>setFilter(k)}>{v}</button>)}</div></section>{query.error&&<p className="error">{query.error.message}</p>}{query.isPending?<Loading count={4}/>:<div className="request-card-grid">{visible.map(r=>{
  const badge=r.status==='approved'?trackingSummary(r.tracking,r.media.media_type):null;
  return <article className="request-card" key={r.id}><Link className="request-card-cover" aria-label={r.media.title+" 的影视详情"} to={'/media/'+r.media.media_type+'/'+r.media.tmdb_id}><MediaPoster media={r.media} iconOnly/></Link><div className="request-card-info"><Link to={'/media/'+r.media.media_type+'/'+r.media.tmdb_id}><h3>{r.media.title}</h3></Link><p>{r.media.year||'年份未提供'} · {r.media.media_type==='movie'?'电影':'剧集'}</p><div className="request-status-row"><StatusBadge status={r.status} label={{pending:'待审核',approved:'已通过',rejected:'已拒绝'}[r.status]||r.status}/>{badge&&<span className={'request-tracking-chip tone-'+badge.tone}>{badge.label}</span>}</div><div className="request-applicant"><span>{r.user.slice(0,1).toUpperCase()}</span>申请人 {r.user}<small>#{r.id}</small></div></div><div className="request-card-note">{r.rejection?<p className="error">拒绝原因：{r.rejection}</p>:r.auto_review&&(r.status==='pending'||r.auto_review.state==='approved')?<p>{r.auto_review.state==='approved'?'自动审核通过':r.auto_review.reason}</p>:r.reason?<p>{r.reason}</p>:<p>{r.status==='pending'?'等待审核后开始追踪':r.status==='approved'?'申请已通过，正在持续追踪入库':'申请已处理'}</p>}</div><div className="request-card-actions"><Link className="text-link" to={'/media/'+r.media.media_type+'/'+r.media.tmdb_id}>影视详情 →</Link>{r.status==='approved'&&<Link className="text-link" to="/subscriptions">{admin?'查看订阅':'我的订阅'} →</Link>}{r.status==='approved'&&<Link className="text-link" to="/library">打开媒体库 →</Link>}{admin&&r.status==='pending'&&<><button className="button-success" disabled={busy} onClick={()=>void run(async()=>{await api('/requests/'+r.id+'/decision','POST',{action:'approve'});showToast(`已批准《${r.media.title}》的申请`,'success');})}>通过</button><button className="danger" disabled={busy} onClick={()=>{let reason='';open({title:'拒绝订阅申请',body:<label>拒绝原因<textarea maxLength={1000} required onChange={e=>reason=e.target.value}/></label>,action:async()=>{await api('/requests/'+r.id+'/decision','POST',{action:'reject',reason});showToast(`已拒绝《${r.media.title}》的申请`,'info');}});}}>拒绝</button></>}</div></article>;
 })}</div>}{!query.isPending&&!query.error&&!visible.length&&<EmptyState icon={<ClipboardCheck size={26}/>} title="暂无符合条件的申请" description={admin?'普通用户提交的订阅申请会展示在这里等待审核。':'你可以在资源发现中向管理员申请想看的影视。'} action={!admin&&<Link className="button-link primary" to="/discover">去发现影视 →</Link>}/>}</>;
}
