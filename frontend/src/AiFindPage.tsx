import {useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent} from 'react';
import {Link} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {ArrowLeft, ArrowUp, Check, ChevronRight, Clapperboard, Compass, ListChecks, LoaderCircle, LogOut, Settings} from 'lucide-react';
import {Brand} from './Brand';
import {api, type Media, type MediaRequest, type Subscription} from './api';
import './AiFindPage.css';
import {XiaoyingPosterRecords,latestRecords,subscriptionRecords,type LatestMedia,type PosterRecord} from './XiaoyingSubscriptions';
import {readXiaoyingPreferences,XiaoyingPreferences,xiaoyingExpiry} from './XiaoyingPreferences';
import {clearXiaoyingHistory,readXiaoyingHistory,writeXiaoyingHistory,type Ack,type Result,type Reply,type Turn,type RecordPanel} from './XiaoyingHistory';

type Task={title:string;state:string;job_id?:number;at:number};
type Panel='subscriptions'|'latest'|'tasks'|'reviews';
const sourceLabels:Record<string,string>={not_found:'未找到资源',mismatch:'已检查的候选没有符合条件的资源',unavailable:'读取失败或来源未配置',partial:'已有候选；部分清单读取失败',found:'已核实候选'};
const taskLabels:Record<string,string>={queued:'已提交，正在排队',transferring:'正在转存',transferred:'已转存，还没整理入库',organizing:'已转存，正在整理',organize_failed:'已转存，不过整理没完成。请查看整理记录。',failed:'转存没完成，请在任务详情核对来源和授权。',needs_check:'结果还没核实，请查看任务进度',accepted:'已提交，还没确认入库',rejected:'这次没提交成功，请重新核对',review_pending:'申请已送审，等管理员处理',review_approved:'审核已通过，还没确认入库',review_rejected:'申请未通过审核'};
const panels:Record<Panel,string>={subscriptions:'我的订阅',latest:'入库记录',tasks:'任务进度',reviews:'待审核'};
const panelWaiting:Record<Panel,string>={subscriptions:'小映去看看你的订阅…',latest:'小映去看看最近入库了什么…',tasks:'小映正在核对任务进度…',reviews:'小映去看看有哪些申请待审核…'};
const shortcuts=[
 {name:'找片',alias:'zhaopian',action:'find',hint:'输入片名、年份或想补的季集'},
 {name:'订阅',alias:'dingyue',action:'subscriptions',hint:'查看自己的订阅'},
 {name:'入库记录',alias:'ruku',action:'latest',hint:'查看你能访问的最近入库'},
 {name:'任务',alias:'renwu',action:'tasks',hint:'查看提交、转存、整理和审核进度'},
 {name:'清空',alias:'qingkong',action:'clear',hint:'只清除本地对话，不取消任务'},
 {name:'待审核',alias:'daishenhe',action:'reviews',hint:'查看待审核的申请'},
] as const;
function searchError(error:unknown){
 const detail=error instanceof Error?error.message:'';
 const known:Record<string,string>={
  '选择或确认已失效，请重新搜索':'这次选择过期了。请重新找片，再选一次。',
  '请先搜索，再选择候选作品':'小映还没有候选清单。请先告诉我片名。',
  '该序号不在候选中':'这个序号不在候选清单里。请选一个现有序号。',
  '请只输入片名和筛选条件，不要输入链接或凭证':'请不要在对话里发链接或凭证；找片时只要告诉小映片名和筛选条件。',
  '小映还没启用，或模型还没配置好。请联系管理员。':detail,
  '小映这次没能理解你的消息。请稍后重试；如果一直这样，请联系管理员检查模型。':detail,
 };
 return Object.hasOwn(known,detail)?known[detail]:'小映暂时没查到结果。请稍后重试；如果一直这样，请联系管理员。';
}
function receiptMessage(ack:Ack){
 if(ack.state==='accepted'){
  if(ack.action==='request')return ack.status==='pending'||!ack.status?'申请已送审，等管理员处理；这不代表已经入库。':'申请已登记，请到任务进度查看审核状态。';
  if(ack.action==='subscribe')return '订阅已提交，可以在「我的订阅」看进展，还没确认入库。';
  if(ack.action==='TG 档案'||ack.action==='RE0')return '转存任务已提交。转存、整理和播放状态还要分别核对。';
  return '小映收到了回执，请到任务进度核对提交状态。';
 }
 return ack.message||taskLabels[ack.state]||'小映还没核实这次提交，请到任务进度看看。';
}
// Display context only; typed choices are still resolved by the search API.
const ordinalText=/^(?:选择\s*)?第?\s*([1-9]|1[0-9]|20|[一二两三四五六七八九十])\s*(?:个|部|项)?$/;
function versionWaiting(media?:Media){
 const title=media?.title.trim();
 return title&&[...title].length<=18&&!/[\r\n《》]/.test(title)&&media?.year&&/^\d{4}$/.test(media.year)
  ?`小映去看看《${title}》（${media.year}）有哪些版本…`
  :'小映去看看这部有哪些版本…';
}
function Poster({media}:{media:Media}){
 return <span className="af-poster">{media.poster?<img src={'https://image.tmdb.org/t/p/w185'+media.poster} alt="" loading="lazy"/>:<Compass aria-hidden="true" size={24}/>}</span>;
}
function MediaName({media}:{media:Media}){
 return <span className="af-candidate-name"><strong>{media.title}</strong><small>{media.year||'年份未知'} · {media.media_type==='movie'?'电影':'剧集'}</small></span>;
}
function Shortcuts({admin,panel,onChange}:{admin:boolean;panel?:Panel;onChange:(panel?:Panel)=>void}){
 return <nav className="af-shortcuts" aria-label="只读快捷入口">{(Object.keys(panels) as Panel[]).filter(x=>x!=='reviews'||admin).map(x=><button type="button" key={x} aria-pressed={panel===x} onClick={()=>onChange(panel===x?undefined:x)}>{panels[x]}</button>)}</nav>;
}
function RecordCards({panel,items,historical=false}:{panel:RecordPanel;items:PosterRecord[];historical?:boolean}){
 return <section className="af-record-panel"><h2>{panels[panel]}</h2>{panel==='latest'&&items.length>0&&<p>{historical?'仅显示查询时可访问的 Emby 记录，未核实能否播放。':'仅显示你可访问的 Emby 记录，未核实能否播放。'}</p>}<XiaoyingPosterRecords items={items}/></section>;
}
function ReadPanel({panel,admin,account,record}:{panel:Panel;admin:boolean;account:number;record:(panel:RecordPanel,items:PosterRecord[])=>void}){
 const subscriptions=useQuery({queryKey:['ai-find',account,admin,'subscriptions'],queryFn:()=>api<Subscription[]>('/subscriptions'),enabled:panel==='subscriptions'});
 const latest=useQuery({queryKey:['ai-find',account,admin,'latest'],queryFn:()=>api<{items:LatestMedia[]}>('/library/latest?view=xiaoying'),enabled:panel==='latest'});
 const tasks=useQuery({queryKey:['ai-find',account,admin,'tasks'],queryFn:()=>api<{items:Task[]}>('/ai-find/tasks'),enabled:panel==='tasks',refetchInterval:panel==='tasks'?5000:false});
 const reviews=useQuery({queryKey:['ai-find',account,admin,'reviews'],queryFn:()=>api<MediaRequest[]>('/requests'),enabled:panel==='reviews'&&admin});
 const query={subscriptions,latest,tasks,reviews}[panel];
 const posterPanel=panel==='subscriptions'||panel==='latest';
 const subData=subscriptions.data,latestData=latest.data;
 useEffect(()=>{
  if(query.error)return;
  if(panel==='subscriptions'&&subData)record(panel,subscriptionRecords(subData,admin));
  if(panel==='latest'&&latestData)record(panel,latestRecords(latestData.items));
 },[panel,subData,latestData,admin,query.error,record]);
 const rows=panel==='reviews'?reviews.data?.filter(x=>x.status==='pending').map(x=><li key={x.id}>{x.media.title} · {x.user}{x.reason&&<small>{x.reason}</small>}</li>)
  :tasks.data?.items.map((x,i)=><li key={x.at+'-'+i}>{x.state==='organized'?<><strong>《{x.title}》已经入库啦。</strong><small>小映还没核实 Emby 能否播放。</small></>:<><strong>{x.title}</strong> · {taskLabels[x.state]||'状态待核对'}</>}{x.job_id&&admin&&<> · <Link to={x.state==='organize_failed'?'/processing-records':'/jobs'}>查看任务详情</Link></>}</li>);
 if(!query.isPending&&!query.error&&posterPanel)return <RecordCards panel={panel} items={panel==='subscriptions'?subscriptionRecords(subData!,admin):latestRecords(latestData!.items)}/>;
 return <section className={posterPanel?'af-record-panel':'af-result'}><h2>{panels[panel]}</h2>{query.isPending?<p role="status">{panelWaiting[panel]}</p>:query.error?<p role="alert">小映暂时读不到这项记录。请稍后重新打开；如果一直这样，请核对访问权限。</p>:rows?.length?<ul className="af-panel-list">{rows}</ul>:<p>小映暂时没看到相关记录。</p>}</section>;
}
export default function AiFindPage({admin,account,classic,keyboardOpen,logout,loggingOut,logoutFailed}:{admin:boolean;account:number;classic:string;keyboardOpen:boolean;logout:()=>void;loggingOut:boolean;logoutFailed:boolean}){
 const [initial]=useState(()=>readXiaoyingPreferences(account).retention==='off'?undefined:readXiaoyingHistory(account,admin));
 const [text,setText]=useState(''),[turns,setTurns]=useState<Turn[]>(initial?.turns||[]),[panel,setPanel]=useState<Panel>();
 const expiry=useRef(initial?.expires||0);
 const [deadline,setDeadline]=useState(expiry.current);
 const [dismissed,setDismissed]=useState(false),[index,setIndex]=useState(0),[commandError,setCommandError]=useState('');
 const [running,setRunning]=useState(false);
 const input=useRef<HTMLInputElement>(null),composing=useRef(false),compositionEnded=useRef(-Infinity);
 const sequence=useRef(Math.max(0,...(initial?.turns.map(x=>x.id)||[]))),inFlight=useRef(false),following=useRef(true),scrollPosition=useRef(0),returnScroll=useRef<number|null>(null);
 const recordTurn=useRef<Pick<Turn,'id'|'user'>|undefined>(undefined);
 const header=useRef<HTMLElement>(null),tail=useRef<HTMLDivElement>(null),composer=useRef<HTMLDivElement>(null);
 const latest=turns.at(-1);
 const latestConversation=turns.filter(turn=>turn.reply.kind!=='records').at(-1);
 const busy=running;
 const current=!latestConversation?.restored&&latestConversation?.reply.kind==='result'?latestConversation.reply.result:undefined;
 const commandText=text.trimStart();
 const commands=shortcuts.filter(item=>admin||item.action!=='reviews');
 const matching=commands.filter(item=>item.name.includes(commandText.slice(1))||item.alias.includes(commandText.slice(1).toLowerCase()));
 const menuOpen=!dismissed&&/^\/\S*$/.test(commandText);
 const highlight=Math.min(index,Math.max(0,matching.length-1));
 function touch(){
  expiry.current=readXiaoyingPreferences(account).retention==='off'?0:xiaoyingExpiry(account);
  setDeadline(expiry.current);
 }
 function clear(){
  clearXiaoyingHistory(account);recordTurn.current=undefined;
  expiry.current=0;setDeadline(0);setTurns([]);setPanel(undefined);setText('');setCommandError('');
  returnScroll.current=null;
 }
 useEffect(()=>{
  if(!deadline)return;
  const check=()=>{if(expiry.current===deadline&&Date.now()>=deadline)clear();};
  const timer=window.setTimeout(check,Math.max(0,deadline-Date.now()));
  window.addEventListener('focus',check);
  return ()=>{window.clearTimeout(timer);window.removeEventListener('focus',check);};
 },[account,deadline]);
 useEffect(()=>{
  if(!deadline||deadline<=Date.now())return;
  writeXiaoyingHistory(account,admin,turns.map(turn=>turn.reply.kind==='receipt'?{...turn,reply:{...turn.reply,display:turn.reply.display??receiptMessage(turn.reply.ack)}}:turn),deadline);
 },[account,admin,deadline,turns]);
 function followReply(){
  if(!following.current||!tail.current||!composer.current)return;
  const rect=tail.current.getBoundingClientRect(),limit=composer.current.getBoundingClientRect().top-12;
  const top=Math.max(window.visualViewport?.offsetTop??0,header.current?.getBoundingClientRect().bottom??0)+12;
  if(rect.bottom>limit){
   const delta=rect.height>limit-top?rect.top-top:rect.bottom-limit;
   if(delta>1)window.scrollBy({top:delta,behavior:'instant'});
  }
  scrollPosition.current=window.scrollY;
 }
 useLayoutEffect(()=>{
  if(panel)return;
  if(returnScroll.current!==null){
   window.scrollTo({top:returnScroll.current,behavior:'instant'});
   returnScroll.current=null;
   scrollPosition.current=window.scrollY;
  }
  followReply();
 },[turns,panel,keyboardOpen]);
 useEffect(()=>{
  if(panel||!latest)return;
  const onScroll=()=>{
   const y=window.scrollY;
   if(y<scrollPosition.current-1)following.current=false;
   else if(tail.current&&composer.current&&tail.current.getBoundingClientRect().bottom<=composer.current.getBoundingClientRect().top+20)following.current=true;
   scrollPosition.current=y;
  };
  let frame=0;
  const onResize=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(followReply);};
  window.addEventListener('scroll',onScroll,{passive:true});
  window.visualViewport?.addEventListener('resize',onResize);
  return ()=>{
   window.removeEventListener('scroll',onScroll);
   window.visualViewport?.removeEventListener('resize',onResize);
   cancelAnimationFrame(frame);
  };
 },[!!latest,panel]);
 const record=useCallback((panel:RecordPanel,items:PosterRecord[])=>{
  const entry=recordTurn.current;
  if(!entry)return;
  const turn:Turn={...entry,reply:{kind:'records',panel,items}};
  setTurns(previous=>[...previous.filter(x=>x.id!==entry.id),turn].sort((a,b)=>a.id-b.id));
 },[]);
 function changePanel(next?:Panel,user?:string){
  if(!panel&&next&&latest)returnScroll.current=window.scrollY;
  recordTurn.current=next==='subscriptions'||next==='latest'?{id:++sequence.current,user}:undefined;
  touch();
  setPanel(next);
 }
 function append(message:string,user?:string,selected?:number){
  inFlight.current=true;
  setRunning(true);
  touch();
  following.current=true;
  returnScroll.current=null;
  recordTurn.current=undefined;
  setPanel(undefined);
  const id=++sequence.current;
  setTurns(previous=>[...previous.map(turn=>turn.id===latestConversation?.id&&selected!==undefined?{...turn,selected}:turn),{id,user,reply:{kind:'waiting',message}}]);
  return id;
 }
 function replace(id:number,reply:Reply,selection?:{id:number;index:number}){
  setTurns(previous=>previous.map(turn=>turn.id===id?{...turn,reply}:turn.id===selection?.id?{...turn,selected:selection.index}:turn));
 }
 async function fetchSearch(value:string,position?:number){
  if(inFlight.current)return;
  const picked=position===undefined?undefined:current?.items?.[position-1];
  if(position!==undefined&&(!picked||!current?.context))return;
  const ordinal=position===undefined&&current?.context?ordinalText.exec(value)?.[1]:undefined;
  const typedPick=ordinal?current?.items?.[(/^\d+$/.test(ordinal)?Number(ordinal):'一二三四五六七八九十'.indexOf(ordinal==='两'?'二':ordinal)+1)-1]:undefined;
  const id=append(picked||ordinal?versionWaiting(picked??typedPick):'小映正在看你的消息…',picked?`《${picked.title}》${picked.year?`（${picked.year}）`:''}`:value,position);
  if(!picked)setText('');
  try{
   const found=picked?await api<Result>('/ai-find/select','POST',{token:current?.context,position}):
    await api<Result>('/ai-find/search','POST',{text:value,context:ordinal?current?.context:undefined});
   const index=ordinal&&found.media?current?.items?.findIndex(item=>item.tmdb_id===found.media?.tmdb_id&&item.media_type===found.media?.media_type):-1;
   replace(id,{kind:'result',result:found},latestConversation&&index!==undefined&&index>=0?{id:latestConversation.id,index:index+1}:undefined);
  }catch(e){replace(id,{kind:'error',message:searchError(e)});}
  finally{inFlight.current=false;setRunning(false);}
 }
 async function confirm(turnId:number,token:string,message:string){
  if(inFlight.current||turnId!==latestConversation?.id||latestConversation.restored||latestConversation.reply.kind!=='result')return;
  const id=append(message);
  try{replace(id,{kind:'receipt',ack:await api<Ack>('/ai-find/confirm','POST',{token,confirmed:true})});}
  catch{replace(id,{kind:'receipt',ack:{state:'needs_check',message:'小映还没收到回执。请先看任务进度，避免重复提交。'}});}
  finally{inFlight.current=false;setRunning(false);}
 }
 function command(item:(typeof shortcuts)[number]){
  setDismissed(true);setCommandError('');
  if(item.action==='find'){setText('/找片 ');input.current?.focus();return;}
  if(item.action==='clear')clear();
  else{setText('');changePanel(item.action,text.trim());}
  input.current?.focus();
 }
 function submit(e:FormEvent){
  e.preventDefault();
  if(composing.current||performance.now()-compositionEnded.current<50)return;
  if(menuOpen){if(matching[highlight])command(matching[highlight]);return;}
  const value=text.trim();
  if(!value||busy)return;
  if(value.startsWith('/')){
   const find=/^\/找片\s+(.+)$/u.exec(value);
   if(find){void fetchSearch('找片：'+find[1].trim());return;}
   const exact=commands.find(item=>'/'+item.name===value);
   if(exact){command(exact);return;}
   setCommandError('小映不认识这条指令。输入 / 可以查看可用指令。');return;
  }
  void fetchSearch(value);
 }
 function navigateCommands(e:KeyboardEvent<HTMLInputElement>){
  if(e.nativeEvent.isComposing||e.keyCode===229||composing.current)return;
  if(e.key==='Escape'&&menuOpen){e.preventDefault();setDismissed(true);return;}
  if(!menuOpen||!matching.length)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();
   const next=(highlight+(e.key==='ArrowDown'?1:-1)+matching.length)%matching.length;
   setIndex(next);
   document.getElementById('af-command-'+next)?.scrollIntoView({block:'nearest'});
  }
 }
 const submitted=!!(latest||panel);
 return <main className={'af-shell'+(submitted?' af-active':'')+(keyboardOpen?' af-keyboard':'')}>
  <header className="af-header" ref={header}><Link className="af-back" to={classic}><ArrowLeft size={17} aria-hidden="true"/>经典</Link><div className="af-brand"><Brand/><span>小映管家</span></div><details className="af-settings"><summary aria-label="小映设置" title="小映设置"><Settings size={19} aria-hidden="true"/></summary><div className="af-settings-body"><XiaoyingPreferences id={account} onChange={touch}/><button type="button" disabled={loggingOut} onClick={logout}><LogOut size={16} aria-hidden="true"/>{loggingOut?'正在退出…':'退出登录'}</button>{logoutFailed&&<small role="alert">退出还没完成，请稍后重试。</small>}</div></details></header>
  <div className="af-main">
   {!submitted&&<div className="af-intro"><h1>你好，我是小映</h1><p>今天想看什么？告诉我片名、年份，或想补的季集。输入 / 可以打开快捷指令。</p></div>}
   {submitted&&<Shortcuts admin={admin} panel={panel} onChange={changePanel}/>}
   {panel?<ReadPanel panel={panel} admin={admin} account={account} record={record}/>:turns.length>0&&<div className="af-thread" aria-label="小映对话">{turns.map(turn=>{
    const {reply}=turn,active=turn.id===latest?.id,actionable=turn.id===latestConversation?.id&&!turn.restored,result=reply.kind==='result'?reply.result:undefined;
    return <div className="af-turn" key={turn.id}>
     {turn.user&&<p className="af-query">{turn.user}</p>}
     <div className="af-reply" ref={active?tail:undefined}>
     {reply.kind==='waiting'&&<p className="af-waiting" role="status"><LoaderCircle className="af-waiting-spinner" size={16} strokeWidth={1.75} aria-hidden="true"/><span>{reply.message}</span></p>}
     {reply.kind==='error'&&<p className="af-error" role={active?'alert':undefined}>{reply.message}</p>}
     {reply.kind==='records'&&<RecordCards panel={reply.panel} items={reply.items} historical/>}
     {reply.kind==='receipt'&&<div className="af-result af-receipt">
      <p role={active?'status':undefined}>{reply.display??receiptMessage(reply.ack)}</p>
      <button type="button" className="af-inline" onClick={()=>changePanel('tasks')}><ListChecks size={16}/> 查看任务进度</button>
     </div>}
     {result&&<section className="af-result" aria-live={active?'polite':undefined}>
    {result.media?<div className="af-identity"><Poster media={result.media}/><div><p className="af-kicker">影视详情</p><h1>{result.media.title}</h1><small>{result.media.year||'年份未知'} · {result.media.media_type==='movie'?'电影':'剧集'}</small><p className="af-note">{result.message}</p></div></div>:<p className="af-message">{result.message}</p>}
    {result.playback&&<p><Link to={result.playback.path}>查看可见的媒体详情</Link>{result.playback.url&&<> · <a href={result.playback.url} rel="noreferrer" target="_blank">打开 Emby</a></>}</p>}
    {!!result.missing?.length&&<p>待补集数：{result.missing.join('、')}</p>}
    {!!result.items?.length&&<ol className="af-candidates">{result.items.map((media,i)=><li key={i}><button type="button" onClick={()=>void fetchSearch('',i+1)} disabled={!actionable||!result.context} data-selected={turn.selected===i+1||undefined}><span className="af-candidate-index">{i+1}</span><Poster media={media}/><MediaName media={media}/>{turn.selected===i+1?<span className="af-candidate-selected"><Check size={15} aria-hidden="true"/>已选</span>:actionable?<ChevronRight className="af-candidate-arrow" size={17} aria-hidden="true"/>:null}</button></li>)}</ol>}
    {admin&&result.sources&&<ul className="af-sources" aria-label="来源核对状态">{Object.entries(result.sources).map(([name,state])=><li key={name}><span>{name}</span> · {sourceLabels[state]||'还没核实'}</li>)}</ul>}
    {admin&&!!result.resources?.length&&<section className="af-available"><h2>资源清单 <span>{result.resources.length} 项</span></h2><ul className="af-resources">{result.resources.map((r,i)=><li key={i}>
     <div className="af-resource-info"><h3>{r.title}</h3><ul className="af-specs" aria-label="资源规格"><li>{r.source}</li><li>{r.specs.join(' / ')||'规格未标注'}</li><li>{typeof r.size==='number'?(r.size/1024**3).toFixed(2)+' GiB':r.size||'大小未知'}</li></ul>
     {r.target&&<small>待整理目录：{r.target}</small>}</div>
     <div className="af-purchase">{r.action&&!turn.restored?<button className="af-primary" type="button" disabled={!actionable||busy} onClick={()=>void confirm(turn.id,r.action!,'小映正在提交转存任务…')}>确认转存（{r.points} 积分）</button>:<><strong>{r.points} 积分</strong>{!turn.restored&&<small>请先在经典设置中检查整理目录和转存授权。</small>}</>}</div>
    </li>)}</ul></section>}
    {turn.restored&&result.needsRecheck&&<p className="af-note">这是历史记录。如需继续选择或提交，请重新找片并核对后再确认。</p>}
    {!turn.restored&&((admin&&result.subscribe)||(result.state==='request'&&result.action))&&<div className="af-result-actions">
     {admin&&result.subscribe&&<button className="af-secondary" type="button" disabled={!actionable||busy} onClick={()=>void confirm(turn.id,result.subscribe!,'小映正在提交订阅…')}>确认按经典策略订阅整部</button>}
     {result.state==='request'&&result.action&&<button className="af-primary" type="button" disabled={!actionable||busy} onClick={()=>void confirm(turn.id,result.action!,'小映正在把申请送审…')}>确认提交审核申请</button>}
    </div>}
   </section>}
     </div>
    </div>;
   })}</div>}
  </div>
  <div className="af-compose" ref={composer}>
   {commandError&&<p className="af-error" role="alert">{commandError}</p>}
   {menuOpen&&<div className="af-command-menu" id="af-commands" role="listbox" aria-label="快捷指令">
    {matching.length?matching.map((item,i)=><button type="button" role="option" id={'af-command-'+i} aria-selected={i===highlight} key={item.name} tabIndex={-1} onMouseDown={e=>e.preventDefault()} onClick={()=>command(item)}><strong>/{item.name}</strong><small>{item.hint}</small></button>):<div role="status">小映没找到这条指令。</div>}
   </div>}
   <form onSubmit={submit}><label className="af-visually-hidden" htmlFor="af-text">给小映发消息</label><Clapperboard className="af-composer-icon" size={19} aria-hidden="true"/><input ref={input} id="af-text" role="combobox" aria-haspopup="listbox" aria-autocomplete="list" aria-expanded={menuOpen} aria-controls={menuOpen?'af-commands':undefined} aria-activedescendant={menuOpen&&matching.length?'af-command-'+highlight:undefined} autoComplete="off" enterKeyHint="send" maxLength={300} value={text} onKeyDown={navigateCommands} onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;compositionEnded.current=performance.now();}} onChange={e=>{setText(e.target.value);setDismissed(false);setIndex(0);setCommandError('');}} placeholder="给小映发消息，或输入 /"/><button className="af-primary" type="submit" aria-label="发送" aria-busy={busy} disabled={(!menuOpen&&busy)||!text.trim()}>{busy?<LoaderCircle className="af-waiting-spinner" size={18} aria-hidden="true"/>:<ArrowUp size={19} aria-hidden="true"/>}</button></form>
  {!submitted&&<Shortcuts admin={admin} onChange={changePanel}/>}</div>
 </main>;
}
