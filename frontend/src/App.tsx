import './connectionSettings.css';
import {PluginsPage} from './PluginsPage';
import {ThemeChooser} from './Theme';
import {AmbientStage} from './themes/LiquidGlassPrimitives';
import AiFindPage from './AiFindPage';
import {AccountPreferencesPanel} from './AccountPreferencesPanel';
import {clearXiaoyingHistory,readXiaoyingPreferences} from './XiaoyingPreferences';
import {ManualProcessingTasks,submitProcessing} from './ManualProcessing';
import {SystemUpdates,UpdateNotification} from './SystemUpdates';
import {ProcessingReceiptActions} from './ProcessingReceiptActions';

import {DEFAULT_WASHING_KEYS,policyUpdatePayload} from './processingPolicyForm';
import {Re0Page} from './Re0Pages';
import {Subscriptions,Requests} from './SubscriptionPages';
import {StatusBadge} from './StatusBadge';
import {ProcessingRecordsPage,LogCenterPage} from './ProcessingRecords';
import {processingErrors,processingStates,processingSteps} from './processingLabels';
import {AuthPage} from './AuthPage';
import {useMobileLayout} from './authDevice';
import {useMobileViewport} from './useMobileViewport';
import {VersionBadge} from './VersionBadge';
import {useEffect, useRef, useState, type FormEvent, type ReactNode} from 'react';
import {NavLink, Route, Routes, Navigate, useParams, useLocation, useNavigate} from 'react-router-dom';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {ChevronDown, Clapperboard, MoreHorizontal, X} from 'lucide-react';
import {Sidebar,navigationGroups} from './Sidebar';
import {Drive115Page} from './AuthorizationPages';
import {TelegramNotificationsPage} from './TelegramNotifications';
import {ChannelsPage, ResourcesPage, JobsPage} from './PipelinePages';
import {DirectoryPicker, type Directory} from './DirectoryPicker';
import {DiscoverPage,MediaDetailPage} from './DiscoverPages';
import {EmbyPage} from './EmbyPage';
import {OutputPage} from './OutputPage';
import {WashingComparison, type Comparison} from './WashingComparison';
import {Loading} from './Loading';
import {UserManagement} from './UserManagement';
import {OverviewPage,PersonalOverviewPage} from './OverviewPage';
import {LibraryPage} from './LibraryPage';
import {api, setCsrf, type Media, type MediaRequest, type Subscription, type User} from './api';

type Session={user:User;csrf:string};
type Metric={key:string;enabled:boolean};
type Policy={scheduling:{enabled:boolean;interval_minutes:number;operation_delay_seconds:number;incoming:Directory[];organized:Directory|null;movie_template:string;tv_template:string};classification:{children:boolean;concerts:boolean;by_region:boolean;by_year:boolean};washing:{mode:'upgrade'|'skip';order:Metric[];release_groups:string[]}};
const metrics:Record<string,[string,string]>={release_group:['发布组','使用你指定的发布组偏好'],source:['资源类型','比较来源规格'],resolution:['分辨率','比较已识别分辨率'],dynamic_range:['动态范围','比较已识别动态范围'],bit_depth:['色深','比较色深'],audio:['音频规格','比较音轨与声道'],frame_rate:['帧率','比较已识别帧率'],revision:['修订版本','比较修订标记'],video_codec:['视频编码','比较编码规格'],file_size:['文件大小','其他条件相同时比较大小']};
type DialogState={title:string;body:ReactNode;action:()=>Promise<unknown>;label?:string};

function Modal({state,close,busy,error}:{state:DialogState;close:()=>void;busy:boolean;error:string}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{ref.current?.showModal();},[]);
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();if(!busy)close();}}><div className="dialog-head"><h2>{state.title}</h2><button className="icon-button" aria-label="关闭弹窗" onClick={close} disabled={busy}><X/></button></div><div className="dialog-body">{state.body}{error&&<p className="error" role="alert">{error}</p>}</div><div className="dialog-foot"><button onClick={close} disabled={busy}>取消</button><button className="primary" onClick={state.action} disabled={busy}>{busy?<Loading kind="compact" label="处理中…"/>:state.label||'确认'}</button></div></dialog>;
}

function MobileMenu({children,close}:{children:ReactNode;close:()=>void}){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{ref.current?.showModal();},[]);return <dialog className="mobile-menu" ref={ref} onCancel={e=>{e.preventDefault();close();}}><div className="dialog-head"><h2>更多</h2><button className="icon-button" aria-label="关闭更多页面" onClick={close}><X/></button></div><div className="dialog-body">{children}</div></dialog>;}

export default function App(){
 const location=useLocation(),navigate=useNavigate();
 const mobileLayout=useMobileLayout(),keyboardOpen=useMobileViewport(mobileLayout);
 const cache=useQueryClient();
 const [signedOut,setSignedOut]=useState(false);
 const setup=useQuery({queryKey:['setup'],queryFn:()=>api<{required:boolean}>('/setup')});
 const session=useQuery({queryKey:['session'],enabled:!signedOut&&setup.data?.required===false,queryFn:()=>api<Session>('/session')});
 useEffect(()=>{if(session.data?.csrf)setCsrf(session.data.csrf);},[session.data]);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[dialog,setDialog]=useState<DialogState|null>(null),[mobileMenu,setMobileMenu]=useState(false);
 useEffect(()=>{const expired=()=>{const user=cache.getQueryData<{user:User}>(['session'])?.user;if(user){clearXiaoyingHistory(user.id);setCsrf('');setDialog(null);cache.clear();setError('登录会话已失效，请重新登录。');}};window.addEventListener('yingxu-session-expired',expired);return()=>window.removeEventListener('yingxu-session-expired',expired);},[cache]);
 async function run(work:()=>Promise<unknown>,close=true){setBusy(true);setError('');try{await work();if(close)setDialog(null);await cache.invalidateQueries({predicate:q=>q.queryKey[0]!=='session'&&q.queryKey[0]!=='setup'});}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 if(setup.isPending||session.isFetching&&!session.data)return <div className="auth-shell"><AmbientStage/><div className="gate"><Loading label="正在连接映序…"/></div></div>;
 if(setup.isError)return <div className="auth-shell"><AmbientStage/><div className="gate"><h1>后端尚未就绪</h1><p className="error">{setup.error.message}</p><button onClick={()=>setup.refetch()}>重试</button></div></div>;
 if(setup.data?.required||signedOut||!session.data){
  const initial=setup.data?.required;
  return <AuthPage initial={!!initial} busy={busy} error={error} keyboardOpen={keyboardOpen} onSubmit={async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const data=new FormData(e.currentTarget);setBusy(true);setError('');try{const body={username:String(data.get('username')),password:String(data.get('password')),...(initial?{setup_token:String(data.get('setup_token')).trim()}:{})};const s=await api<Session>(initial?'/setup':'/login','POST',body);setCsrf(s.csrf);cache.setQueryData(['setup'],{required:false});cache.setQueryData(['session'],s);setSignedOut(false);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}/>;
 }
 const user=session.data.user,admin=user.role==='admin';
 const logout=()=>run(async()=>{await api('/logout','POST');setSignedOut(true);clearXiaoyingHistory(user.id);setCsrf('');setMobileMenu(false);cache.clear();navigate('/',{replace:true});});
 if(location.pathname==='/'&&!location.search&&!location.hash)return <Navigate replace to={readXiaoyingPreferences(user.id).home==='assistant'?'/ai-find':admin?'/overview':'/discover'}/>;
 if(location.pathname==='/ai-find'||location.pathname==='/ai-find/')return <AiFindPage key={user.id+':'+user.role} account={user.id} username={user.username} admin={admin} keyboardOpen={keyboardOpen} classic={admin?'/overview':'/discover'} logout={logout} loggingOut={busy} logoutFailed={!!error}/>;
 const groups=navigationGroups(admin),links=groups.flatMap(group=>group.links);
 const section=location.pathname.split('/')[1];
 const key=section==='media'||section==='douban'?'discover':section==='re0'?'settings':section;
 const currentGroup=groups.find(group=>group.links.some(([id])=>id===key));
 const currentPage=currentGroup?.links.find(([id])=>id===key)?.[1]||'总览';

 return <div className={'app-shell'+(mobileLayout?' app-shell--mobile':'')+(keyboardOpen?' is-keyboard-open':'')}><AmbientStage/><div className="app-safe-top" aria-hidden="true"/><div className="app-safe-bottom" aria-hidden="true"/><Sidebar user={user}/><div className="workspace">{admin&&<UpdateNotification/>}<header className="workspace-header"><nav className="header-location" aria-label="当前位置">{currentGroup&&<span className="header-location-group">{currentGroup.label}<span aria-hidden="true"> / </span></span>}<strong aria-current="page">{currentPage}</strong></nav><div className="workspace-header-actions"><NavLink className="af-classic-entry" to="/ai-find" aria-label="小映管家" title="小映管家"><Clapperboard size={19} aria-hidden="true"/><span>小映</span></NavLink><ThemeChooser className="desktop-theme" iconOnly/><div className="header-account"><button type="button" className="header-account-trigger" popoverTarget="header-account-menu" aria-label={'账号菜单：'+user.username}><span className="sidebar-avatar" aria-hidden="true">{user.username.slice(0,1).toUpperCase()}</span><b title={user.username}>{user.username}</b><ChevronDown size={14} aria-hidden="true"/></button><div popover="auto" id="header-account-menu" className="header-account-menu" aria-label="偏好设置"><AccountPreferencesPanel account={user.id} username={user.username} admin={admin} title="偏好设置" idPrefix="header" loggingOut={busy} onLogout={logout}/></div></div></div></header><main className={'workspace-page'+(location.pathname==='/processing-records'?' workspace-page--records':'')} data-page={location.pathname.split('/')[1]}>{error&&!dialog&&<div className="error" role="alert">{error}</div>}{admin&&!['/jobs','/overview'].includes(location.pathname)&&<ManualProcessingTasks/>}<Routes><Route path="/overview" element={admin?<OverviewPage/>:<PersonalOverviewPage/>}/><Route path="/douban/:kind/:id" element={<MediaDetailPage source="douban" admin={admin} open={setDialog} busy={busy}/>}/><Route path="/discover" element={<DiscoverPage/>}/><Route path="/media/:kind/:id" element={<MediaDetailPage admin={admin} open={setDialog} busy={busy}/>}/>
  <Route path="/library/:id?" element={<LibraryPage/>}/>
  <Route path="/search" element={<Navigate to="/discover" replace/>}/>
  <Route path="/subscriptions" element={<Subscriptions admin={admin} busy={busy} run={run} open={setDialog}/>}/>
  <Route path="/requests" element={<Requests admin={admin} busy={busy} run={run} open={setDialog}/>}/>
  {admin&&<><Route path="/drive115" element={<Navigate to="/settings/drive115" replace/>}/><Route path="/telegram" element={<Navigate to="/settings/telegram" replace/>}/><Route path="/settings/:section?" element={<ConnectionSettings busy={busy} run={run}/>}/><Route path="/plugins/:plugin?" element={<PluginsPage/>}/><Route path="/channels" element={<ChannelsPage busy={busy} run={run}/>}/><Route path="/resources" element={<ResourcesPage/>}/><Route path="/jobs" element={<JobsPage busy={busy} run={run}/>}/><Route path="/processing-records" element={<ProcessingRecordsPage/>}/><Route path="/logs" element={<LogCenterPage/>}/><Route path="/users" element={<UserManagement busy={busy}/>}/><Route path="/integrations" element={<Navigate to="/settings/tmdb" replace/>}/><Route path="/emby" element={<Navigate to="/settings/emby" replace/>}/><Route path="/output" element={<Navigate to="/processing/output" replace/>}/><Route path="/processing/:section?" element={<ProcessingWorkspace busy={busy} run={run}/>}/></>}
  <Route path="*" element={<Navigate to={admin?"/overview":"/discover"} replace/>}/>
 </Routes></main><nav className="mobile-nav">{links.filter(([k])=>['overview','discover','subscriptions'].includes(k)).sort((a,b)=>['overview','discover','subscriptions'].indexOf(a[0])-['overview','discover','subscriptions'].indexOf(b[0])).map(([url,title,Icon])=><NavLink to={'/'+url} key={url}><Icon size={19}/><span>{url==='discover'?'资源发现':url==='subscriptions'?'订阅管理':title}</span></NavLink>)}<button className="more-button" onClick={()=>setMobileMenu(true)} aria-label="更多页面"><MoreHorizontal size={19}/><span>更多</span></button></nav></div>{mobileMenu&&<MobileMenu close={()=>setMobileMenu(false)}><div className="mobile-menu-grid"><NavLink to="/ai-find" onClick={()=>setMobileMenu(false)}><Clapperboard size={21} aria-hidden="true"/>小映管家</NavLink>{links.map(([url,title,Icon])=><NavLink to={'/'+url} key={url} onClick={()=>setMobileMenu(false)}><Icon size={21}/>{title}</NavLink>)}</div><div className="mobile-menu-preferences"><AccountPreferencesPanel account={user.id} username={user.username} admin={admin} title="偏好设置" idPrefix="mobile" loggingOut={busy} onLogout={logout}/></div><VersionBadge/></MobileMenu>}{dialog&&<Modal state={{...dialog,action:()=>run(dialog.action)}} close={()=>{setDialog(null);setError('');}} busy={busy} error={error}/>}</div>;
}

const connectionSections=[
 ['drive115','115 网盘'],['tmdb','TMDB 元数据'],['telegram','TG 通知'],['emby','Emby 服务'],
 ['re0','RE0 资源'],['updates','版本更新'],
] as const;

function ConnectionSettings(props:Actions){
 const {section}=useParams();
 const navigate=useNavigate();
 if(section==="access")return <Navigate to="/plugins/access" replace/>;
 if(!connectionSections.some(([key])=>key===section))return <Navigate to="/settings/drive115" replace/>;
 return <>
  <nav className="workspace-tabs connection-tabs" aria-label="连接设置分类">
   {connectionSections.map(([key,label])=><NavLink key={key} to={'/settings/'+key}>{label}</NavLink>)}
  </nav>
  <label className="connection-section-select"><span>连接设置</span><select aria-label="连接设置分类" value={section} onChange={event=>navigate('/settings/'+event.target.value)}>
   {connectionSections.map(([key,label])=><option key={key} value={key}>{label}</option>)}
  </select></label>
  {section==='drive115'?<Drive115Page/>:section==='tmdb'?<TMDB {...props}/>:section==='telegram'?<TelegramNotificationsPage/>:section==='re0'?<Re0Page/>:section==='updates'?<SystemUpdates/>:<EmbyPage {...props}/>}
 </>;
}

function ProcessingWorkspace(props:Actions){
 const {section}=useParams();
 if(section&&section!=='output')return <Navigate to="/processing" replace/>;
 return <><nav className="workspace-tabs" aria-label="整理与输出分类"><NavLink to="/processing" end>整理与刮削</NavLink><NavLink to="/processing/output">STRM 输出</NavLink></nav>{section==='output'?<OutputPage {...props}/>:<PolicyEditor {...props}/>}</>;
}

type Actions={busy:boolean;run:(fn:()=>Promise<unknown>,close?:boolean)=>Promise<void>};
type PageActions=Actions&{admin:boolean;open:(s:DialogState)=>void};
function LoadError({query}:{query:{isPending:boolean;error:Error|null}}){return query.isPending?<Loading label="正在加载…"/>:query.error?<p className="error" role="alert">{query.error.message}</p>:null;}
function Poster({media}:{media:Media}){return <div className="poster">{media.poster?<img loading="lazy" src={'https://image.tmdb.org/t/p/w342'+media.poster} alt={media.title}/>:<div className="poster-placeholder"><Clapperboard size={42}/><b>{media.title}</b><small>{media.year}</small></div>}</div>;}


function TMDB({busy,run}:Actions){
 const state=useQuery({queryKey:['tmdb'],queryFn:()=>api<{configured:boolean;auth_type:'api_key'|'bearer';last_check?:{ok:boolean;http_status:number}}>('/settings/tmdb')});
 const [token,setToken]=useState(''),[message,setMessage]=useState(''),[authType,setAuthType]=useState<'api_key'|'bearer'>('api_key'),[dirty,setDirty]=useState(false);
 useEffect(()=>{if(state.data&&!dirty)setAuthType(state.data.auth_type||'api_key');},[state.data,dirty]);
 return <><h1>TMDB 配置</h1><p className="subtitle">API Key 与 Read Access Token 均支持，按所选类型请求；凭证在后端加密保存，不回显。</p><LoadError query={state}/><section className="panel"><h2>元数据与影视搜索</h2><StatusBadge status={state.data?.last_check?.ok===false?'error':state.data?.last_check?.ok?'ok':state.data?.configured?'waiting':'unconfigured'} label={state.data?.last_check?.ok===false?'连接检查未通过（HTTP '+state.data.last_check.http_status+'）':state.data?.last_check?.ok?'连接检查通过':state.data?.configured?'已配置 · 待检查连接':'尚未配置'}/><form onSubmit={e=>{e.preventDefault();run(async()=>{await api('/settings/tmdb','PUT',{auth_type:authType,...(token?{token}:{})});setToken('');setDirty(false);setMessage('凭证类型与配置已保存，请测试连接。');});}}><label>凭证类型<select value={authType} onChange={e=>{setAuthType(e.target.value as 'api_key'|'bearer');setDirty(true);}}><option value="api_key">API Key（v3）</option><option value="bearer">API Read Access Token（Bearer）</option></select><small>API Key 使用 api_key 参数；Read Access Token 使用 Authorization 请求头，不自动切换认证方式。</small></label><label>{authType==='api_key'?'TMDB API Key（v3）':'TMDB API Read Access Token'}<input type="password" value={token} onChange={e=>{setToken(e.target.value);setDirty(true);}} placeholder={state.data?.configured?'已保存；留空保留原凭证，仅更新类型':'填写对应类型的凭证'} autoComplete="off" minLength={10} maxLength={2000} required={!state.data?.configured}/><small>从 TMDB 账号设置的 API 页面获取；只修改类型时可留空，无需重新填写已保存的值。</small></label><div className="card-actions"><button className="primary" disabled={busy}>保存配置</button><button type="button" disabled={busy||!state.data?.configured||dirty} onClick={()=>run(async()=>{const r=await api<{ok:boolean;http_status:number}>('/settings/tmdb/test','POST');setMessage(r.ok?'TMDB连接检查通过':'TMDB检查未通过（HTTP '+r.http_status+'），请核对连接、凭证类型与值。');})}>测试连接</button>{state.data?.configured&&<button className="danger" type="button" disabled={busy} onClick={()=>run(async()=>{await api('/settings/tmdb','DELETE');setToken('');setDirty(false);setMessage('凭证已移除。');})}>移除凭证</button>}</div></form><p role="status">{dirty?'有未保存修改，请先保存再测试连接。':message}</p></section><p className="muted">本产品使用 TMDB API，但未经 TMDB 认可或认证。正式发布前补齐获准 Logo 与署名素材。</p></>;
}


function PolicyEditor({busy,run}:Actions){
 const cache=useQueryClient();const [stopping,setStopping]=useState(false),[stopMessage,setStopMessage]=useState('');
 const query=useQuery({queryKey:['processing-policy'],queryFn:()=>api<Policy>('/settings/processing-policy')});
 const progress=useQuery({queryKey:['processing-status'],queryFn:()=>api<{running:boolean;current?:{filename?:string;step:string};scheduler_status:string;error:string;last_run?:{status:string;completed_files:number;skipped_files?:number;identification_failures?:number;remaining?:number;files?:{file_id:string;washing?:Comparison|null}[]};identification_failures?:{file_id:string;filename:string;error_code:string}[];receipts:{file_id:string;updated_at:number;filename:string;error_code:string;step:string;washing?:Comparison|null;cleanup_pending?:boolean}[]}>('/processing/status'),refetchInterval:q=>busy||q.state.data?.running?2000:10000});
 const [policy,setPolicy]=useState<Policy|null>(null),[message,setMessage]=useState(''),[groups,setGroups]=useState(''),[dirty,setDirty]=useState(false),[picker,setPicker]=useState<number|'organized'|null>(null);
 const [saving,setSaving]=useState(false),[saveError,setSaveError]=useState('');
 const editRevision=useRef(0);
 useEffect(()=>{if(query.data&&!dirty){setPolicy(structuredClone(query.data));setGroups(query.data.washing.release_groups.join('\n'));setDirty(false);}},[query.data]);
 function update(fn:(p:Policy)=>void){if(!policy)return;const p=structuredClone(policy);fn(p);editRevision.current++;setPolicy(p);setDirty(true);setMessage('');setSaveError('');}
 function move(from:number,to:number){if(!policy||policy.washing.mode==='skip'||to<0||to>=policy.washing.order.length)return;update(p=>{const [item]=p.washing.order.splice(from,1);p.washing.order.splice(to,0,item);});}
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
     if(editRevision.current===submittedRevision){setPolicy(structuredClone(result.policy));setGroups(result.policy.washing.release_groups.join('\n'));setDirty(false);setMessage('整理、分类和洗版配置已保存；调度器按开关状态运行，冲突版本仍需核对。');}
     else setMessage('已保存本次提交；提交后的新修改尚未保存。');
    }catch(error){setSaveError((error as Error).message);throw error;}
   });
  }finally{setSaving(false);}
 }
 if(!policy)return <><h1>整理与刮削</h1><LoadError query={query}/></>;
 const c=policy.classification,w=policy.washing,s=policy.scheduling;
 return <><h1>整理与刮削</h1><p className="subtitle">先识别并核对115文件，再移动命名、归类和输出STRM；不明确或同名版本冲突时暂停。</p><section className="panel"><h2>整理控制</h2><div className="processing-action"><div><h3>立即整理</h3><p className="muted">手动触发不受定时开关影响；按账号串行执行，每批最多5个视频，不重叠处理。</p></div><button className="primary" disabled={busy} onClick={()=>{if(!window.confirm('将按已保存配置实际整理115文件并生成STRM，首批最多5个视频；若允许洗版，将在新版与索引验证成功后清理被替换旧文件。继续？'))return;run(async()=>{await submitProcessing({kind:'scan'});setMessage('已提交后台整理，可切换页面或关闭浏览器；请在后台任务和整理记录查看进度。');});}}>立即整理115网盘</button></div><div className="processing-action"><div><h3>停止整理</h3><p className="muted">关闭定时开关并保存停止请求；其他未保存修改不会被覆盖。停止将在当前操作后的安全检查点生效。</p></div><button className="danger" disabled={stopping} onClick={async()=>{setStopping(true);setStopMessage('正在提交停止请求…');try{await api('/processing/stop','POST');setPolicy(p=>p?{...p,scheduling:{...p.scheduling,enabled:false}}:p);setStopMessage('停止请求已保存；进行中的操作将在安全检查点结束。');await cache.invalidateQueries({queryKey:['processing-status']});await cache.invalidateQueries({queryKey:['processing-policy']});}catch(error){setStopMessage('停止请求未成功：'+(error as Error).message);}finally{setStopping(false);}}}>{stopping?<Loading kind="compact" label="正在停止…"/>:'停止整理并保存'}</button></div>{stopMessage&&<p className="notice" role="status">{stopMessage}</p>}<label className="switch-row"><span><b>定时整理开关</b><small>开启后按扫描间隔处理待整理区；关闭不影响手动触发。修改后需保存。</small></span><input type="checkbox" role="switch" checked={s.enabled} onChange={e=>update(p=>p.scheduling.enabled=e.target.checked)}/></label><div className="field-grid"><label>扫描频率（分钟）<input type="number" min={1} max={1440} value={s.interval_minutes} onChange={e=>update(p=>p.scheduling.interval_minutes=Number(e.target.value))}/><small>默认5分钟，建议不低于5分钟；上次任务未完成时不重叠启动。</small></label><label>操作延时（秒）<input type="number" min={0} max={60} step={0.1} value={s.operation_delay_seconds} onChange={e=>update(p=>p.scheduling.operation_delay_seconds=Number(e.target.value))}/><small>移动、重命名等操作后的等待时间，默认1.5秒。</small></label></div></section><section className="panel runtime-status-panel"><h2>整理运行状态</h2>{progress.error&&<p className="error">{progress.error.message}</p>}<StatusBadge status={progress.data?.running?'running':progress.data?.scheduler_status||'waiting'} label={progress.data?.running?'整理中':progress.data?.scheduler_status==='blocked_tmdb'?'TMDB凭证未通过，调度暂停':processingStates[progress.data?.scheduler_status||'']||'正在读取'}/>{progress.data?.running&&<p role="status">当前阶段：{processingSteps[progress.data.current?.step||'']||progress.data.current?.step} {progress.data.current?.filename||''}</p>}{progress.data?.last_run&&<p className="muted">上次：{processingStates[progress.data.last_run.status]||progress.data.last_run.status} · 完成 {progress.data.last_run.completed_files} 个视频 · 跳过 {progress.data.last_run.skipped_files||0} 个已有版本 · 待确认 {progress.data.last_run.identification_failures||0} 个</p>}{progress.data?.error&&<div className="error"><p>{progress.data.error}</p><div className="card-actions"><NavLink className="text-link" to="/logs">查看日志中心 →</NavLink><button disabled={busy} onClick={()=>run(()=>api('/processing/scheduler/restart','POST'))}>重新启动调度器</button></div></div>}{progress.data?.receipts.map(row=><div className="record" key={row.file_id}><div><b>{row.filename}</b><small>{processingErrors[row.error_code]||row.error_code} · 阶段 {processingSteps[row.step]||row.step}</small>{row.cleanup_pending&&<small className="error">新版已发布，旧版清理未完成；请先只读核对。</small>}</div><ProcessingReceiptActions fileId={row.file_id} updatedAt={row.updated_at||0} disabled={busy} onMessage={setMessage}/></div>)}</section>{(progress.data?.identification_failures?.length||0)>0&&<p className="notice">有 {progress.data?.identification_failures?.length} 个文件识别待处理。<NavLink className="text-link" to="/processing-records">前往整理记录修正名称或TMDB ID →</NavLink></p>}<section className="panel"><h2>整理目录</h2><p className="muted">待整理与已整理目录单独配置，输入CID或从115目录选择。</p><div className="directory-config-block"><h3>115 待整理目录</h3>{(s.incoming.length?s.incoming:[{cid:'',path:''}]).map((dir,index)=><div className="directory-config-entry" key={index}><label>{index===0?'待整理目录 CID':'待整理目录 CID '+(index+1)}<input value={dir.cid} aria-label={'待整理目录CID '+(index+1)} placeholder="115待整理目录CID" inputMode="numeric" onChange={e=>update(p=>{p.scheduling.incoming[index]={cid:e.target.value,path:''};})}/><small>{dir.path||'频道转存后的文件先进入此目录，定时任务扫描处理。'}</small></label><div className="directory-config-actions"><button onClick={()=>setPicker(index)}>从115选择待整理目录</button>{s.incoming.length>1&&<button className="danger" onClick={()=>update(p=>{p.scheduling.incoming.splice(index,1);})}>移除此目录</button>}</div></div>)}<button className="text-button" onClick={()=>update(p=>{if(p.scheduling.incoming.length===0)p.scheduling.incoming.push({cid:'',path:''});p.scheduling.incoming.push({cid:'',path:''});})}>＋ 添加另一个待整理目录</button></div><div className="directory-config-block"><h3>115 已整理根目录</h3><label>已整理目录 CID<input value={s.organized?.cid||''} placeholder="115已整理目录CID" inputMode="numeric" onChange={e=>update(p=>p.scheduling.organized=e.target.value?{cid:e.target.value,path:''}:null)}/><small>{s.organized?.path||'识别与刮削完成后，按分类归档到该目录下。'}</small></label><button onClick={()=>setPicker('organized')}>从115选择已整理目录</button></div><div className="notice">待整理与已整理目录应相互独立。浏览目录只读取网盘，不创建、移动或删除任何文件。</div></section><section className="panel"><h2>命名模板</h2><button onClick={async()=>{const defaults=await api<{movie_template:string;tv_template:string}>('/processing/naming-defaults');update(p=>{p.scheduling.movie_template=defaults.movie_template;p.scheduling.tv_template=defaults.tv_template;});}}>使用新版默认命名</button><small>目录：片名 (年份) [tmdb-ID]；电影文件：片名 (年份) - 版本规格；剧集文件：剧名.年份.S01E01.第1集.版本规格。只使用原文件明确声明的规格，缺少时省略。</small><label>电影命名模板<input value={s.movie_template} onChange={e=>update(p=>p.scheduling.movie_template=e.target.value)}/></label><label>剧集命名模板<input value={s.tv_template} onChange={e=>update(p=>p.scheduling.tv_template=e.target.value)}/></label><small>模板与分类规则统一保存；剧集季集可使用 {'{season:02d}'} / {'{episode:02d}'} 两位格式。</small></section><section className="panel"><h2>分类策略</h2><p>一级基础：电影、剧集、动漫、纪录片、综艺。动画电影统一归入“电影/动画电影”。</p>{([['children','添加儿童节目分类','开启后单列儿童节目；关闭后按电影、剧集或动漫归类。'],['concerts','添加演唱会分类','开启后单列演唱会；关闭后按原影视类型归类。'],['by_region','按地区二次分类','使用国产电影、日韩剧集等完整名称；关闭时跳过地区层。动画电影不再按地区细分。'],['by_year','按年份细分','地区关闭时，年份仍可独立启用。']] as const).map(([key,title,help])=><label className="switch-row" key={key}><span><b>{title}</b><small>{help}</small></span><input type="checkbox" role="switch" checked={c[key]} onChange={e=>update(p=>p.classification[key]=e.target.checked)}/></label>)}<div className="notice"><b>目录层级预览</b><code>已整理/电影/{c.by_region?'国产电影/':''}{c.by_year?'2024/':''}示例影片 (2024)/</code><small>四个开关均保留并独立生效。开启地区分类时，儿童节目、演唱会也使用完整地区目录名。电影元数据与STRM同名，扩展名为.nfo。已有目录及文件不会自动迁移。</small></div></section><WashingComparison rows={[...(progress.data?.receipts||[]),...(progress.data?.last_run?.files||[])]}/><section className="panel"><h2>覆盖与洗版策略</h2><button type="button" className="text-link" disabled={busy||saving||w.mode==='skip'} onClick={()=>update(p=>{p.washing.order=p.washing.order.map(metric=>({...metric,enabled:DEFAULT_WASHING_KEYS.has(metric.key)}));})}>采用默认六项</button><p className="muted">默认启用资源类型、分辨率、动态范围、修订版本、视频编码、文件大小。按钮仅更新开关，保留当前排序。</p><fieldset className="radio-cards"><legend>同一影片或同一集已存在时</legend>{([['upgrade','允许洗版','按已启用的顺序逐项比较，保留更优版本。'],['skip','不进行覆盖','相同媒体或季集已有版本时，跳过新版本。']] as const).map(([mode,title,help])=><label key={mode} className={w.mode===mode?'selected':''}><input type="radio" name="washing" checked={w.mode===mode} onChange={()=>update(p=>p.washing.mode=mode)}/><span><b>{title}</b><small>{help}</small></span></label>)}</fieldset><div className="notice">按下列顺序逐项比较；关闭只跳过该项，不反向排序。已知项全部相同则保留现有版本。未标注项会列明并跳过，继续比较后续条件；身份未核对或数据异常仍等待确认。</div><div className={'metric-list '+(w.mode==='skip'?'inactive':'')}>{w.order.map((m,index)=><div className="metric" key={m.key} onDragOver={e=>{if(w.mode==='upgrade')e.preventDefault();}} onDrop={e=>{e.preventDefault();const source=e.dataTransfer.getData('text/x-yingxu-metric');const from=w.order.findIndex(x=>x.key===source);if(from>=0)move(from,index);}}><span draggable={w.mode==='upgrade'} onDragStart={e=>{e.dataTransfer.setData('text/x-yingxu-metric',m.key);e.dataTransfer.effectAllowed='move';}} className="drag-handle" title="拖动排序" aria-hidden="true">⠿</span><span className="metric-number">{index+1}</span><div><b>{metrics[m.key][0]}</b><small>{metrics[m.key][1]}</small></div><input type="checkbox" role="switch" aria-label={'启用'+metrics[m.key][0]+'比较'} checked={m.enabled} disabled={w.mode==='skip'} onChange={e=>update(p=>p.washing.order[index].enabled=e.target.checked)}/><div className="order-actions"><button disabled={w.mode==='skip'||index===0} onClick={()=>move(index,index-1)} aria-label={'上移'+metrics[m.key][0]}>↑</button><button disabled={w.mode==='skip'||index===w.order.length-1} onClick={()=>move(index,index+1)} aria-label={'下移'+metrics[m.key][0]}>↓</button></div></div>)}</div><label>发布组优先顺序（可选，每行一个）<textarea value={groups} disabled={w.mode==='skip'} onChange={e=>{editRevision.current++;setGroups(e.target.value);setDirty(true);setSaveError('');setMessage('');}}/><small>未设置时不据发布组判优，不预设发布组排名。</small></label><div className="notice"><b>版本替换与清理</b><p>仅处理本程序管理、身份及规格可核对的旧版；未知规格或未管理旧版仍暂停。选择“不覆盖”则保留旧版，新文件留在待整理区。</p><b>旧文件删除规则</b><p>新版验证成功 → 替换与 STRM 发布成功 → 删除被替换的旧文件。发布前失败保留旧版；清理失败单独告警，不重复未知结果的删除。使用115标准删除，不清空回收站。</p></div></section><div className="save-bar policy-save-bar"><button className="primary" disabled={busy||saving} onClick={savePolicy}>{busy||saving?<Loading kind="compact" label="正在保存…"/>:'保存分类与洗版策略'}</button><span role="status">{message||(dirty?'有未保存修改':'已加载服务器配置')}</span>{saveError&&<p className="error policy-save-error" role="alert">保存失败：{saveError}</p>}</div>{picker!==null&&<DirectoryPicker title={picker==='organized'?'选择115已整理目录':'选择115待整理目录'} close={()=>setPicker(null)} onPick={dir=>update(p=>{if(picker==='organized')p.scheduling.organized=dir;else p.scheduling.incoming[picker]=dir;})}/>}</>;
}
