import {DailyCheckin} from './DailyCheckin';
import {ResourcePipeline,type TransferResource} from './ResourcePipeline';
import copy from 'copy-to-clipboard';
import {resourceSpecs,resourceDate,resourceTimestamp,compareResources,panLabel,type Re0Resource} from './re0Presentation';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {ExternalLink,Search,X,FolderOpen,ShieldCheck,HardDrive,ArrowDownToLine,UserRound,FileText,Copy,SlidersHorizontal,RotateCcw} from 'lucide-react';
import {api,ApiError} from './api';
import {Loading} from './Loading';
import {EmptyState,IosSwitch,useConfirm,useToast} from './themes/LiquidGlassPrimitives';
type Config={enabled:boolean;cloud_base:string;qpm:number;allow_unlock:boolean;install_id_configured:boolean;install_key_configured:boolean};
type Account={authorized:boolean;configured:boolean;message?:string;user?:{id:string;avatar_url:string;nickname:string;username:string;level:string;points:number|null;checked_in_today:boolean;signin_days_total:number|null;share_num:number|null}};
type TokenStatus={has_access_token:boolean;expires_at:number|null;refresh_expires_at?:number|null};
export function Re0Page(){
 const cache=useQueryClient();
 const account=useQuery({queryKey:['re0-account'],queryFn:()=>api<Account>('/re0/status'),retry:false,staleTime:60000,refetchOnWindowFocus:false});
 const token=useQuery({queryKey:['re0-token-status'],queryFn:()=>api<TokenStatus>('/re0/token-status'),enabled:account.data?.authorized===true,retry:false,staleTime:60000,refetchOnWindowFocus:false});
 const [authorizing,setAuthorizing]=useState(false),[error,setError]=useState(''),[url,setUrl]=useState('');
 const authorizationInFlight=useRef(false),lastAuthorizationRefresh=useRef(0);
 const refetchAccount=account.refetch,refetchToken=token.refetch;
 const refreshStatus=useCallback(async()=>{
  const fresh=await refetchAccount();
  if(fresh.isSuccess&&fresh.data.authorized)await refetchToken({cancelRefetch:false});
  else cache.resetQueries({queryKey:['re0-token-status'],exact:true});
 },[cache,refetchAccount,refetchToken]);
 useEffect(()=>{
  if(!url)return;
  const refresh=()=>{if(document.visibilityState!=='visible'||Date.now()-lastAuthorizationRefresh.current<5000)return;lastAuthorizationRefresh.current=Date.now();void refreshStatus();};
  window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[url,refreshStatus]);
 const user=account.data?.user,busy=authorizing||account.isFetching||token.isFetching;
 const expiry=account.data?.authorized&&!token.isError?token.data?.expires_at:null;
 const expiresMs=typeof expiry==='number'?expiry*(expiry>100000000000?1:1000):0;
 const refreshExpiry=account.data?.authorized&&!token.isError?token.data?.refresh_expires_at:null;
 const formatExpiry=(value?:number|null)=>value?new Date(value*(value>100000000000?1:1000)).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}):'未返回';
 const expired=!!expiresMs&&expiresMs<=Date.now();
 const level=user?.level==='forever_vip'?'长期 Premium':user?.level==='vip'?'Premium':'普通用户';
 const tokenLabel=token.isPending&&account.data?.authorized?'读取中':token.error?'读取失败':!account.data?.authorized?'未授权':expired?'已过期':token.data?.has_access_token?'有效':'待授权';
 async function authorize(){
  if(authorizationInFlight.current)return;
  const popup=window.open('about:blank','_blank');
  if(!popup){setError('浏览器阻止了授权窗口，请允许此页面弹出窗口后重试。');return;}
  popup.opener=null;popup.document.title='正在准备 RE0 授权';popup.document.body.textContent='正在初始化连接并获取授权入口，请稍候…';
  authorizationInFlight.current=true;setAuthorizing(true);setError('');setUrl('');
  try{
   const result=await api<{url:string}>('/re0/authorize','POST');
   const target=new URL(result.url);if(target.protocol!=='https:')throw new Error('授权入口地址无效，请重试。');
   if(popup.closed)throw new Error('授权窗口已关闭，请重新点击授权登录；本机身份已保留。');
   popup.location.replace(target.href);setUrl(target.href);
  }catch(e){if(!popup.closed)popup.close();setError((e as Error).message);}
  finally{authorizationInFlight.current=false;setAuthorizing(false);}
 }
 return <>
  <h1>RE0 账号</h1>
  <section className="panel re0-account-panel">
   <div className="page-title re0-account-heading">
    <h2><ShieldCheck size={21}/><span>连接与授权</span></h2>
    {account.data?.authorized&&<span className="re0-owned-label">已授权</span>}
   </div>
   {account.isPending?<Loading label="正在读取账号信息…"/>:account.data?.authorized&&user?<>
    <div className="re0-account-identity"><div className="re0-account-avatar">{user.avatar_url?<img src={user.avatar_url} referrerPolicy="no-referrer" alt="" onError={e=>{e.currentTarget.style.display='none';}}/>:<UserRound size={30}/>}</div><div className="re0-account-name"><div><h3>{user.nickname||user.username||'RE0 用户'}</h3><span className="re0-membership">{level}</span></div><p>{user.username?'@'+user.username:'未提供用户名'} · ID {user.id||'未提供'}</p></div></div>
    <div className="re0-account-stats">{[[user.points===null?'—':user.points.toLocaleString('zh-CN'),'积分'],[user.checked_in_today?'今日已签':'今日未签','签到'],[user.signin_days_total===null?'—':user.signin_days_total+' 天','累计签到'],[user.share_num===null?'—':String(user.share_num),'分享数']].map(([value,label])=><div key={label}><b>{value}</b><small>{label}</small></div>)}</div>
   </>:!account.error&&<div className="re0-account-empty"><ShieldCheck size={30}/><p>{account.data?.message||(account.data?.configured?'尚未授权 RE0 账号':'首次使用，点击下方授权登录即可开始')}</p></div>}
   <div className="re0-token-meta"><span>令牌：<b className={tokenLabel==='有效'?'token-valid':expired||token.error?'token-expired':''}>{tokenLabel}</b></span><span>访问令牌到期：<b>{formatExpiry(expiry)}</b></span><span>刷新令牌到期：<b>{formatExpiry(refreshExpiry)}</b></span><span>通道：<b>云端服务</b></span></div>
   {(account.error||token.error||error)&&<p className="error" role="alert">{error||account.error?.message||'令牌状态读取失败：'+token.error?.message}</p>}
   <div className="re0-account-actions re0-account-card-footer">
    <button type="button" className="primary" disabled={busy} onClick={authorize}><ExternalLink size={16}/>{authorizing?'正在准备连接与授权…':account.data?.authorized?'重新授权':'授权登录'}</button>
    <button type="button" className="re0-secondary" disabled={busy} onClick={()=>{setError('');void refreshStatus();}}><RotateCcw size={16}/>{account.isFetching||token.isFetching?'正在刷新…':'刷新状态'}</button>
    {url&&<a className="button-link primary" href={url} target="_blank" rel="noopener noreferrer">重新打开授权页 <ExternalLink size={16}/></a>}
   </div>
   {url&&<p className="muted">授权页已自动打开。完成授权后返回此页面会自动检查，也可点击刷新状态。</p>}
  </section>
  <div className="connection-card-pair re0-automation-pair"><DailyCheckin provider="re0"/><Re0AutomaticSettings/></div>
  <PendingTransfers/>
 </>;
}

type TransferOffer={offer:string;title:string;points:number;already_unlocked:boolean;target_path:string;target_cid:string};
type Resource=Re0Resource;
function ResourceDialog({item,close,allowUnlock,kind,tid}:{item:Resource;close:()=>void;allowUnlock:boolean;kind:string;tid:string}){
 const cache=useQueryClient(),askConfirm=useConfirm(),showToast=useToast(),ref=useRef<HTMLDialogElement>(null);
 const [busy,setBusy]=useState<'transfer'|'copy'|null>(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[job,setJob]=useState<{job_id:number;status:string}|null>(null),[copyBlocked,setCopyBlocked]=useState(false),[inventoryBlocked,setInventoryBlocked]=useState(false);
 const resolvedLink=useRef<{share_url:string;access_code:string}|null>(null);
 const spec=resourceSpecs(item);
 useEffect(()=>{ref.current?.showModal();},[]);
 function copied(value:{share_url:string;access_code:string}){
  const text=value.share_url+(value.access_code?'\n提取码：'+value.access_code:'');
  if(!copy(text,{format:'text/plain'})){setCopyBlocked(true);throw new Error('链接已解锁，但浏览器阻止了剪贴板写入；请选中下方链接复制，无需再次解锁。');}
  setCopyBlocked(false);const msg='分享链接'+(value.access_code?'及提取码':'')+'已复制到剪贴板。';setMessage(msg);showToast(msg,'success');
 }
 function markUnlocked(){cache.setQueryData<{items:Resource[]}>(['re0-resources',kind,tid],old=>old?{...old,items:old.items.map(x=>x.slug===item.slug?{...x,is_unlocked:true}:x)}:old);}
 async function act(action:'transfer'|'copy'){
  const cached=resolvedLink.current;
  if(action==='copy'&&cached){setError('');try{copied(cached);}catch(e){setError((e as Error).message);}return;}
  const free=item.is_unlocked||!!cached||!!job;
  const price=free?0:item.unlock_points;
  if(price===null){setError('资源积分标价未知，请先刷新资源。');return;}
  const cost=free?'该资源已解锁，无新增解锁积分。':price===0?'该资源标价为 0 积分。':`本次解锁标价为 ${price} 积分，将从 RE0 账户扣除。`;
  const ok=await askConfirm({
   title:action==='transfer'?'确认一键入库？':'确认解锁并复制链接？',
   description:cost+'\n'+(action==='transfer'?'确认后解锁资源并转存到配置的待整理目录，再自动整理、刮削及生成 STRM。':'确认后解锁资源并复制分享链接和提取码。'),
   confirmLabel:action==='transfer'?'确认入库':'确认解锁复制',
   tone:price>0?'warning':'default',
  });
  if(!ok)return;
  setBusy(action);setError('');setMessage('');setInventoryBlocked(false);
  try{
   if(!allowUnlock&&!free){const cfg=await api<Config>('/settings/re0');await api('/settings/re0','PUT',{enabled:cfg.enabled,cloud_base:cfg.cloud_base,qpm:cfg.qpm,allow_unlock:true});await cache.invalidateQueries({queryKey:['re0-settings']});}
   const run=async(override:boolean)=>{
    const extra=override?{override_inventory:true}:{};
    if(action==='transfer'){
     const offerKey=['re0-transfer-offer',kind,tid,item.slug];
     if(override)cache.removeQueries({queryKey:offerKey});
     let offer=cache.getQueryData<TransferOffer>(offerKey);
     if(!offer){offer=await api<TransferOffer>('/re0/transfer/prepare','POST',{slug:item.slug,media_type:kind,tmdb_id:tid,...extra});
      if(offer.points!==price){throw new Error(`当前解锁标价已变为 ${offer.points} 积分，请刷新资源后重新确认。`);}
      cache.setQueryData(offerKey,offer);
     }
     const result=await api<{job_id:number;status:string}>('/re0/transfer','POST',{offer:offer.offer,confirmed:true});setJob(result);markUnlocked();cache.removeQueries({queryKey:offerKey});await cache.invalidateQueries({queryKey:['jobs']});showToast(`已提交入库任务 #${result.job_id}`,'success');
    }else{
     const result=await api<{share_url:string;access_code:string}>('/re0/unlock','POST',{slug:item.slug,expected_points:item.unlock_points,confirmed:true,media_type:kind,tmdb_id:tid,...extra});resolvedLink.current=result;markUnlocked();copied(result);
    }
   };
   try{await run(false);}
   catch(e){
    // Emby inventory could not settle it: the admin may still proceed after an explicit second confirmation.
    if(!(e instanceof ApiError)||e.confirm!=='inventory')throw e;
    const again=await askConfirm({
     title:'仍要解锁'+(action==='transfer'?'并入库':'并复制链接')+'？',
     description:e.message+'\n系统无法自动确认该资源与 Emby 已有内容是否重复，继续可能重复入库'+(price?`并扣除 ${price} 积分`:'')+'。\n确认后将跳过 Emby 库存核对，按你的选择继续。',
     confirmLabel:'仍然继续',
     tone:'warning',
    });
    if(!again)throw e;
    await run(true);
   }
  }catch(e){setInventoryBlocked(e instanceof ApiError&&e.confirm==='inventory');setError((e as Error).message);}finally{setBusy(null);}
 }
 return <dialog ref={ref} className="re0-simple-resource-dialog" onCancel={e=>{e.preventDefault();if(!busy)close();}}><div className="dialog-head"><h2>RE0 资源详情</h2><button className="icon-button" aria-label="关闭资源详情" disabled={!!busy} onClick={close}><X/></button></div><div className="dialog-body"><span className="badge">{panLabel(item.pan_type)}</span><h3>{item.title}</h3><p className="re0-detail-remark">{item.remark}</p><div className="re0-tags">{[...new Set([...item.source,...spec.resolutions,...spec.effects,...spec.subtitles])].map((x,i)=><span key={i}>{x}</span>)}</div><p className="muted">{item.share_size||'大小未提供'} · {spec.publisher} · {item.is_unlocked||resolvedLink.current||job?'已解锁':`${item.unlock_points??'未知'} 积分`}</p>{item.validate_message&&<p className="re0-detail-validation">{item.validate_message}</p>}<div className="re0-primary-actions"><button className="primary" disabled={!!busy||!!job||item.pan_type!=='115'||item.unlock_points===null||item.validate_status==='error'} title={item.pan_type!=='115'?'当前一键入库支持115资源':undefined} onClick={()=>void act('transfer')}><ArrowDownToLine size={17}/>{busy==='transfer'?'正在提交…':job?'已提交入库':'一键入库'}</button><button className="re0-secondary" disabled={!!busy||item.unlock_points===null||item.validate_status==='error'} onClick={()=>void act('copy')}><Copy size={17}/>{busy==='copy'?'正在解锁…':'复制链接'}</button></div>{job&&<p className="notice" role="status">已提交入库任务 #{job.job_id}，后台将继续转存、整理和生成STRM。<Link className="text-link" to={'/jobs?job='+job.job_id} onClick={close}>查看任务 →</Link></p>}{message&&<p className="notice" role="status">{message}</p>}{error&&<p className="error" role="alert">{error}{!copyBlocked&&!inventoryBlocked&&<><br/><Link className="text-link" to="/settings/re0" onClick={close}>查看待核对请求 →</Link></>}</p>}{copyBlocked&&resolvedLink.current&&<textarea className="re0-copy-result" aria-label="已解锁分享链接" readOnly value={resolvedLink.current.share_url+(resolvedLink.current.access_code?'\n提取码：'+resolvedLink.current.access_code:'')} onFocus={e=>e.currentTarget.select()}/>}</div></dialog>;
}

type Facet='pan'|'resolution'|'effect'|'subtitle'|'publisher';
const emptyFilters=():Record<Facet,string[]>=>({pan:[],resolution:[],effect:[],subtitle:[],publisher:[]});
function Re0ResourceCard({item,show}:{item:Resource;show:()=>void}){
 const spec=resourceSpecs(item),invalid=item.validate_status==='error';
 const validation=invalid?'校验异常':item.validate_message?item.validate_message:'未提供校验信息';
 return <article className={'re0-result-card'+(invalid?' is-invalid':'')}>
  <div className="re0-card-top"><span className={'re0-pan pan-'+item.pan_type.toLowerCase()}><HardDrive size={13}/>{spec.pan}</span><span className={'re0-credit'+(item.unlock_points===0?' free':'')}>{item.unlock_points===null?'积分未知':item.unlock_points===0?'免费':item.unlock_points+' 积分'}</span>{item.is_unlocked&&<span className="re0-owned-label">已解锁</span>}</div>
  <h3 className="re0-card-title" title={item.title}>{item.title||'未命名资源'}</h3>
  <div className="re0-publisher"><span className="re0-avatar">{item.user?.avatar_url?<img loading="lazy" referrerPolicy="no-referrer" src={item.user.avatar_url} alt="" onError={e=>{e.currentTarget.style.display='none';}}/>:<UserRound size={14}/>}</span><span title={spec.publisher}>{spec.publisher}</span><time>{resourceDate(item.created_at)}</time></div>
  <dl className="re0-card-facts"><div><dt>大小</dt><dd>{item.share_size||'未提供'}<span className="re0-purchase-count">{item.unlocked_users_count===null?'解锁人数未提供':item.unlocked_users_count+' 人已解锁'}</span></dd></div><div><dt>规格</dt><dd className="re0-tags">{[...spec.resolutions,...item.source,...spec.effects].length?[...new Set([...spec.resolutions,...item.source,...spec.effects])].map((x,i)=><span className={spec.resolutions.includes(x)?'spec-resolution':spec.effects.includes(x)?'spec-effect':''} key={i}>{x}</span>):<span className="re0-no-value">未提供</span>}</dd></div><div><dt>字幕</dt><dd className="re0-tags">{spec.subtitles.length?spec.subtitles.map((x,i)=><span className="spec-subtitle" key={i}>{x}</span>):<span className="re0-no-value">未提供</span>}</dd></div><div><dt>检测</dt><dd className={invalid?'re0-check-error':item.validate_message?'re0-check-info':'re0-no-value'} title={validation}>{validation}</dd></div></dl>
  <p className={'re0-card-remark'+(!item.remark?' empty':'')} title={item.remark}>{item.remark||'暂无资源备注'}</p><div className="re0-card-footer"><small title={item.slug}>ID · {item.slug.slice(0,8)}…{item.slug.slice(-4)}</small><button className={item.pan_type==='115'&&!invalid?'primary':'re0-secondary'} onClick={show}>{item.pan_type==='115'&&!invalid?<><ArrowDownToLine size={14}/>详情 / 转存</>:<><FileText size={14}/>查看详情</>}</button></div>
 </article>;
}
export function MediaResources({kind,tid}:{kind:string;tid:string}){
 const remote=useQuery({queryKey:['re0-resources',kind,tid],queryFn:()=>api<{items:Resource[]}>('/re0/resources?media_type='+kind+'&tmdb_id='+tid),retry:false,staleTime:60000,refetchOnWindowFocus:false});
 const local=useQuery({queryKey:['local-resources',kind,tid],queryFn:()=>api<{items:(TransferResource&{channel_id:string})[]}>('/media/'+kind+'/'+tid+'/local-resources'),retry:false,refetchInterval:10000});
 const config=useQuery({queryKey:['re0-settings'],queryFn:()=>api<Config>('/settings/re0')});
 const [filters,setFilters]=useState(emptyFilters),[draft,setDraft]=useState(''),[sort,setSort]=useState('recommended'),[selected,setSelected]=useState<Resource|null>(null);
 const [unlockFilter,setUnlockFilter]=useState<'all'|'unlocked'|'locked'>('all');
 const [pointsFilter,setPointsFilter]=useState<'all'|'free'|'range'>('all');
 const [minPoints,setMinPoints]=useState(''),[maxPoints,setMaxPoints]=useState('');
 const min=minPoints===''?0:Number(minPoints),max=maxPoints===''?Infinity:Number(maxPoints);
 const rangeError=pointsFilter==='range'&&(!Number.isSafeInteger(min)||min<0||
  (maxPoints!==''&&(!Number.isSafeInteger(max)||max<0))||min>max);
 function resetFilters(){setFilters(emptyFilters());setDraft('');setUnlockFilter('all');setPointsFilter('all');setMinPoints('');setMaxPoints('');}
 function matchesPoints(points:number|null){
  if(pointsFilter==='all')return true;
  if(pointsFilter==='free')return points===0;
  return !rangeError&&points!==null&&points>=min&&points<=max;
 }
 const rows=remote.data?.items||[],decorated=rows.map(raw=>({raw,...resourceSpecs(raw)}));
 function values(row:typeof decorated[number],facet:Facet):string[]{return facet==='pan'?[row.pan]:facet==='resolution'?row.resolutions:facet==='effect'?row.effects:facet==='subtitle'?row.subtitles:[row.publisher];}
 function toggle(facet:Facet,value:string){setFilters(previous=>({...previous,[facet]:!value?[]:previous[facet].includes(value)?previous[facet].filter(x=>x!==value):[...previous[facet],value]}));}
 const facets: [Facet,string][]=[['pan','网盘'],['resolution','分辨率'],['effect','视频效果'],['subtitle','字幕'],['publisher','发布者']];
 const shown=decorated.filter(row=>matchesPoints(row.raw.unlock_points)&&(unlockFilter==="all"||row.raw.is_unlocked===(unlockFilter==="unlocked"))&&facets.every(([facet])=>!filters[facet].length||values(row,facet).some(x=>filters[facet].includes(x)))&&(!draft.trim()||[row.raw.title,row.raw.remark,row.publisher].join(' ').toLowerCase().includes(draft.trim().toLowerCase()))).map(x=>x.raw).sort((a,b)=>sort==='points'?(a.unlock_points??Infinity)-(b.unlock_points??Infinity)||compareResources(a,b):sort==='popular'?(b.unlocked_users_count??-1)-(a.unlocked_users_count??-1)||compareResources(a,b):sort==='newest'?resourceTimestamp(b.created_at)-resourceTimestamp(a.created_at)||compareResources(a,b):compareResources(a,b));
 const active=facets.some(([facet])=>filters[facet].length>0)||!!draft||unlockFilter!=="all"||pointsFilter!=="all";
 return <section className="panel media-resources" id="media-resources"><div className="page-title"><h2><Search size={20}/>搜索资源</h2><button className="re0-secondary" disabled={remote.isFetching} onClick={()=>remote.refetch()}>刷新 RE0</button></div><div className="re0-local-group"><div className="re0-group-heading"><h3>本地档案 <span>{local.data?.items.length??'—'}</span></h3><Link className="text-link" to="/resources">资源归档 →</Link></div>{local.isPending?<Loading kind="compact" label="正在匹配本地档案…"/>:local.error?<p className="error">{local.error.message}</p>:local.data?.items.length?<div className="re0-local-grid">{local.data.items.map(x=><article key={x.id}><span className="re0-pan"><FolderOpen size={14}/>本地档案</span><h3 title={x.title}>{x.title}</h3><ResourcePipeline resource={x}/><div><small>{x.channel_id} · #{x.id}</small><Link className="text-link" to="/resources">查看档案 →</Link></div></article>)}</div>:<p className="re0-local-empty">暂无匹配的本地档案</p>}</div><div className="re0-group-heading"><h3>RE0 <span>{remote.data?rows.length+' 条资源':'资源查询'}</span></h3><Link className="text-link" to="/settings/re0">连接设置 →</Link></div>{remote.isPending?<Loading label="正在搜索 RE0 资源…"/>:remote.error?<p className="error" role="alert">{remote.error.message}</p>:<><div className="re0-search-filters"><div className="re0-filter-toolbar"><label className="re0-in-result-search"><Search size={16}/><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="搜索资源名称、备注或发布者" aria-label="搜索RE0结果"/></label><label className="re0-sort"><SlidersHorizontal size={15}/><select aria-label="RE0资源排序" value={sort} onChange={e=>setSort(e.target.value)}><option value="recommended">推荐 · 115 优先</option><option value="points">积分从低到高</option><option value="popular">解锁人数最多</option><option value="newest">最新发布</option></select></label><button className="re0-reset" disabled={!active} onClick={resetFilters}><RotateCcw size={14}/>重置</button></div>
 <div className="expanded-filter-row"><span className="expanded-filter-label">解锁状态</span><div className="expanded-filter-options" role="group" aria-label="解锁状态">
  {([['all','全部'],['unlocked','已解锁'],['locked','未解锁']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={unlockFilter===id} className={'filter-chip'+(unlockFilter===id?' selected':'')} onClick={()=>setUnlockFilter(id)}>{label}</button>)}
 </div></div>
 <div className="expanded-filter-row"><span className="expanded-filter-label">积分</span><div className="expanded-filter-options re0-points-options" role="group" aria-label="积分筛选">
  {([['all','全部'],['free','免费（0 积分）'],['range','积分区间']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={pointsFilter===id} className={'filter-chip'+(pointsFilter===id?' selected':'')} onClick={()=>setPointsFilter(id)}>{label}</button>)}
  {pointsFilter==='range'&&<div className="re0-points-range"><input type="number" min="0" step="1" placeholder="最低" aria-label="最低积分" aria-invalid={rangeError} value={minPoints} onChange={e=>setMinPoints(e.target.value)}/><span aria-hidden="true">–</span><input type="number" min="0" step="1" placeholder="最高" aria-label="最高积分" aria-invalid={rangeError} value={maxPoints} onChange={e=>setMaxPoints(e.target.value)}/></div>}
  {rangeError&&<small className="error" role="alert">请输入有效积分区间，最低积分不得高于最高积分。</small>}
 </div></div>
 {facets.map(([facet,label])=>{const counts=new Map<string,number>();decorated.forEach(row=>new Set(values(row,facet)).forEach(value=>counts.set(value,(counts.get(value)||0)+1)));if(!counts.size)return null;return <div className="expanded-filter-row" key={facet}><span className="expanded-filter-label">{label}</span><div className="expanded-filter-options"><button aria-pressed={!filters[facet].length} className={'filter-chip'+(!filters[facet].length?' selected':'')} onClick={()=>toggle(facet,'')}>全部 <small>{rows.length}</small></button>{[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([value,count])=><button key={value} aria-pressed={filters[facet].includes(value)} className={'filter-chip'+(filters[facet].includes(value)?' selected':'')} onClick={()=>toggle(facet,value)}>{value} <small>{count}</small></button>)}</div></div>;})}</div><div className="re0-result-summary"><span>共 {rows.length} 条 · 当前显示 <b>{shown.length}</b> 条</span><small>规格与效果来自资源发布信息</small></div><div className="re0-result-grid">{shown.map(x=><Re0ResourceCard key={x.slug} item={x} show={()=>setSelected(x)}/>)}</div>{!shown.length&&<EmptyState icon={<Search size={24}/>} title={rows.length?'没有符合筛选条件的资源':'该影视暂无 RE0 资源'} description={rows.length?'试试放宽网盘、分辨率或积分筛选条件。':'可以稍后刷新，或通过订阅持续追踪新发布资源。'} action={active&&<button type="button" className="re0-secondary" onClick={resetFilters}>清空筛选</button>}/>}</>}{selected&&<ResourceDialog item={selected} close={()=>setSelected(null)} allowUnlock={config.data?.allow_unlock===true} kind={kind} tid={tid}/>}</section>;
}

function PendingTransfers(){
 const askConfirm=useConfirm(),showToast=useToast();
 const query=useQuery({queryKey:['re0-transfer-pending'],queryFn:()=>api<{items:{offer:string;title:string;state:string;target_path:string;already_unlocked:boolean}[]}>('/re0/transfer/pending'),refetchInterval:10000});
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState('');
 async function run(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();await query.refetch();}catch(e){const msg=(e as Error).message;setError(msg);showToast(msg,'error');}finally{setBusy(false);}}
 if(!query.data?.items.length&&!query.error)return null;
 return <section className="panel"><h2>待核对的转存请求</h2><p className="muted">请求中断后在这里继续核对，不会自动重复解锁。</p>{query.error&&<p className="error">{query.error.message}</p>}{query.data?.items.map(x=><article className="re0-transfer-box" key={x.offer}><h3>{x.title}</h3><p>{x.target_path} · {x.state==='started'?'解锁结果待核对':'已确认解锁，等待提交转存'}</p><button className="re0-secondary" disabled={busy} onClick={()=>void run(async()=>{if(x.state==='started'){await api('/re0/transfer/reconcile','POST',{offer:x.offer,confirmed:true});setNote('已只读确认解锁，点击继续提交转存。');showToast('已确认解锁状态','success');}else{const ok=await askConfirm({title:'继续提交 115 转存任务？',description:`已确认《${x.title}》解锁完成，确认继续提交 115 转存任务？`,confirmLabel:'继续提交'});if(!ok)return;const r=await api<{job_id:number}>('/re0/transfer','POST',{offer:x.offer,confirmed:true});setNote('已提交任务 #'+r.job_id);showToast(`已提交任务 #${r.job_id}`,'success');}})}>{x.state==='started'?'只读核对解锁状态':'继续提交转存'}</button></article>)}{error&&<p className="error">{error}</p>}{note&&<p role="status">{note} <Link className="text-link" to="/jobs">查看任务中心 →</Link></p>}</section>;
}

type AutoPolicy={enabled:boolean;interval_minutes:number;max_points_per_resource:number;daily_points_limit:number};
type AutoState={config:AutoPolicy;budget:{reserved:number};status:{state?:string;message?:string};subscriptions:{media_id:number;state?:string;message?:string;next_search?:number}[]};
function Re0AutomaticSettings(){
 const askConfirm=useConfirm(),showToast=useToast();
 const connection=useQuery({queryKey:['re0-settings'],queryFn:()=>api<Config>('/settings/re0')});
 const query=useQuery({queryKey:['re0-auto'],queryFn:()=>api<AutoState>('/settings/re0-auto'),refetchInterval:15000});
 const [draft,setDraft]=useState<AutoPolicy|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState('');
 const cfg=draft||query.data?.config;
 async function toggleUnlock(allow:boolean){
  const current=connection.data;if(!current)return;
  if(allow){
   const ok=await askConfirm({
    title:'允许 RE0 使用积分解锁？',
    description:'手动操作仍需二次确认；自动操作另受单资源和每日积分额度限制。',
    confirmLabel:'允许积分解锁',
    tone:'warning',
   });
   if(!ok)return;
  }
  setBusy(true);setError('');
  try{await api('/settings/re0','PUT',{enabled:current.enabled,cloud_base:current.cloud_base,qpm:current.qpm,allow_unlock:allow});await connection.refetch();setNote('积分解锁开关已保存。');showToast(allow?'已允许 RE0 积分解锁':'已关闭 RE0 积分解锁','success');}
  catch(e){const msg=(e as Error).message;setError(msg);showToast(msg,'error');}finally{setBusy(false);}
 }
 async function save(){
  if(!cfg)return;
  if(cfg.enabled){
   const ok=await askConfirm({
    title:'启用 RE0 自动订阅抓取？',
    description:`启用后将持续搜索有效订阅，并自动提交 115 入库。\n每个资源最多 ${cfg.max_points_per_resource} 积分，每日最多 ${cfg.daily_points_limit} 积分（UTC 日界）；结果不明的扣分预留仍计入额度。`,
    confirmLabel:'确认保存',
    tone:'warning',
   });
   if(!ok)return;
  }
  setBusy(true);setError('');
  try{await api('/settings/re0-auto','PUT',cfg);setDraft(null);await query.refetch();setNote('自动订阅设置已保存。');showToast('RE0 自动订阅设置已保存','success');}
  catch(e){const msg=(e as Error).message;setError(msg);showToast(msg,'error');}finally{setBusy(false);}
 }
 return <section className="panel"><h2>RE0 自动订阅</h2><details className="connection-help"><summary>自动订阅规则</summary><p className="muted">仅处理有关注者的有效订阅，与 TG 频道开关独立。复用已解锁链接，按文件清单去重。默认关闭，积分上限默认 0。</p></details>{query.error&&<p className="error">{query.error.message}</p>}{connection.error&&<p className="error">{connection.error.message}</p>}{cfg&&<div className="re0-auto-fields">{connection.data&&<div className="switch-row"><span><b>允许积分解锁</b><small>手动与自动共用，开启前仍需确认额度。</small></span><IosSwitch ariaLabel="允许积分解锁（手动与自动共用）" disabled={busy} checked={connection.data.allow_unlock} onChange={next=>void toggleUnlock(next)}/></div>}<div className="switch-row"><span><b>启用定时搜索与持续抓取</b><small>按下方搜索间隔自动匹配有效订阅。</small></span><IosSwitch ariaLabel="启用定时搜索与持续抓取" disabled={busy} checked={cfg.enabled} onChange={next=>setDraft({...cfg,enabled:next})}/></div><label>搜索间隔（分钟）<input type="number" min="5" max="1440" value={cfg.interval_minutes} onChange={e=>setDraft({...cfg,interval_minutes:Number(e.target.value)})}/></label><label>单资源积分上限<input type="number" min="0" max="1000000" value={cfg.max_points_per_resource} onChange={e=>setDraft({...cfg,max_points_per_resource:Number(e.target.value)})}/></label><label>每日积分上限（UTC日界）<input type="number" min="0" max="1000000" value={cfg.daily_points_limit} onChange={e=>setDraft({...cfg,daily_points_limit:Number(e.target.value)})}/></label><p className="muted">今日已预留 {query.data?.budget.reserved??0} 积分。未知结果不自动退回额度，避免重试超额。</p></div>}{(error||note)&&<p className={error?'error':'notice'} role="status">{error||note}</p>}{query.data?.status.message&&<p className="error">{query.data.status.message}</p>}{query.data?.subscriptions.map(x=><p className="muted" key={x.media_id}>影视 #{x.media_id} · {({queued:'已排队',waiting:'等待资源',unchanged:'资源无更新',waiting_job:'等待转存或整理核对',error:'待处理'} as Record<string,string>)[x.state||'']||'等待首轮搜索'}{x.message?' · '+x.message:''}{x.next_search?' · 下次检查 '+new Date(x.next_search*1000).toLocaleString('zh-CN'):''}</p>)}{cfg&&<footer className="re0-auto-footer"><button type="button" className="primary" disabled={busy} onClick={()=>void save()}>{busy?'正在保存…':'保存自动订阅设置'}</button></footer>}</section>;
}
