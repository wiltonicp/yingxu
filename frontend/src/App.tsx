import './simpleActions.css';
import './connectionSettings.css';
import {ThemeChooser} from './Theme';
import {AmbientStage, IosSwitch, useConfirm, useToast} from './themes/LiquidGlassPrimitives';
import {AccountPreferencesPanel, type ReadinessMenuBadge} from './AccountPreferencesPanel';
import {computeReadiness, ReadinessModal, useReadinessQuery} from './ReadinessModal';
import {NotificationCenter, useUnreadNotificationCount} from './NotificationCenter';
import {clearXiaoyingHistory,readXiaoyingPreferences} from './XiaoyingPreferences';
import {ManualProcessingTasks,submitProcessing} from './ManualProcessing';
import {ProcessingReceiptActions} from './ProcessingReceiptActions';
import {DEFAULT_WASHING_KEYS,policyUpdatePayload} from './processingPolicyForm';
import {StatusBadge} from './StatusBadge';
import {processingErrors,processingStates,processingSteps} from './processingLabels';
import {AuthPage} from './AuthPage';
import {useMobileLayout} from './authDevice';
import {useMobileViewport} from './useMobileViewport';
import {MobileInstallBanner, MobileInstallSheet} from './MobileInstallBanner';
import {Suspense, lazy, useEffect, useRef, useState, type FormEvent, type ReactNode} from 'react';
import {NavLink, Route, Routes, Navigate, useParams, useLocation, useNavigate} from 'react-router-dom';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {Bookmark, ChevronDown, ChevronLeft, Clapperboard, House, Search, User as UserIcon, X} from 'lucide-react';
import {Sidebar, isMeSubpage, meSubpageTitle, navigationGroups} from './Sidebar';
import {DirectoryPicker, type Directory} from './DirectoryPicker';
import {WashingComparison, type Comparison} from './WashingComparison';
import {Loading} from './Loading';
import {api, DOMAIN_QUERY_KEYS, setCsrf, type QueryDomain, type RunOptions, type User} from './api';

const AiFindPage = lazy(() => import('./AiFindPage'));
const OverviewPage = lazy(() => import('./OverviewPage').then(m => ({default: m.OverviewPage})));
const PersonalOverviewPage = lazy(() => import('./OverviewPage').then(m => ({default: m.PersonalOverviewPage})));
const DiscoverPage = lazy(() => import('./DiscoverPages').then(m => ({default: m.DiscoverPage})));
const MediaDetailPage = lazy(() => import('./DiscoverPages').then(m => ({default: m.MediaDetailPage})));
const LibraryPage = lazy(() => import('./LibraryPage').then(m => ({default: m.LibraryPage})));
const Subscriptions = lazy(() => import('./SubscriptionPages').then(m => ({default: m.Subscriptions})));
const Requests = lazy(() => import('./SubscriptionPages').then(m => ({default: m.Requests})));
function ProcessingRecordsRedirect(){
 const location=useLocation();
 const current=new URLSearchParams(location.search);
 const next=new URLSearchParams();
 const file=current.get('file')||current.get('q');
 if(file)next.set('q',file);
 const qs=next.toString();
 return <Navigate to={qs?'/jobs?'+qs:'/jobs'} replace/>;
}
const LogCenterPage = lazy(() => import('./ProcessingRecords').then(m => ({default: m.LogCenterPage})));
const Re0Page = lazy(() => import('./Re0Pages').then(m => ({default: m.Re0Page})));
const EmbyTraffic = lazy(()=>import('./EmbyTraffic'));
const EmbyPage = lazy(() => import('./EmbyPage').then(m => ({default: m.EmbyPage})));
const PluginsPage = lazy(() => import('./PluginsPage').then(m => ({default: m.PluginsPage})));
const UserManagement = lazy(() => import('./UserManagement').then(m => ({default: m.UserManagement})));
const JobsPage = lazy(() => import('./PipelinePages').then(m => ({default: m.JobsPage})));
const ChannelsPage = lazy(() => import('./PipelinePages').then(m => ({default: m.ChannelsPage})));
const ResourcesPage = lazy(() => import('./ResourcePages').then(m => ({default: m.ResourcesPage})));
const OutputPage = lazy(() => import('./OutputPage').then(m => ({default: m.OutputPage})));
const Drive115Page = lazy(() => import('./AuthorizationPages').then(m => ({default: m.Drive115Page})));
const TelegramNotificationsPage = lazy(() => import('./TelegramNotifications').then(m => ({default: m.TelegramNotificationsPage})));
const SystemUpdates = lazy(() => import('./SystemUpdates').then(m => ({default: m.SystemUpdates})));
const SystemBackup = lazy(() => import('./SystemBackup').then(m => ({default: m.SystemBackup})));
const UpdateNotification = lazy(() => import('./SystemUpdates').then(m => ({default: m.UpdateNotification})));
const MobileProfilePage = lazy(() => import('./MobileProfilePage').then(m => ({default: m.MobileProfilePage})));

function RouteFallback({fullscreen=false,label='正在加载页面…'}:{fullscreen?:boolean;label?:string}){
 if(fullscreen){
  return <div className="auth-shell"><AmbientStage/><div className="gate route-suspense-card liquid-glass"><Loading label={label}/></div></div>;
 }
 return <div className="route-suspense-fallback liquid-glass" role="status" aria-busy="true"><Loading label={label} count={4}/></div>;
}

function inferDomainsFromPath(pathname:string):QueryDomain[]{
 if(pathname.startsWith('/subscriptions'))return ['subscriptions'];
 if(pathname.startsWith('/requests'))return ['requests'];
 if(pathname.startsWith('/media/')||pathname.startsWith('/douban/')||pathname.startsWith('/discover'))return ['media'];
 if(pathname.startsWith('/settings/tmdb'))return ['tmdb'];
 if(pathname.startsWith('/settings/emby'))return ['emby'];
 if(pathname.startsWith('/settings/re0'))return ['re0'];
 if(pathname.startsWith('/channels'))return ['channels'];
 if(pathname.startsWith('/jobs'))return ['jobs'];
 if(pathname.startsWith('/processing/output'))return ['output'];
 if(pathname.startsWith('/processing'))return ['processing'];
 if(pathname.startsWith('/users'))return ['users'];
 return ['subscriptions','requests'];
}

type Session={user:User;csrf:string};
type Metric={key:string;enabled:boolean};
type Policy={scheduling:{enabled:boolean;interval_minutes:number;operation_delay_seconds:number;incoming:Directory[];organized:Directory|null;movie_template:string;tv_template:string};classification:{children:boolean;concerts:boolean;by_region:boolean;by_year:boolean};washing:{mode:'upgrade'|'skip';order:Metric[];release_groups:string[]}};
const metrics:Record<string,[string,string]>={release_group:['发布组','使用你指定的发布组偏好'],source:['资源类型','比较来源规格'],resolution:['分辨率','比较已识别分辨率'],dynamic_range:['动态范围','比较已识别动态范围'],bit_depth:['色深','比较色深'],audio:['音频规格','比较音轨与声道'],frame_rate:['帧率','比较已识别帧率'],revision:['修订版本','比较修订标记'],video_codec:['视频编码','比较编码规格'],file_size:['文件大小','其他条件相同时比较大小']};
type DialogState={title:string;body:ReactNode;action:()=>Promise<unknown>;label?:string;domains?:QueryDomain[]};

function Modal({state,close,busy,error}:{state:DialogState;close:()=>void;busy:boolean;error:string}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{ref.current?.showModal();},[]);
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();if(!busy)close();}}><div className="dialog-head"><h2>{state.title}</h2><button className="icon-button" aria-label="关闭弹窗" onClick={close} disabled={busy}><X/></button></div><div className="dialog-body">{state.body}{error&&<p className="error" role="alert">{error}</p>}</div><div className="dialog-foot"><button onClick={close} disabled={busy}>取消</button><button className="primary" onClick={state.action} disabled={busy}>{busy?<Loading kind="compact" label="处理中…"/>:state.label||'确认'}</button></div></dialog>;
}

export default function App(){
 const location=useLocation(),navigate=useNavigate();
 const mobileLayout=useMobileLayout(),keyboardOpen=useMobileViewport(mobileLayout);
 const cache=useQueryClient(),showToast=useToast();
 const [signedOut,setSignedOut]=useState(false);
 const setup=useQuery({queryKey:['setup'],queryFn:({signal})=>api<{required:boolean}>('/setup',{signal})});
 const session=useQuery({queryKey:['session'],enabled:!signedOut&&setup.data?.required===false,queryFn:({signal})=>api<Session>('/session',{signal})});
 useEffect(()=>{if(session.data?.csrf)setCsrf(session.data.csrf);},[session.data]);
 const isAdminSession=!!session.data&&session.data.user.role==='admin';
 const unreadNotifications=useUnreadNotificationCount(!!session.data);
 const pendingRequestsQuery=useQuery({queryKey:['pending-count'],queryFn:({signal})=>api<{count:number}>('/requests/pending-count',{signal}),enabled:isAdminSession,refetchInterval:30000});
 const pendingReviews=pendingRequestsQuery.data?.count??0;
 const readinessQuery=useReadinessQuery(isAdminSession);
 const readinessSummary=readinessQuery.data?computeReadiness(readinessQuery.data):null;
 const readinessBadge:ReadinessMenuBadge|undefined=isAdminSession?(
  !readinessSummary
   ?{label:'检测中',tone:'loading'}
   :readinessSummary.pendingRequired>0
    ?{label:`待配置 ${readinessSummary.pendingRequired} 项`,tone:'pending'}
    :{label:`${readinessSummary.totalReady}/${readinessSummary.totalCount}`,tone:'ready'}
 ):undefined;
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[dialog,setDialog]=useState<DialogState|null>(null),[readinessOpen,setReadinessOpen]=useState(false);
 function openReadinessFromHeader(){
  const popover=document.getElementById('header-account-menu') as (HTMLElement&{hidePopover?:()=>void})|null;
  try{popover?.hidePopover?.();}catch{/* popover may already be closed */}
  setReadinessOpen(true);
 }
 useEffect(()=>{const expired=()=>{const user=cache.getQueryData<{user:User}>(['session'])?.user;if(user){clearXiaoyingHistory(user.id);setCsrf('');setDialog(null);cache.clear();setError('登录会话已失效，请重新登录。');}};window.addEventListener('yingxu-session-expired',expired);return()=>window.removeEventListener('yingxu-session-expired',expired);},[cache]);
 useEffect(()=>{if(location.pathname==='/me'||isMeSubpage(location.pathname))window.scrollTo(0,0);},[location.pathname]);
 async function run(work:()=>Promise<unknown>,options:RunOptions=true){
  const close=typeof options==='boolean'?options:(options.close??true);
  const domains=typeof options==='object'&&options.domains!==undefined?options.domains:inferDomainsFromPath(location.pathname);
  setBusy(true);setError('');
  try{
   await work();
   if(close)setDialog(null);
   if(domains.length>0){
    const keys=new Set<string>();
    for(const domain of domains){
     for(const key of DOMAIN_QUERY_KEYS[domain])keys.add(key);
    }
    await Promise.all(Array.from(keys,key=>cache.invalidateQueries({queryKey:[key]})));
   }
  }catch(e){
   const msg=(e as Error).message;setError(msg);showToast(msg,'error');
  }finally{setBusy(false);}
 }
 if(setup.isPending||session.isFetching&&!session.data)return <div className="auth-shell"><AmbientStage/><div className="gate"><Loading label="正在连接映序…"/></div></div>;
 if(setup.isError)return <div className="auth-shell"><AmbientStage/><div className="gate"><h1>后端尚未就绪</h1><p className="error">{setup.error.message}</p><button onClick={()=>setup.refetch()}>重试</button></div></div>;
 if(setup.data?.required||signedOut||!session.data){
  const initial=setup.data?.required;
  return <AuthPage initial={!!initial} busy={busy} error={error} keyboardOpen={keyboardOpen} onSubmit={async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const data=new FormData(e.currentTarget);setBusy(true);setError('');try{const body={username:String(data.get('username')),password:String(data.get('password')),...(initial?{setup_token:String(data.get('setup_token')).trim()}:{})};const s=await api<Session>(initial?'/setup':'/login','POST',body);setCsrf(s.csrf);cache.setQueryData(['setup'],{required:false});cache.setQueryData(['session'],s);setSignedOut(false);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}/>;
 }
 const user=session.data.user,admin=user.role==='admin';
 const logout=()=>run(async()=>{await api('/logout','POST');setSignedOut(true);clearXiaoyingHistory(user.id);setCsrf('');setReadinessOpen(false);cache.clear();navigate('/',{replace:true});},{close:true,domains:[]});
 if(location.pathname==='/'&&!location.search&&!location.hash)return <Navigate replace to={readXiaoyingPreferences(user.id).home==='assistant'?'/ai-find':admin?'/overview':'/discover'}/>;
 if(location.pathname==='/ai-find'||location.pathname==='/ai-find/')return <Suspense fallback={<RouteFallback fullscreen label="正在唤醒小映管家…"/>}><AiFindPage key={user.id+':'+user.role} account={user.id} username={user.username} admin={admin} keyboardOpen={keyboardOpen} classic={admin?'/overview':'/discover'} logout={logout} loggingOut={busy} logoutFailed={!!error}/></Suspense>;
 const groups=navigationGroups(admin);
 const section=location.pathname.split('/')[1];
 const key=section==='media'||section==='douban'?'discover':section==='re0'?'settings':section;
 const currentGroup=groups.find(group=>group.links.some(([id])=>id===key));
 const currentPage=key==='me'?'我的':(currentGroup?.links.find(([id])=>id===key)?.[1]||'总览');
 const inMeSubpage=isMeSubpage(location.pathname);
 const meTabActive=location.pathname==='/me'||inMeSubpage;
 const hasMeDot=unreadNotifications>0||(admin&&pendingReviews>0);
 const subpageTitle=meSubpageTitle(location.pathname,admin);
 const meAriaLabel=hasMeDot?`我的（${[unreadNotifications>0?`${unreadNotifications}条未读通知`:'',admin&&pendingReviews>0?`${pendingReviews}条待审核`:''].filter(Boolean).join('，')}）`:'我的';
 const normalizedPath=location.pathname.replace(/\/+$/,'')||'/';
 const isMobilePrimaryPage=['/overview','/discover','/subscriptions','/me'].includes(normalizedPath);

 return <div className={'app-shell'+(mobileLayout?' app-shell--mobile':'')+(keyboardOpen?' is-keyboard-open':'')}><AmbientStage/><div className="app-safe-top" aria-hidden="true"/><div className="app-safe-bottom" aria-hidden="true"/><Sidebar user={user}/><div className="workspace"><header className="workspace-header"><nav className="header-location" aria-label="当前位置">{currentGroup&&<span className="header-location-group">{currentGroup.label}<span aria-hidden="true"> / </span></span>}<strong aria-current="page">{currentPage}</strong></nav><div className="workspace-header-actions"><NavLink className="af-classic-entry" to="/ai-find" aria-label="小映管家" title="小映管家"><Clapperboard size={19} aria-hidden="true"/><span>小映</span></NavLink><ThemeChooser className="desktop-theme" iconOnly/><NotificationCenter admin={admin} variant="classic"/><div className="header-account"><button type="button" className="header-account-trigger" popoverTarget="header-account-menu" aria-label={admin&&readinessSummary&&readinessSummary.pendingRequired>0?`账号菜单：${user.username}（${readinessSummary.pendingRequired} 项核心配置待完成）`:'账号菜单：'+user.username}><span className="sidebar-avatar" aria-hidden="true">{user.username.slice(0,1).toUpperCase()}{admin&&readinessSummary&&readinessSummary.pendingRequired>0&&<i className="header-readiness-dot"/>}</span><b title={user.username}>{user.username}</b><ChevronDown size={14} aria-hidden="true"/></button><div popover="auto" id="header-account-menu" className="header-account-menu" aria-label="偏好设置"><AccountPreferencesPanel account={user.id} username={user.username} admin={admin} title="偏好设置" idPrefix="header" loggingOut={busy} onLogout={logout} onOpenReadiness={admin?openReadinessFromHeader:undefined} readinessBadge={readinessBadge}/></div></div></div></header>{inMeSubpage&&<div className="mobile-subpage-bar" role="navigation" aria-label="二级页面导航"><button type="button" className="mobile-subpage-back" onClick={()=>navigate('/me')} aria-label="返回我的"><ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true"/><span>我的</span></button><strong className="mobile-subpage-title">{subpageTitle}</strong><div className="mobile-subpage-actions"><NotificationCenter admin={admin} variant="mobile"/></div></div>}{admin&&<Suspense fallback={null}><UpdateNotification/></Suspense>}<main className={'workspace-page'+(location.pathname==='/processing-records'?' workspace-page--records':'')} data-page={location.pathname.split('/')[1]}>{mobileLayout&&isMobilePrimaryPage&&<MobileInstallBanner/>}{error&&!dialog&&<div className="error" role="alert">{error}</div>}{admin&&!['/jobs','/overview','/me'].includes(location.pathname)&&<ManualProcessingTasks showSummary/>}<Suspense fallback={<RouteFallback/>}><Routes><Route path="/overview" element={admin?<OverviewPage/>:<PersonalOverviewPage/>}/><Route path="/douban/:kind/:id" element={<MediaDetailPage source="douban" admin={admin} open={setDialog} busy={busy}/>}/><Route path="/discover" element={<DiscoverPage admin={admin}/>}/><Route path="/media/:kind/:id" element={<MediaDetailPage admin={admin} open={setDialog} busy={busy}/>}/>
  <Route path="/me" element={<MobileProfilePage user={user} admin={admin} pendingReviews={pendingReviews} readinessBadge={readinessBadge} onOpenReadiness={admin?openReadinessFromHeader:undefined} onLogout={logout} loggingOut={busy}/>}/>
  <Route path="/library/:id?" element={<LibraryPage/>}/>
  <Route path="/search" element={<Navigate to="/discover" replace/>}/>
  <Route path="/subscriptions" element={<Subscriptions admin={admin} busy={busy} run={run} open={setDialog}/>}/>
  <Route path="/requests" element={<Requests admin={admin} busy={busy} run={run} open={setDialog}/>}/>
  {admin&&<><Route path="/drive115" element={<Navigate to="/settings/drive115" replace/>}/><Route path="/telegram" element={<Navigate to="/settings/telegram" replace/>}/><Route path="/settings/emby/traffic" element={<EmbyTraffic/>}/><Route path="/settings/:section?" element={<ConnectionSettings busy={busy} run={run}/>}/><Route path="/plugins/:plugin?" element={<PluginsPage/>}/><Route path="/channels" element={<ChannelsPage busy={busy} run={run}/>}/><Route path="/resources" element={<ResourcesPage/>}/><Route path="/jobs" element={<JobsPage busy={busy} run={run}/>}/><Route path="/processing-records" element={<ProcessingRecordsRedirect/>}/><Route path="/logs" element={<LogCenterPage/>}/><Route path="/users" element={<UserManagement busy={busy}/>}/><Route path="/integrations" element={<Navigate to="/settings/tmdb" replace/>}/><Route path="/emby" element={<Navigate to="/settings/emby" replace/>}/><Route path="/output" element={<Navigate to="/processing/output" replace/>}/><Route path="/processing/:section?" element={<ProcessingWorkspace busy={busy} run={run}/>}/></>}
  <Route path="*" element={<Navigate to={admin?"/overview":"/discover"} replace/>}/>
 </Routes></Suspense></main>
 <nav className="mobile-nav" aria-label="底部主导航">
  <NavLink to="/overview"><House size={19} aria-hidden="true"/><span>总览</span></NavLink>
  <NavLink to="/discover" className={({isActive})=>isActive||location.pathname.startsWith('/media/')||location.pathname.startsWith('/douban/')?'active':''}><Search size={19} aria-hidden="true"/><span>发现</span></NavLink>
  <NavLink to="/ai-find" className="mobile-nav-xiaoying" aria-label="小映管家"><Clapperboard size={19} aria-hidden="true"/><span>小映</span></NavLink>
  <NavLink to="/subscriptions"><Bookmark size={19} aria-hidden="true"/><span>{admin?'订阅':'我的订阅'}</span></NavLink>
  <NavLink to="/me" className={()=>'mobile-nav-me'+(meTabActive?' active':'')} aria-current={meTabActive?'page':undefined} aria-label={meAriaLabel}><UserIcon size={19} aria-hidden="true"/><span>我的</span>{hasMeDot&&<i className="mobile-nav-dot" aria-hidden="true"/>}</NavLink>
 </nav></div>
 {admin&&readinessOpen&&<ReadinessModal onClose={()=>setReadinessOpen(false)}/>}
 {mobileLayout&&<MobileInstallSheet/>}
 {dialog&&<Modal state={{...dialog,action:()=>run(dialog.action,{domains:dialog.domains})}} close={()=>{setDialog(null);setError('');}} busy={busy} error={error}/>}</div>;
}

const connectionSections=[
 ['drive115','115 网盘'],['tmdb','TMDB 元数据'],['telegram','TG 通知'],['emby','Emby 服务'],
 ['re0','RE0 资源'],['updates','版本更新'],['backup','备份与恢复'],
] as const;

function ConnectionSettings(props:Actions){
 const {section}=useParams();
 const navigate=useNavigate();
 const [expanded,setExpanded]=useState(false);
 const secondary=(key:string)=>['telegram','updates','backup'].includes(key);
 if(section==="access")return <Navigate to="/plugins/access" replace/>;
 if(!connectionSections.some(([key])=>key===section))return <Navigate to="/settings/drive115" replace/>;
 return <>
  <nav className="workspace-tabs connection-tabs" aria-label="连接设置分类">
   {connectionSections.filter(([key])=>!secondary(key)).map(([key,label])=><NavLink key={key} to={'/settings/'+key}>{label}</NavLink>)}
   <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>更多设置 {expanded?'−':'+'}</button>
   {connectionSections.filter(([key])=>secondary(key)&&(expanded||key===section)).map(([key,label])=><NavLink key={key} to={'/settings/'+key}>{label}</NavLink>)}
  </nav>
  <label className="connection-section-select"><span>连接设置</span><select aria-label="连接设置分类" value={section} onChange={event=>navigate('/settings/'+event.target.value)}>
   {[false,true].map(advanced=><optgroup key={String(advanced)} label={advanced?'通知与维护':'基础连接'}>{connectionSections.filter(([key])=>secondary(key)===advanced).map(([key,label])=><option key={key} value={key}>{label}</option>)}</optgroup>)}
  </select></label>
  <Suspense fallback={<RouteFallback/>}>
   {section==='drive115'?<Drive115Page/>:section==='tmdb'?<TMDB {...props}/>:section==='telegram'?<TelegramNotificationsPage/>:section==='re0'?<Re0Page/>:section==='updates'?<SystemUpdates/>:section==='backup'?<SystemBackup/>:<EmbyPage {...props}/>}
  </Suspense>
 </>;
}

const processingTabs=[
 ['control','/processing','整理控制与目录'],
 ['naming','/processing/naming','命名与分类'],
 ['washing','/processing/washing','覆盖与洗版'],
 ['output','/processing/output','STRM 输出'],
] as const;

function ProcessingWorkspace(props:Actions){
 const {section}=useParams();
 const tab=!section||section==='control'?'control':section;
 const [expanded,setExpanded]=useState(false);
 const more=(id:string)=>id==='naming'||id==='washing';
 if(!['control','naming','washing','output'].includes(tab))return <Navigate to="/processing" replace/>;
 return <>
  <nav className="workspace-tabs processing-tabs" aria-label="整理设置分类">
   {processingTabs.filter(([id])=>!more(id)).map(([id,to,label])=><NavLink key={id} to={to} end={id==='control'}>{label}</NavLink>)}
   <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>高级设置 {expanded?'−':'+'}</button>
   {processingTabs.filter(([id])=>more(id)&&(expanded||tab===id)).map(([id,to,label])=><NavLink key={id} to={to}>{label}</NavLink>)}
  </nav>
  <Suspense fallback={<RouteFallback/>}>
   {tab==='output'?<OutputPage {...props}/>:<PolicyEditor {...props} section={tab as 'control'|'naming'|'washing'}/>}
  </Suspense>
 </>;
}

type Actions={busy:boolean;run:(fn:()=>Promise<unknown>,options?:RunOptions)=>Promise<void>};
function LoadError({query}:{query:{isPending:boolean;error:Error|null}}){return query.isPending?<Loading label="正在加载…"/>:query.error?<p className="error" role="alert">{query.error.message}</p>:null;}

function TMDB({busy,run}:Actions){
 const askConfirm=useConfirm(),showToast=useToast();
 const state=useQuery({queryKey:['tmdb'],queryFn:({signal})=>api<{configured:boolean;auth_type:'api_key'|'bearer';last_check?:{ok:boolean;http_status:number}}>('/settings/tmdb',{signal})});
 const [token,setToken]=useState(''),[message,setMessage]=useState(''),[authType,setAuthType]=useState<'api_key'|'bearer'>('api_key'),[dirty,setDirty]=useState(false);
 useEffect(()=>{if(state.data&&!dirty)setAuthType(state.data.auth_type||'api_key');},[state.data,dirty]);
 const statusTone=state.data?.last_check?.ok===false?'error':state.data?.last_check?.ok?'ok':state.data?.configured?'waiting':'unconfigured';
 const statusLabel=state.data?.last_check?.ok===false?'连接检查未通过（HTTP '+state.data.last_check.http_status+'）':state.data?.last_check?.ok?'连接检查通过':state.data?.configured?'已配置 · 待检查连接':'尚未配置';
 async function removeCredential(){
  const ok=await askConfirm({
   title:'移除 TMDB 凭证？',
   description:'移除后将暂停资源发现、元数据刮削与定时整理，直到重新配置有效凭证。已生成的 STRM 与 NFO 文件不受影响。',
   confirmLabel:'确认移除',
   tone:'danger',
  });
  if(!ok)return;
  await run(async()=>{
   await api('/settings/tmdb','DELETE');
   setToken('');setDirty(false);setMessage('凭证已移除。');
   showToast('TMDB 凭证已移除','info');
  },{domains:['tmdb']});
 }
 return <>
  <h1>TMDB 配置</h1>
  <p className="subtitle">API Key 与 Read Access Token 均支持，按所选类型请求；凭证在后端加密保存，不回显。</p>
  <LoadError query={state}/>
  <div className="settings-columns tmdb-settings-columns">
   <section className="panel">
    <h2>元数据凭证</h2>
    <form onSubmit={e=>{e.preventDefault();void run(async()=>{await api('/settings/tmdb','PUT',{auth_type:authType,...(token?{token}:{})});setToken('');setDirty(false);setMessage('凭证类型与配置已保存，请测试连接。');showToast('TMDB 配置已保存','success');},{domains:['tmdb']});}}>
     <label>凭证类型<select value={authType} onChange={e=>{setAuthType(e.target.value as 'api_key'|'bearer');setDirty(true);}}><option value="api_key">API Key（v3）</option><option value="bearer">API Read Access Token（Bearer）</option></select><small>API Key 使用 api_key 参数；Read Access Token 使用 Authorization 请求头，不自动切换认证方式。</small></label>
     <label>{authType==='api_key'?'TMDB API Key（v3）':'TMDB API Read Access Token'}<input type="password" value={token} onChange={e=>{setToken(e.target.value);setDirty(true);}} placeholder={state.data?.configured?'已保存；留空保留原凭证，仅更新类型':'填写对应类型的凭证'} autoComplete="off" minLength={10} maxLength={2000} required={!state.data?.configured}/><small>只修改类型时可留空，无需重新填写已保存的值。</small></label>
     <div className="card-actions">
      <button className="primary" disabled={busy}>保存配置</button>
      <button type="button" disabled={busy||!state.data?.configured||dirty} onClick={()=>void run(async()=>{const r=await api<{ok:boolean;http_status:number}>('/settings/tmdb/test','POST');const msg=r.ok?'TMDB 连接检查通过':'TMDB 检查未通过（HTTP '+r.http_status+'），请核对连接、凭证类型与值。';setMessage(msg);showToast(msg,r.ok?'success':'error');},{domains:['tmdb']})}>测试连接</button>
      {state.data?.configured&&<button className="danger" type="button" disabled={busy} onClick={()=>void removeCredential()}>移除凭证</button>}
     </div>
    </form>
    <p role="status">{dirty?'有未保存修改，请先保存再测试连接。':message}</p>
   </section>
   <aside className="settings-notes connection-help-list">
    <section className="panel tmdb-status-card">
     <h2>连接状态</h2>
     <StatusBadge status={statusTone} label={statusLabel}/>
     <dl className="tmdb-meta-list">
      <div><dt>当前认证方式</dt><dd>{(state.data?.auth_type||'api_key')==='bearer'?'Read Access Token (Bearer)':'API Key (v3)'}</dd></div>
      <div><dt>凭证存储</dt><dd>{state.data?.configured?'已加密保存':'未配置'}</dd></div>
     </dl>
    </section>
    <section className="panel tmdb-guide-card">
     <h2>获取与使用指引</h2>
     <ol className="authorization-steps">
      <li><b>登录 TMDB 账号</b><small>打开 themoviedb.org → 账号设置 → API 页面申请开发者密钥。</small></li>
      <li><b>选择匹配的类型</b><small>短密钥选择 API Key（v3）；以 eyJ 开头的长令牌选择 Read Access Token（Bearer）。</small></li>
      <li><b>保存并测试连接</b><small>保存后点击「测试连接」验证服务端网络可直连 TMDB API。</small></li>
     </ol>
     <p className="muted">本产品使用 TMDB API，但未经 TMDB 认可或认证。</p>
    </section>
   </aside>
  </div>
 </>;
}

function PolicyEditor({busy,run,section}:{busy:boolean;run:Actions['run'];section:'control'|'naming'|'washing'}){
 const cache=useQueryClient(),askConfirm=useConfirm(),showToast=useToast();
 const [stopping,setStopping]=useState(false),[stopMessage,setStopMessage]=useState('');
 const query=useQuery({queryKey:['processing-policy'],queryFn:({signal})=>api<Policy>('/settings/processing-policy',{signal})});
 const progress=useQuery({queryKey:['processing-status'],queryFn:({signal})=>api<{running:boolean;current?:{filename?:string;step:string};scheduler_status:string;error:string;last_run?:{status:string;completed_files:number;skipped_files?:number;identification_failures?:number;remaining?:number;files?:{file_id:string;washing?:Comparison|null}[]};identification_failures?:{file_id:string;filename:string;error_code:string}[];receipts:{file_id:string;updated_at:number;filename:string;error_code:string;step:string;washing?:Comparison|null;cleanup_pending?:boolean}[]}>('/processing/status',{signal}),refetchInterval:q=>busy||q.state.data?.running?2000:15000});
 const [policy,setPolicy]=useState<Policy|null>(null),[message,setMessage]=useState(''),[groups,setGroups]=useState(''),[dirty,setDirty]=useState(false),[picker,setPicker]=useState<number|'organized'|null>(null);
 const [saving,setSaving]=useState(false),[saveError,setSaveError]=useState('');
 const editRevision=useRef(0);
 useEffect(()=>{if(query.data&&!dirty){setPolicy(structuredClone(query.data));setGroups(query.data.washing.release_groups.join('\n'));setDirty(false);}},[query.data,dirty]);
 function update(fn:(p:Policy)=>void){if(!policy)return;const p=structuredClone(policy);fn(p);editRevision.current++;setPolicy(p);setDirty(true);setMessage('');setSaveError('');}
 function move(from:number,to:number){if(!policy||policy.washing.mode==='skip'||to<0||to>=policy.washing.order.length)return;update(p=>{const [item]=p.washing.order.splice(from,1);p.washing.order.splice(to,0,item);});}
 async function triggerScan(){
  const ok=await askConfirm({
   title:'立即整理 115 网盘？',
   description:'将按已保存配置实际整理 115 文件并生成 STRM，首批最多 5 个视频；若允许洗版，将在新版与索引验证成功后清理被替换旧文件。',
   confirmLabel:'确认立即整理',
   tone:'warning',
  });
  if(!ok)return;
  await run(async()=>{
   await submitProcessing({kind:'scan'});
   const msg='已提交后台整理，可切换页面或关闭浏览器；请在任务中心查看进度。';
   setMessage(msg);
   showToast('已提交后台整理任务','success');
  },{domains:['processing']});
 }
 async function stopProcessing(){
  const ok=await askConfirm({
   title:'停止整理并关闭定时调度？',
   description:'将关闭定时整理开关并保存停止请求；其他未保存表单修改不会被覆盖。进行中的操作将在安全检查点结束。',
   confirmLabel:'确认停止整理',
   tone:'danger',
  });
  if(!ok)return;
  setStopping(true);setStopMessage('正在提交停止请求…');
  try{
   await api('/processing/stop','POST');
   setPolicy(p=>p?{...p,scheduling:{...p.scheduling,enabled:false}}:p);
   setStopMessage('停止请求已保存；进行中的操作将在安全检查点结束。');
   showToast('已提交停止整理请求','info');
   await cache.invalidateQueries({queryKey:['processing-status']});
   await cache.invalidateQueries({queryKey:['processing-policy']});
  }catch(error){
   const msg='停止请求未成功：'+(error as Error).message;
   setStopMessage(msg);showToast(msg,'error');
  }finally{setStopping(false);}
 }
 async function savePolicy(){
  if(!policy||saving||busy)return;
  const submittedRevision=editRevision.current;
  const payload=policyUpdatePayload(policy,groups);
  setSaving(true);setSaveError('');setMessage('');
  try{
   await run(async()=>{
    try{
     const result=await api<{saved:boolean;policy:Policy}>('/settings/processing-policy','PUT',payload);
     if(!result.saved||!result.policy)throw new Error('保存结果未确认，请刷新配置核对');
     cache.setQueryData(['processing-policy'],result.policy);
     if(editRevision.current===submittedRevision){setPolicy(structuredClone(result.policy));setGroups(result.policy.washing.release_groups.join('\n'));setDirty(false);setMessage('整理、分类和洗版配置已保存；调度器按开关状态运行，冲突版本仍需核对。');showToast('整理配置已保存','success');}
     else{setMessage('已保存本次提交；提交后的新修改尚未保存。');showToast('已保存上次修改，仍有新改动未保存','info');}
    }catch(error){setSaveError((error as Error).message);throw error;}
   },{domains:['processing']});
  }finally{setSaving(false);}
 }
 if(!policy)return <><h1>整理设置</h1><LoadError query={query}/></>;
 const c=policy.classification,w=policy.washing,s=policy.scheduling;
 const titles:Record<typeof section,[string,string]>={
  control:['整理控制与目录','立即执行整理或配置定时调度与 115 待整理 / 已整理目录。'],
  naming:['命名与分类','配置电影与剧集命名模板、分类目录开关与实时路径预览。'],
  washing:['覆盖与洗版','配置同影视/同集已存在时的保留策略、画质优先级与发布组偏好。'],
 };
 return <>
  <h1>{titles[section][0]}</h1>
  <p className="subtitle">{titles[section][1]}</p>

  {section==='control'&&<>
   <section className="panel processing-instant-panel">
    <div className="page-title"><div><h2>即时执行操作</h2><p className="muted">下列动作立即作用于已保存配置，与下方「保存配置」表单相互独立。</p></div><span className="badge">即时生效</span></div>
    <div className="processing-instant-grid">
     <div className="processing-action"><div><h3>立即整理</h3><p className="muted">手动触发不受定时开关影响；按账号串行执行，每批最多 5 个视频。</p></div><button type="button" className="primary" disabled={busy} onClick={()=>void triggerScan()}>立即整理 115 网盘</button></div>
     <div className="processing-action"><div><h3>停止整理</h3><p className="muted">关闭定时开关并在当前安全检查点停止，不覆盖其他未保存修改。</p></div><button type="button" className="danger" disabled={stopping} onClick={()=>void stopProcessing()}>{stopping?<Loading kind="compact" label="正在停止…"/>:'停止整理并保存'}</button></div>
    </div>
    {stopMessage&&<p className="notice" role="status">{stopMessage}</p>}
   </section>

   <section className="panel runtime-status-panel">
    <h2>整理运行状态</h2>
    {progress.error&&<p className="error">{progress.error.message}</p>}
    <StatusBadge status={progress.data?.running?'running':progress.data?.scheduler_status||'waiting'} label={progress.data?.running?'整理中':progress.data?.scheduler_status==='blocked_tmdb'?'TMDB凭证未通过，调度暂停':processingStates[progress.data?.scheduler_status||'']||'正在读取'}/>
    {progress.data?.running&&<p role="status">当前阶段：{processingSteps[progress.data.current?.step||'']||progress.data.current?.step} {progress.data.current?.filename||''}</p>}
    {progress.data?.last_run&&<p className="muted">上次：{processingStates[progress.data.last_run.status]||progress.data.last_run.status} · 完成 {progress.data.last_run.completed_files} 个视频 · 跳过 {progress.data.last_run.skipped_files||0} 个已有版本 · 待确认 {progress.data.last_run.identification_failures||0} 个</p>}
    {progress.data?.error&&<div className="error"><p>{progress.data.error}</p><div className="card-actions"><NavLink className="text-link" to="/logs">查看日志中心 →</NavLink><button type="button" disabled={busy} onClick={()=>void run(async()=>{await api('/processing/scheduler/restart','POST');showToast('已重新启动定时整理调度器','success');},{domains:['processing']})}>重新启动调度器</button></div></div>}
    {progress.data?.receipts.map(row=><div className="record" key={row.file_id}><div><b>{row.filename}</b><small>{processingErrors[row.error_code]||row.error_code} · 阶段 {processingSteps[row.step]||row.step}</small>{row.cleanup_pending&&<small className="error">新版已发布，旧版清理未完成；请先只读核对。</small>}</div><ProcessingReceiptActions fileId={row.file_id} updatedAt={row.updated_at||0} disabled={busy} onMessage={setMessage}/></div>)}
    {(progress.data?.identification_failures?.length||0)>0&&<p className="notice">有 {progress.data?.identification_failures?.length} 个文件识别待处理。<NavLink className="text-link" to="/jobs">前往任务中心修正名称或 TMDB ID →</NavLink></p>}
   </section>

   <div className="processing-two-col">
    <section className="panel">
     <h2>定时调度</h2>
     <div className="switch-row"><span><b>定时整理开关</b><small>开启后按扫描间隔处理待整理区；关闭不影响手动触发。修改后需点击底部保存。</small></span><IosSwitch ariaLabel="定时整理开关" checked={s.enabled} onChange={next=>update(p=>p.scheduling.enabled=next)}/></div>
     <details className="advanced-options"><summary>高级调度 <small>每 {s.interval_minutes} 分钟扫描 · 操作间隔 {s.operation_delay_seconds} 秒</small></summary>
     <div className="field-grid">
      <label>扫描频率（分钟）<input type="number" min={1} max={1440} value={s.interval_minutes} onChange={e=>update(p=>p.scheduling.interval_minutes=Number(e.target.value))}/><small>默认 5 分钟，上次未完成时不重叠启动。</small></label>
      <label>操作延时（秒）<input type="number" min={0} max={60} step={0.1} value={s.operation_delay_seconds} onChange={e=>update(p=>p.scheduling.operation_delay_seconds=Number(e.target.value))}/><small>移动、重命名后的等待时间，默认 1.5 秒。</small></label>
     </div>
     </details>
     <p className="simple-note">频道自动入库需要开启自动转存和定时整理，转存目标应为下方的待整理目录。</p>
     <NavLink className="text-link" to="/channels">查看频道监控 →</NavLink>
    </section>

    <section className="panel">
     <h2>115 整理目录</h2>
     <p className="muted">待整理与已整理目录应相互独立，输入 CID 或从 115 目录选择。</p>
     <div className="directory-config-block">
      <h3>115 待整理目录</h3>
      {(s.incoming.length?s.incoming:[{cid:'',path:''}]).map((dir,index)=><div className="directory-config-entry" key={index}><label>{index===0?'待整理目录 CID':'待整理目录 CID '+(index+1)}<input value={dir.cid} aria-label={'待整理目录CID '+(index+1)} placeholder="115待整理目录CID" inputMode="numeric" onChange={e=>update(p=>{p.scheduling.incoming[index]={cid:e.target.value,path:''};})}/><small>{dir.path||'频道转存后的文件先进入此目录，定时任务扫描处理。'}</small></label><div className="directory-config-actions"><button type="button" onClick={()=>setPicker(index)}>选择目录</button>{s.incoming.length>1&&<button type="button" className="danger" onClick={()=>update(p=>{p.scheduling.incoming.splice(index,1);})}>移除</button>}</div></div>)}
      <button type="button" className="text-button" onClick={()=>update(p=>{if(p.scheduling.incoming.length===0)p.scheduling.incoming.push({cid:'',path:''});p.scheduling.incoming.push({cid:'',path:''});})}>＋ 添加另一个待整理目录</button>
     </div>
     <div className="directory-config-block">
      <h3>115 已整理根目录</h3>
      <label>已整理目录 CID<input value={s.organized?.cid||''} placeholder="115已整理目录CID" inputMode="numeric" onChange={e=>update(p=>p.scheduling.organized=e.target.value?{cid:e.target.value,path:''}:null)}/><small>{s.organized?.path||'识别与刮削完成后，按分类归档到该目录下。'}</small></label>
      <button type="button" onClick={()=>setPicker('organized')}>从 115 选择已整理目录</button>
     </div>
    </section>
   </div>
  </>}

  {section==='naming'&&<div className="processing-two-col">
   <section className="panel">
    <div className="page-title"><h2>命名模板</h2><button type="button" className="button-soft" onClick={async()=>{const defaults=await api<{movie_template:string;tv_template:string}>('/processing/naming-defaults');update(p=>{p.scheduling.movie_template=defaults.movie_template;p.scheduling.tv_template=defaults.tv_template;});showToast('已填充新版默认命名模板，请点击底部保存','info');}}>使用新版默认命名</button></div>
    <p className="muted">目录：片名 (年份) [tmdb-ID]；只使用原文件明确声明的规格，缺少时省略。</p>
    <details className="advanced-options"><summary>自定义命名模板</summary>
    <label>电影命名模板<input value={s.movie_template} onChange={e=>update(p=>p.scheduling.movie_template=e.target.value)}/></label>
    <label>剧集命名模板<input value={s.tv_template} onChange={e=>update(p=>p.scheduling.tv_template=e.target.value)}/></label>
    <small className="muted">模板与分类规则统一保存；剧集季集可使用 {'{season:02d}'} / {'{episode:02d}'} 两位格式。</small></details>
   </section>

   <section className="panel">
    <h2>分类策略与实时预览</h2>
    <p className="muted">一级基础：电影、剧集、动漫、纪录片、综艺。动画电影统一归入“电影/动画电影”。</p>
    {([['children','添加儿童节目分类','开启后单列儿童节目；关闭后按电影、剧集或动漫归类。'],['concerts','添加演唱会分类','开启后单列演唱会；关闭后按原影视类型归类。'],['by_region','按地区二次分类','使用国产电影、日韩剧集等完整名称；关闭时跳过地区层。动画电影不再按地区细分。'],['by_year','按年份细分','地区关闭时，年份仍可独立启用。']] as const).map(([key,title,help])=><div className="switch-row" key={key}><span><b>{title}</b><small>{help}</small></span><IosSwitch ariaLabel={title} checked={c[key]} onChange={next=>update(p=>p.classification[key]=next)}/></div>)}
    <div className="notice"><b>实时目录层级预览</b><code>已整理/电影/{c.by_region?'国产电影/':''}{c.by_year?'2024/':''}示例影片 (2024) [tmdb-12345]/</code><code>已整理/剧集/{c.by_region?'日韩剧集/':''}{c.by_year?'2024/':''}示例剧集 (2024) [tmdb-67890]/Season 01/</code><small>四个开关独立生效。电影元数据与 STRM 同名（.nfo），已有目录及文件不会自动迁移。</small></div>
   </section>
  </div>}

  {section==='washing'&&<>
   <WashingComparison rows={[...(progress.data?.receipts||[]),...(progress.data?.last_run?.files||[])]}/>
   <section className="panel">
    <div className="page-title"><h2>覆盖与洗版策略</h2><button type="button" className="button-soft" disabled={busy||saving||w.mode==='skip'} onClick={()=>update(p=>{p.washing.order=p.washing.order.map(metric=>({...metric,enabled:DEFAULT_WASHING_KEYS.has(metric.key)}));})}>采用默认六项</button></div>
    <p className="muted">默认启用资源类型、分辨率、动态范围、修订版本、视频编码、文件大小。按钮仅更新开关，保留当前排序。</p>
    <fieldset className="radio-cards"><legend>同一影片或同一集已存在时</legend>{([['upgrade','允许洗版','按已启用的顺序逐项比较，保留更优版本。'],['skip','不进行覆盖','相同媒体或季集已有版本时，跳过新版本。']] as const).map(([mode,title,help])=><label key={mode} className={w.mode===mode?'selected':''}><input type="radio" name="washing" checked={w.mode===mode} onChange={()=>update(p=>p.washing.mode=mode)}/><span><b>{title}</b><small>{help}</small></span></label>)}</fieldset>
    <details className="advanced-options"><summary>高级画质比较 <small>调整排序和发布组偏好</small></summary>
    <div className="notice">按下列顺序逐项比较；关闭只跳过该项，不反向排序。已知项全部相同则保留现有版本。未标注项会列明并跳过，继续比较后续条件；身份未核对或数据异常仍等待确认。</div>
    <div className={'metric-list '+(w.mode==='skip'?'inactive':'')}>{w.order.map((m,index)=><div className="metric" key={m.key} onDragOver={e=>{if(w.mode==='upgrade')e.preventDefault();}} onDrop={e=>{e.preventDefault();const source=e.dataTransfer.getData('text/x-yingxu-metric');const from=w.order.findIndex(x=>x.key===source);if(from>=0)move(from,index);}}><span draggable={w.mode==='upgrade'} onDragStart={e=>{e.dataTransfer.setData('text/x-yingxu-metric',m.key);e.dataTransfer.effectAllowed='move';}} className="drag-handle" title="拖动排序" aria-hidden="true">⠿</span><span className="metric-number">{index+1}</span><div><b>{metrics[m.key][0]}</b><small>{metrics[m.key][1]}</small></div><IosSwitch ariaLabel={'启用'+metrics[m.key][0]+'比较'} checked={m.enabled} disabled={w.mode==='skip'} onChange={next=>update(p=>p.washing.order[index].enabled=next)}/><div className="order-actions"><button type="button" disabled={w.mode==='skip'||index===0} onClick={()=>move(index,index-1)} aria-label={'上移'+metrics[m.key][0]}>↑</button><button type="button" disabled={w.mode==='skip'||index===w.order.length-1} onClick={()=>move(index,index+1)} aria-label={'下移'+metrics[m.key][0]}>↓</button></div></div>)}</div>
    <label>发布组优先顺序（可选，每行一个）<textarea value={groups} disabled={w.mode==='skip'} onChange={e=>{editRevision.current++;setGroups(e.target.value);setDirty(true);setSaveError('');setMessage('');}}/><small>未设置时不据发布组判优，不预设发布组排名。</small></label>
    </details>
    <div className="notice"><b>版本替换与清理</b><p>仅处理本程序管理、身份及规格可核对的旧版；未知规格或未管理旧版仍暂停。选择“不覆盖”则保留旧版，新文件留在待整理区。</p><b>旧文件删除规则</b><p>新版验证成功 → 替换与 STRM 发布成功 → 删除被替换的旧文件。发布前失败保留旧版；清理失败单独告警，不重复未知结果的删除。使用 115 标准删除，不清空回收站。</p></div>
   </section>
  </>}

  <div className="save-bar policy-save-bar">
   <button type="button" className="primary" disabled={busy||saving} onClick={savePolicy}>{busy||saving?<Loading kind="compact" label="正在保存…"/>:'保存配置'}</button>
   <span role="status">{message||(dirty?'有未保存修改（跨子页切换保留草稿）':'已加载服务器配置')}</span>
   {saveError&&<p className="error policy-save-error" role="alert">保存失败：{saveError}</p>}
  </div>
  {picker!==null&&<DirectoryPicker title={picker==='organized'?'选择115已整理目录':'选择115待整理目录'} close={()=>setPicker(null)} onPick={dir=>update(p=>{if(picker==='organized')p.scheduling.organized=dir;else p.scheduling.incoming[picker]=dir;})}/>}
 </>;
}
