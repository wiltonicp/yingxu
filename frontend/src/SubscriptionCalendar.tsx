import {useCallback,useEffect,useMemo,useRef,useState,type WheelEvent} from 'react';
import {Link} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {
 Calendar,
 CalendarDays,
 ChevronLeft,
 ChevronRight,
 Clock,
 Compass,
 Film,
 MoonStar,
 RefreshCw,
 Sparkles,
 Tv,
} from 'lucide-react';
import {
 api,
 type CalendarDay,
 type CalendarItem,
 type ScheduleState,
 type SubscriptionCalendar,
} from './api';
import {Loading} from './Loading';
import {MediaPoster} from './MediaPoster';
import {EmptyState} from './themes/LiquidGlassPrimitives';
import './SubscriptionCalendar.css';

type MediaFilter='all'|'tv'|'movie';

function formatMonthDay(iso:string|null|undefined):string{
 if(!iso)return '';
 const parts=iso.split('-');
 if(parts.length!==3)return iso;
 const month=Number(parts[1]),day=Number(parts[2]);
 if(!Number.isFinite(month)||!Number.isFinite(day))return iso;
 return `${month}月${day}日`;
}

function scheduleTone(state:ScheduleState):string{
 switch(state){
  case 'airing_today':return 'today';
  case 'waiting_air':return 'silent';
  case 'upcoming_silent':return 'upcoming';
  case 'missing_aired':return 'missing';
  case 'ended':return 'ended';
  default:return 'neutral';
 }
}

function badgeLabel(item:CalendarItem):string{
 if(item.schedule_state==='missing_aired')return '缺集补齐';
 return item.schedule_label||'追踪中';
}

function formatDayEpisodeLine(item:CalendarItem):string{
 if(item.media_type==='movie'){
  if(item.days_until===0)return '今日上映 · 电影';
  return '待上映电影';
 }
 const code=item.episode_code
  ||(item.episode_number!=null
   ?(item.season_number!=null
    ?`S${String(item.season_number).padStart(2,'0')}E${String(item.episode_number).padStart(2,'0')}`
    :`E${String(item.episode_number).padStart(2,'0')}`)
   :(item.next_episode_number!=null
    ?(item.next_season_number!=null
     ?`S${String(item.next_season_number).padStart(2,'0')}E${String(item.next_episode_number).padStart(2,'0')}`
     :`E${String(item.next_episode_number).padStart(2,'0')}`)
    :'新剧集'));
 const parts=[code];
 if(item.air_time)parts.push(item.air_time);
 return parts.join(' · ');
}

function formatPosterProgress(item:CalendarItem):string{
 if(item.media_type==='movie'){
  if(item.days_until===0)return `${item.quality} · ${item.followers} 人关注`;
  if(item.days_until!=null&&item.days_until>0)return `还有 ${item.days_until} 天上映`;
  return `${item.quality} · ${item.followers} 人关注`;
 }
 const received=item.received??0;
 const total=item.total_episodes;
 const aired=item.aired_episode_count;
 if(item.schedule_state==='missing_aired'&&item.missing_count>0){
  if(total!=null)return `入库 ${received} / ${total} 集 · 缺 ${item.missing_count} 集`;
  if(aired!=null)return `入库 ${received} / 已播 ${aired} 集 · 缺 ${item.missing_count} 集`;
  return `缺 ${item.missing_count} 集补齐中`;
 }
 if(total!=null)return `入库 ${received} / ${total} 集`;
 if(aired!=null)return `入库 ${received} / 已播 ${aired} 集`;
 return item.received!=null?`已入库 ${item.received} 集`:'等待库存核对';
}

function dayCountForFilter(day:CalendarDay,filter:MediaFilter):number{
 if(filter==='tv')return day.tv_count;
 if(filter==='movie')return day.movie_count;
 return day.total_count;
}

function dayItemsForFilter(day:CalendarDay,filter:MediaFilter):CalendarItem[]{
 if(filter==='all')return day.items;
 return day.items.filter(item=>item.media_type===filter);
}

function formatSelectedHeading(day:CalendarDay):string{
 if(day.is_today)return `今天 · ${day.month_day_label} · ${day.weekday_label}`;
 if(day.is_yesterday)return `昨天 · ${day.month_day_label} · ${day.weekday_label}`;
 if(day.offset===1)return `明天 · ${day.month_day_label} · ${day.weekday_label}`;
 return `${day.month_day_label} · ${day.weekday_label}`;
}

function formatSelectedMeta(day:CalendarDay,filter:MediaFilter):string{
 if(filter==='tv'){
  return day.tv_count>0?`${day.tv_count} 部剧集更新`:'暂无剧集排期更新';
 }
 if(filter==='movie'){
  return day.movie_count>0?`${day.movie_count} 部电影上映`:'暂无电影上映排期';
 }
 const parts:string[]=[];
 if(day.tv_count>0)parts.push(`${day.tv_count} 部剧集`);
 if(day.movie_count>0)parts.push(`${day.movie_count} 部电影`);
 return parts.length?parts.join(' · '):'暂无排期更新';
}

type Props={
 admin:boolean;
 busy:boolean;
 recheckingId:number|null;
 onRecheck:(item:{id:number;title:string})=>void;
 onEditAirTime:(item:CalendarItem)=>void;
 onSwitchToList:()=>void;
};

function CalendarPosterCard({
 item,
 admin,
 busy,
 rechecking,
 onRecheck,
 onEditAirTime,
}:{
 item:CalendarItem;
 admin:boolean;
 busy:boolean;
 rechecking:boolean;
 onRecheck:()=>void;
 onEditAirTime:()=>void;
}){
 const tone=scheduleTone(item.schedule_state);
 const detailHref=`/media/${item.media_type}/${item.tmdb_id}`;
 const epLine=formatDayEpisodeLine(item);
 const epTooltip=item.episode_name
  ?`${epLine} · ${item.episode_name}`
  :item.is_projected
   ?`${epLine}（按周播周期推算）`
   :epLine;

 return <article className={`sub-cal-poster-card tone-${tone}`} data-testid={`cal-card-${item.media_type}-${item.subscription_id}`}>
  <Link className="sub-cal-poster-media" to={detailHref} aria-label={`${item.title} 详情`}>
   <MediaPoster media={{title:item.title,poster:item.poster}} iconOnly/>
   <span className="sub-cal-poster-scrim" aria-hidden="true"/>
   <span className="sub-cal-poster-kind">{item.media_type==='tv'?'剧集':'电影'}</span>
   <span className={`sub-cal-poster-state state-${tone}`} title={item.reason}>
    {item.silent&&<MoonStar size={10} aria-hidden="true"/>}
    {item.schedule_state==='airing_today'&&<Sparkles size={10} aria-hidden="true"/>}
    <span>{badgeLabel(item)}</span>
   </span>
  </Link>

  <div className="sub-cal-poster-body">
   <Link className="sub-cal-poster-title" to={detailHref} title={item.title}>{item.title}</Link>
   <p className="sub-cal-poster-ep" title={epTooltip}>
    <span className="sub-cal-poster-ep-text">{epLine}</span>
    {item.is_projected&&<em className="sub-cal-projected-tag">预计</em>}
   </p>
   <p className="sub-cal-poster-progress" title={formatPosterProgress(item)}>{formatPosterProgress(item)}</p>

   {admin&&<div className="sub-cal-poster-actions">
    {item.media_type==='tv'&&(
     <button
      type="button"
      className="sub-cal-card-btn"
      disabled={busy}
      onClick={onEditAirTime}
      title={item.air_time?`自定义开搜时刻：${item.air_time}`:'设置自定义播出时刻'}
     >
      <Clock size={11} aria-hidden="true"/>
      <span>{item.air_time||'设时刻'}</span>
     </button>
    )}
    <button
     type="button"
     className="sub-cal-card-btn"
     disabled={busy||rechecking}
     onClick={onRecheck}
     title="立即核对订阅进度"
    >
     <RefreshCw size={11} className={rechecking?'spin':''} aria-hidden="true"/>
     <span>{rechecking?'核对中':item.media_type==='tv'?'核对':'立即核对'}</span>
    </button>
   </div>}
  </div>
 </article>;
}

function ResidentItemCard({
 item,
 admin,
 busy,
 rechecking,
 onRecheck,
 onEditAirTime,
}:{
 item:CalendarItem;
 admin:boolean;
 busy:boolean;
 rechecking:boolean;
 onRecheck:()=>void;
 onEditAirTime:()=>void;
}){
 const tone=scheduleTone(item.schedule_state);
 const detailHref=`/media/${item.media_type}/${item.tmdb_id}`;
 const targetDate=item.media_type==='movie'?item.release_date:item.next_air_date;
 const subLine=item.media_type==='movie'
  ?(targetDate
   ?`${targetDate}${item.days_until!=null&&item.days_until>0?` · 还有 ${item.days_until} 天`:''}`
   :`${item.quality} · 持续追踪资源`)
  :(targetDate
   ?`${targetDate}${item.episode_code?` · ${item.episode_code}`:''}${item.days_until!=null&&item.days_until>0?` · 还有 ${item.days_until} 天`:''}`
   :formatPosterProgress(item));

 return <article className={`sub-cal-resident-card tone-${tone}`} data-testid={`cal-resident-${item.media_type}-${item.subscription_id}`}>
  <Link className="sub-cal-resident-poster" to={detailHref} aria-label={`${item.title} 详情`}>
   <MediaPoster media={{title:item.title,poster:item.poster}} iconOnly/>
  </Link>
  <div className="sub-cal-resident-main">
   <div className="sub-cal-resident-head">
    <Link className="sub-cal-resident-title" to={detailHref} title={item.title}>{item.title}</Link>
    <span className={`sub-cal-badge sub-cal-badge--${tone}`} title={item.reason}>
     {item.silent&&<MoonStar size={10} aria-hidden="true"/>}
     {item.schedule_state==='airing_today'&&<Sparkles size={10} aria-hidden="true"/>}
     <span>{badgeLabel(item)}</span>
    </span>
   </div>
   <p className="sub-cal-resident-meta" title={subLine}>
    {item.media_type==='movie'?<Film size={12} aria-hidden="true"/>:<Tv size={12} aria-hidden="true"/>}
    <span>{subLine}</span>
   </p>
   {item.media_type==='tv'&&targetDate&&(
    <p className="sub-cal-resident-progress">{formatPosterProgress(item)}</p>
   )}
   {admin&&<div className="sub-cal-resident-actions">
    {item.media_type==='tv'&&(
     <button type="button" className="sub-cal-card-btn" disabled={busy} onClick={onEditAirTime}>
      <Clock size={11} aria-hidden="true"/>
      <span>{item.air_time?`时刻 ${item.air_time}`:'设时刻'}</span>
     </button>
    )}
    <button type="button" className="sub-cal-card-btn" disabled={busy||rechecking} onClick={onRecheck}>
     <RefreshCw size={11} className={rechecking?'spin':''} aria-hidden="true"/>
     <span>{rechecking?'核对中…':'立即核对'}</span>
    </button>
   </div>}
  </div>
 </article>;
}

export function SubscriptionCalendarView({
 admin,
 busy,
 recheckingId,
 onRecheck,
 onEditAirTime,
 onSwitchToList,
}:Props){
 const query=useQuery({
  queryKey:['subscription-calendar'],
  queryFn:({signal})=>api<SubscriptionCalendar>('/subscriptions/calendar',{signal}),
  refetchInterval:30000,
 });

 const [mediaFilter,setMediaFilter]=useState<MediaFilter>('all');
 const [selectedDate,setSelectedDate]=useState<string>('');
 const [canScrollLeft,setCanScrollLeft]=useState(false);
 const [canScrollRight,setCanScrollRight]=useState(false);

 const ribbonRef=useRef<HTMLDivElement>(null);
 const dayBtnRefs=useRef<Record<string,HTMLButtonElement|null>>({});
 const didInitialCenter=useRef(false);

 const data=query.data;
 const days=useMemo<CalendarDay[]>(()=>data?.days||[],[data]);

 // Default to today once data arrives (or if selectedDate no longer exists in window)
 useEffect(()=>{
  if(!days.length)return;
  if(!selectedDate||!days.some(d=>d.date===selectedDate)){
   const todayEntry=days.find(d=>d.is_today)||days[0];
   setSelectedDate(todayEntry.date);
  }
 },[days,selectedDate]);

 const updateScrollEdges=useCallback(()=>{
  const el=ribbonRef.current;
  if(!el){
   setCanScrollLeft(false);
   setCanScrollRight(false);
   return;
  }
  setCanScrollLeft(el.scrollLeft>6);
  setCanScrollRight(el.scrollLeft+el.clientWidth<el.scrollWidth-6);
 },[]);

 // Center selected date capsule smoothly inside the horizontal ribbon (without touching page scroll)
 useEffect(()=>{
  const scroller=ribbonRef.current;
  const target=selectedDate?dayBtnRefs.current[selectedDate]:null;
  if(!scroller||!target)return;
  const left=target.offsetLeft-(scroller.clientWidth-target.offsetWidth)/2;
  scroller.scrollTo({
   left:Math.max(0,left),
   behavior:didInitialCenter.current?'smooth':'auto',
  });
  didInitialCenter.current=true;
  const raf=window.requestAnimationFrame(updateScrollEdges);
  return()=>window.cancelAnimationFrame(raf);
 },[selectedDate,days.length,updateScrollEdges]);

 useEffect(()=>{
  updateScrollEdges();
  window.addEventListener('resize',updateScrollEdges);
  return()=>window.removeEventListener('resize',updateScrollEdges);
 },[updateScrollEdges,days.length]);

 const selectedIndex=useMemo(()=>{
  if(!days.length)return -1;
  const idx=days.findIndex(d=>d.date===selectedDate);
  return idx>=0?idx:Math.max(0,days.findIndex(d=>d.is_today));
 },[days,selectedDate]);

 const selectedDay=selectedIndex>=0?days[selectedIndex]:null;

 const filteredDayItems=useMemo(()=>{
  if(!selectedDay)return [];
  return dayItemsForFilter(selectedDay,mediaFilter);
 },[selectedDay,mediaFilter]);

 // Find next date with scheduled updates under the current filter
 const jumpTarget=useMemo<{day:CalendarDay;count:number;isForward:boolean}|null>(()=>{
  if(!days.length||selectedIndex<0)return null;
  for(let i=selectedIndex+1;i<days.length;i++){
   const cnt=dayCountForFilter(days[i],mediaFilter);
   if(cnt>0)return {day:days[i],count:cnt,isForward:true};
  }
  for(let i=selectedIndex-1;i>=0;i--){
   const cnt=dayCountForFilter(days[i],mediaFilter);
   if(cnt>0)return {day:days[i],count:cnt,isForward:false};
  }
  return null;
 },[days,selectedIndex,mediaFilter]);

 // Window headline count aligned with active type filter
 const windowHeadlineCount=useMemo(()=>{
  if(!data)return 0;
  if(mediaFilter==='tv')return data.summary.window_tv_titles??0;
  if(mediaFilter==='movie')return data.summary.window_movie_titles??0;
  return data.summary.window_scheduled_titles??0;
 },[data,mediaFilter]);

 // Far-future items (> 30 days) & resident/unscheduled items, filtered by active type filter
 const farItems=useMemo(()=>{
  if(!data)return [];
  const movies=data.far_upcoming_movies||[];
  const tvs=data.beyond_window_tv||[];
  const merged=[...movies,...tvs].sort((a,b)=>{
   const da=a.release_date||a.next_air_date||'9999-99-99';
   const db=b.release_date||b.next_air_date||'9999-99-99';
   return da.localeCompare(db)||a.title.localeCompare(b.title);
  });
  return mediaFilter==='all'?merged:merged.filter(x=>x.media_type===mediaFilter);
 },[data,mediaFilter]);

 const residentItems=useMemo(()=>{
  if(!data)return [];
  const base=data.unscheduled||data.unscheduled_tv||[];
  return mediaFilter==='all'?base:base.filter(x=>x.media_type===mediaFilter);
 },[data,mediaFilter]);

 function handleRibbonWheel(e:WheelEvent<HTMLDivElement>){
  const el=ribbonRef.current;
  if(!el)return;
  if(el.scrollWidth<=el.clientWidth+2)return;
  if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){
   el.scrollLeft+=e.deltaY;
   e.preventDefault();
   updateScrollEdges();
  }
 }

 function scrollRibbonBy(delta:number){
  const el=ribbonRef.current;
  if(!el)return;
  el.scrollBy({left:delta,behavior:'smooth'});
 }

 function stepDay(delta:number){
  if(selectedIndex<0)return;
  const nextIdx=selectedIndex+delta;
  if(nextIdx>=0&&nextIdx<days.length){
   setSelectedDate(days[nextIdx].date);
  }
 }

 function jumpToToday(){
  const todayEntry=days.find(d=>d.is_today);
  if(todayEntry)setSelectedDate(todayEntry.date);
 }

 if(query.isPending){
  return <Loading kind="posters" count={6}/>;
 }
 if(query.error){
  return <p className="error" role="alert">{query.error.message}</p>;
 }
 if(!data){
  return null;
 }

 const hasAnySubscription=data.items.length>0;

 return <div className="sub-cal-root" data-testid="subscription-calendar-view">
  <header className="sub-cal-topbar" role="region" aria-label="排期概览与筛选">
   <div className="sub-cal-topbar-left">
    <div className="sub-cal-topbar-title-row">
     <span className="sub-cal-topbar-icon" aria-hidden="true"><CalendarDays size={17}/></span>
     <h2 className="sub-cal-topbar-title">订阅排期日历</h2>
    </div>
    <div className="sub-cal-topbar-stats">
     <span className="sub-cal-stat-chip is-primary">
      未来 30 天 · 共 <b>{windowHeadlineCount}</b> 部{mediaFilter==='tv'?'剧集':mediaFilter==='movie'?'电影':'排期更新'}
     </span>
     <span className={`sub-cal-stat-chip${data.summary.silent_count>0?' is-silent':''}`}>
      <MoonStar size={12} aria-hidden="true"/>
      静默省流中 <b>{data.summary.silent_count}</b> 部
     </span>
    </div>
   </div>

   <div className="sub-cal-topbar-right">
    <div className="sub-cal-filter-seg" role="tablist" aria-label="媒体类型筛选">
     {([
      ['all','全部'],
      ['tv','剧集'],
      ['movie','电影'],
     ] as const).map(([value,label])=>(
      <button
       key={value}
       type="button"
       role="tab"
       aria-selected={mediaFilter===value}
       data-testid={`cal-filter-${value}`}
       className={`sub-cal-filter-btn${mediaFilter===value?' is-active':''}`}
       onClick={()=>setMediaFilter(value)}
      >
       {label}
      </button>
     ))}
    </div>
    <button
     type="button"
     className="sub-cal-refresh-btn"
     disabled={query.isFetching}
     onClick={()=>void query.refetch()}
     aria-label="刷新排期"
    >
     <RefreshCw size={13} className={query.isFetching?'spin':''} aria-hidden="true"/>
     <span>刷新</span>
    </button>
   </div>
  </header>

  {!hasAnySubscription?(
   <EmptyState
    icon={<CalendarDays size={26}/>}
    title="暂无活跃订阅排期"
    description="添加连载剧集或待上映电影订阅后，系统会自动同步 TMDB 排期，并在无更新期间智能静默省流。"
    action={<button type="button" className="primary" onClick={onSwitchToList}>查看订阅列表</button>}
   />
  ):(
   <>
    {/* Horizontal scrollable 31-day schedule ribbon */}
    <section className="sub-cal-ribbon-shell" aria-label="每日排期胶囊条">
     <button
      type="button"
      className={`sub-cal-ribbon-arrow is-left${canScrollLeft?'':' is-disabled'}`}
      disabled={!canScrollLeft}
      aria-label="向左滚动日期条"
      onClick={()=>scrollRibbonBy(-320)}
     >
      <ChevronLeft size={16} aria-hidden="true"/>
     </button>

     <div
      ref={ribbonRef}
      className="sub-cal-ribbon-track"
      role="tablist"
      aria-label="按日期选择排期"
      onScroll={updateScrollEdges}
      onWheel={handleRibbonWheel}
     >
      {days.map(day=>{
       const count=dayCountForFilter(day,mediaFilter);
       const active=selectedDay?.date===day.date;
       return <button
        key={day.date}
        ref={node=>{dayBtnRefs.current[day.date]=node;}}
        type="button"
        role="tab"
        aria-selected={active}
        data-testid={`cal-day-${day.date}`}
        className={`sub-cal-day-pill${day.is_today?' is-today':''}${active?' is-selected':''}${count>0?' has-updates':' is-empty'}${day.is_past?' is-past':''}`}
        onClick={()=>setSelectedDate(day.date)}
       >
        <span className="sub-cal-day-pill-top">
         <strong>{day.relative_label}</strong>
         {day.is_today&&<i className="sub-cal-day-today-dot" aria-hidden="true"/>}
        </span>
        <span className="sub-cal-day-pill-sub">
         <span>{day.weekday_label}</span>
         <span className="sub-cal-day-sep" aria-hidden="true">·</span>
         <em className={`sub-cal-day-count${count>0?' is-nonzero':''}`}>{count} 部</em>
        </span>
       </button>;
      })}
     </div>

     <button
      type="button"
      className={`sub-cal-ribbon-arrow is-right${canScrollRight?'':' is-disabled'}`}
      disabled={!canScrollRight}
      aria-label="向右滚动日期条"
      onClick={()=>scrollRibbonBy(320)}
     >
      <ChevronRight size={16} aria-hidden="true"/>
     </button>
    </section>

    {/* Main stage: Selected Date Heading + Daily Poster Wall */}
    {selectedDay&&(
     <section className="sub-cal-stage" aria-label="当日排期海报墙">
      <div className="sub-cal-date-nav">
       <button
        type="button"
        className="sub-cal-nav-circle"
        data-testid="cal-prev-day"
        disabled={selectedIndex<=0}
        aria-label="前一天"
        onClick={()=>stepDay(-1)}
       >
        <ChevronLeft size={18} aria-hidden="true"/>
       </button>

       <div className="sub-cal-date-center">
        <h3 className="sub-cal-date-title" data-testid="cal-selected-heading">{formatSelectedHeading(selectedDay)}</h3>
        <div className="sub-cal-date-meta-row">
         <span className="sub-cal-date-meta" data-testid="cal-selected-meta">{formatSelectedMeta(selectedDay,mediaFilter)}</span>
         {!selectedDay.is_today&&(
          <button
           type="button"
           className="sub-cal-today-btn"
           data-testid="cal-back-today"
           onClick={jumpToToday}
          >
           回到今天
          </button>
         )}
        </div>
       </div>

       <button
        type="button"
        className="sub-cal-nav-circle"
        data-testid="cal-next-day"
        disabled={selectedIndex<0||selectedIndex>=days.length-1}
        aria-label="后一天"
        onClick={()=>stepDay(1)}
       >
        <ChevronRight size={18} aria-hidden="true"/>
       </button>
      </div>

      {filteredDayItems.length>0?(
       <div className="sub-cal-poster-grid" data-testid="cal-poster-grid">
        {filteredDayItems.map(item=>(
         <CalendarPosterCard
          key={`${selectedDay.date}-${item.media_type}-${item.subscription_id}`}
          item={item}
          admin={admin}
          busy={busy}
          rechecking={recheckingId===item.subscription_id}
          onRecheck={()=>onRecheck({id:item.subscription_id,title:item.title})}
          onEditAirTime={()=>onEditAirTime(item)}
         />
        ))}
       </div>
      ):(
       <div className="sub-cal-empty-day" data-testid="cal-empty-day">
        <span className="sub-cal-empty-icon" aria-hidden="true"><Calendar size={22}/></span>
        <h4>{mediaFilter==='tv'?'当日暂无剧集更新':mediaFilter==='movie'?'当日暂无电影上映':'当日暂无排期更新'}</h4>
        <p>已追平剧集与未上映电影在无更新期间会自动静默省流，到点自动唤醒开搜。</p>
        {jumpTarget&&(
         <button
          type="button"
          className="sub-cal-jump-btn"
          data-testid="cal-jump-next"
          onClick={()=>setSelectedDate(jumpTarget.day.date)}
         >
          <Compass size={14} aria-hidden="true"/>
          <span>
           {jumpTarget.isForward?'跳到下一个更新日':'查看最近更新日'}（{jumpTarget.day.relative_label} · {jumpTarget.count} 部）
          </span>
         </button>
        )}
       </div>
      )}
     </section>
    )}

    {/* Distant future releases (> 30 days) */}
    {farItems.length>0&&(
     <section className="sub-cal-resident-panel" aria-label="远期排期专区">
      <div className="sub-cal-resident-section-head">
       <div className="sub-cal-resident-section-title">
        <Film size={15} aria-hidden="true"/>
        <h3>远期排期（30 天后）</h3>
        <span className="sub-cal-section-sub">上映 / 开播前自动静默省流</span>
       </div>
       <span className="sub-cal-count-chip">{farItems.length} 部</span>
      </div>
      <div className="sub-cal-resident-grid">
       {farItems.map(item=>(
        <ResidentItemCard
         key={`far-${item.media_type}-${item.subscription_id}`}
         item={item}
         admin={admin}
         busy={busy}
         rechecking={recheckingId===item.subscription_id}
         onRecheck={()=>onRecheck({id:item.subscription_id,title:item.title})}
         onEditAirTime={()=>onEditAirTime(item)}
        />
       ))}
      </div>
     </section>
    )}

    {/* Unscheduled / Missing-episode backfill resident section */}
    {residentItems.length>0&&(
     <section className="sub-cal-resident-panel" aria-label="缺集补齐与常驻追踪">
      <div className="sub-cal-resident-section-head">
       <div className="sub-cal-resident-section-title">
        <Tv size={15} aria-hidden="true"/>
        <h3>缺集补齐与常驻追踪</h3>
        <span className="sub-cal-section-sub">暂无明确下集日期，持续监控并补齐资源</span>
       </div>
       <span className="sub-cal-count-chip">{residentItems.length} 部</span>
      </div>
      <div className="sub-cal-resident-grid">
       {residentItems.map(item=>(
        <ResidentItemCard
         key={`resident-${item.media_type}-${item.subscription_id}`}
         item={item}
         admin={admin}
         busy={busy}
         rechecking={recheckingId===item.subscription_id}
         onRecheck={()=>onRecheck({id:item.subscription_id,title:item.title})}
         onEditAirTime={()=>onEditAirTime(item)}
        />
       ))}
      </div>
     </section>
    )}
   </>
  )}
 </div>;
}
