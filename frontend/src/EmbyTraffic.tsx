import {useState} from 'react';
import {Link} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {ArrowUpRight,ArrowLeft,RefreshCw,Radio,Server,AlertTriangle,ShieldCheck,User,MonitorPlay,Smartphone,Play,Pause} from 'lucide-react';
import {api} from './api';
import {Loading} from './Loading';
import './EmbyTraffic.css';

type Counts={direct:number;relay:number;redirect:number;blocked?:number;failed:number;media_bytes:number;other_bytes:number};
const modes={relay:'服务器中转',direct:'115 直连',blocked:'已拦截中转',redirect:'上游跳转',failed:'播放异常'};
type Mode=keyof typeof modes;
type Entry={mode:Mode;reason:string;client:string;user?:string;device?:string;item:string;title:string;first:number;last:number;active:number;requests:number;size:number;status:number;interrupted:number;stage?:string;path_template?:string;content_type?:string};
type NowPlaying={user:string;client:string;device:string;title:string;item:string;paused:boolean;position:number;duration:number;play_method:string;route:string};
type Traffic={started:number;updated:number;warning:boolean;direct_only?:boolean;listener:{port:number|null;state:string;error:string|null};today:Counts;total:Counts;rate:number;clients:Record<string,Counts>;users?:Record<string,Counts>;days:(Counts&{date:string})[];rows:Entry[];now_playing?:NowPlaying[]};

const reasons:Record<string,string>={
 direct:'直连 115 成功，不消耗服务器流量',
 direct_compat:'直连 115 成功（兼容模式），不消耗服务器流量',
 multiple:'存在多个版本且未指定媒体源',
 unmanaged:'非映序管理的 STRM（本地文件或其他来源）',
 missing_static:'播放请求未携带静态串流参数',
 not_static:'客户端请求了非静态流（可能触发转码）',
 transcode_params:'客户端携带了转码参数',
 relay_blocked:'已开启仅直连，已拦下中转，0 流量消耗',
 relay_blocked_path:'已开启仅直连，请求前按路径拦下中转，0 流量消耗',
 relay_blocked_mime:'已开启仅直连，上游返回视频流已拦下中转，0 流量消耗',
 blocked_not_static:'已开启仅直连，已拦下非静态流请求',
 blocked_transcode:'已开启仅直连，已拦下转码请求',
 blocked_hls:'已开启仅直连，已拦下 HLS / DASH 分片',
 blocked_multiple:'已开启仅直连，已拦下多版本未选源请求',
 blocked_unmanaged:'已开启仅直连，已拦下非映序 STRM 中转',
 playlist:'客户端请求 HLS / DASH 播放列表',
 segment:'视频分片经服务器中转发出',
 download:'客户端发起文件下载',
 file:'客户端读取原始文件 (/Items/File)',
 audio:'音频流经服务器中转',
 other_stream:'未命中 302 跳转路径，经服务器中转',
 upstream_redirect:'由原 Emby 返回重定向',
 login:'会话未绑定，请在播放器退出并重新登录反代入口',
 permission:'Emby 账号无播放权限或不支持直连',
 missing:'媒体或 STRM 索引不存在',
 unsupported:'115 直链或反代服务暂不可用',
 lookup_error:'媒体核验或 115 直链解析失败',
 static:'静态直连请求未成功'
};

const size=(n:number)=>{
 const i=Math.min(4,Math.floor(Math.log2(Math.max(1,n))/10));
 return (n/1024**i).toLocaleString('zh-CN',{maximumFractionDigits:i?2:0})+' '+['B','KiB','MiB','GiB','TiB'][i];
};
const stamp=(n:number)=>new Date(n*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const clock=(sec:number)=>{
 const s=Math.max(0,Math.floor(sec)),h=Math.floor(s/3600),m=Math.floor((s%3600)/60),r=s%60;
 const pad=(n:number)=>String(n).padStart(2,'0');
 return h?`${h}:${pad(m)}:${pad(r)}`:`${pad(m)}:${pad(r)}`;
};

export default function EmbyTraffic(){
 const [filter,setFilter]=useState<Mode|'all'>('all');
 const [player,setPlayer]=useState('');
 const [account,setAccount]=useState('');
 const [groupBy,setGroupBy]=useState<'users'|'clients'>('users');
 const [live,setLive]=useState(true);
 const query=useQuery({queryKey:['emby-traffic'],queryFn:({signal})=>api<Traffic>('/settings/emby/traffic',{signal}),refetchInterval:live?5000:false,refetchIntervalInBackground:false});
 const d=query.data;
 const clients=Object.entries(d?.clients||{}).sort((a,b)=>b[1].media_bytes-a[1].media_bytes||(b[1].direct+b[1].relay+b[1].failed)-(a[1].direct+a[1].relay+a[1].failed));
 const users=Object.entries(d?.users||{}).sort((a,b)=>b[1].media_bytes-a[1].media_bytes||(b[1].direct+b[1].relay+b[1].failed)-(a[1].direct+a[1].relay+a[1].failed));
 const playerNames=[...new Set([...clients.map(x=>x[0]),...(d?.rows||[]).map(r=>r.client),player].filter(Boolean))];
 const userNames=[...new Set([...users.map(x=>x[0]),...(d?.rows||[]).map(r=>r.user||'未识别用户'),account].filter(Boolean))];
 const rows=(d?.rows||[]).filter(r=>(filter==='all'||r.mode===filter)&&(!player||r.client===player)&&(!account||(r.user||'未识别用户')===account));
 const running=d?.listener.state==='running';
 const maxBytes=Math.max(1,...(d?.days||[]).map(x=>x.media_bytes));
 const activeList=groupBy==='users'?users:clients;
 const blockedToday=d?.today.blocked??0;
 const nowPlaying=d?.now_playing||[];

 return <div className="traffic-view">
  <Link className="text-link" to="/settings/emby"><ArrowLeft size={15}/> 返回 Emby 配置</Link>
  <div className="page-title">
   <div>
    <h1>302 播放监控</h1>
    <p className="subtitle">
     {running?'反代运行中 · 端口 '+d.listener.port:d?.listener.error||'当前反代未运行'}
     {d?.direct_only?' · 仅允许直连保护已开启':''}
     {d?' · 更新于 '+stamp(d.updated):''}
    </p>
   </div>
   <div className="traffic-tools">
    <button className="button-soft" aria-pressed={live} onClick={()=>setLive(!live)}><Radio size={15}/>{live?'每 5 秒刷新':'已暂停刷新'}</button>
    <button className="button-soft" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw size={15}/>刷新</button>
   </div>
  </div>
  {query.error&&<p className="error" role="alert">{query.error.message}</p>}
  {query.isPending&&<Loading count={3}/>}
  {d&&<>
   {d.warning&&<p className="error">监控历史读写异常，请检查数据目录。当前统计可能不完整。</p>}
   <div className="traffic-stats">
    <div className={'panel'+(d.today.media_bytes>0?' stat-warn':'')}>
     <span><Server size={17}/>今日服务器中转</span>
     <b>{size(d.today.media_bytes)}</b>
     <small>{d.today.relay} 次中转 · 实时 {size(d.rate)}/s</small>
    </div>
    <div className="panel stat-ok">
     <span><ArrowUpRight size={17}/>今日 115 直连</span>
     <b>{d.today.direct} 次</b>
     <small>直连 115，不消耗服务器/FRP 流量</small>
    </div>
    <div className="panel stat-shield">
     <span><ShieldCheck size={17}/>今日已拦截中转</span>
     <b>{blockedToday} 次</b>
     <small>{d.direct_only?'仅直连保护生效中，已省下中转流量':'可在 Emby 配置开启「仅允许直连」'}</small>
    </div>
    <div className="panel">
     <span><AlertTriangle size={17}/>今日播放异常</span>
     <b>{d.today.failed} 次</b>
     <small>鉴权/解析失败 · 其他响应 {size(d.today.other_bytes)}</small>
    </div>
   </div>

   {d.today.media_bytes>0&&<div className="traffic-alert">
    <AlertTriangle size={18}/>
    <span>今日已有 <strong>{size(d.today.media_bytes)}</strong> 视频数据经服务器中转发出（走 FRP 时会计入隧道流量）。</span>
    <button type="button" className="button-soft" onClick={()=>{setFilter('relay');setPlayer('');setAccount('');document.getElementById('traffic-history')?.scrollIntoView({behavior:'smooth'});}}>只看中转记录</button>
   </div>}

   <section className="panel traffic-now">
    <div className="traffic-heading">
     <h2>正在播放{nowPlaying.length?`（${nowPlaying.length}）`:''}</h2>
     <small>{nowPlaying.length?'实时同步自 Emby 播放会话':'当前无人正在播放'}</small>
    </div>
    {nowPlaying.length>0&&<div className="traffic-now-grid">
     {nowPlaying.map((np,i)=>{
      const pct=np.duration>0?Math.min(100,Math.round(100*np.position/np.duration)):0;
      return <article className="traffic-now-card" key={i}>
       <div className="traffic-now-top">
        <strong>{np.title}</strong>
        <span className={'traffic-mode '+(np.paused?'mode-paused':'mode-direct')}>
         {np.paused?<><Pause size={11}/>已暂停</>:<><Play size={11}/>播放中</>}
        </span>
       </div>
       <div className="traffic-meta">
        <span className="traffic-user-tag"><User size={12}/>{np.user}</span>
        <span><MonitorPlay size={12}/>{np.client}</span>
        {np.device&&<span><Smartphone size={12}/>{np.device}</span>}
        {np.route==='direct'?<span className="traffic-mode mode-direct">115 直连</span>
         :np.route==='relay'?<span className="traffic-mode mode-relay">服务器中转</span>
         :np.play_method==='Transcode'?<span className="traffic-mode mode-relay">Emby 转码（未走本机反代）</span>
         :<span className="traffic-mode mode-paused">未经过本机反代</span>}
       </div>
       {np.duration>0&&<div className="traffic-progress">
        <span className="traffic-track"><i style={{width:pct+'%'}}/></span>
        <small>{clock(np.position)} / {clock(np.duration)}（{pct}%）</small>
       </div>}
      </article>;
     })}
    </div>}
   </section>

   <section className="panel">
    <div className="traffic-heading">
     <h2>今日用量排行</h2>
     <div className="traffic-segment" role="tablist" aria-label="用量分组方式">
      <button type="button" role="tab" aria-selected={groupBy==='users'} className={groupBy==='users'?'active':''} onClick={()=>setGroupBy('users')}><User size={14}/>按 Emby 用户</button>
      <button type="button" role="tab" aria-selected={groupBy==='clients'} className={groupBy==='clients'?'active':''} onClick={()=>setGroupBy('clients')}><MonitorPlay size={14}/>按播放器</button>
     </div>
    </div>
    {activeList.length===0?<p className="muted">今天尚未收到播放请求。播放器需连接反代入口，局域网测试也会记录。</p>:
    activeList.map(([name,c])=>{
     const selected=groupBy==='users'?account===name:player===name;
     const toggle=()=>groupBy==='users'?setAccount(account===name?'':name):setPlayer(player===name?'':name);
     return <button type="button" key={name} className="traffic-client" aria-pressed={selected} onClick={toggle}>
      <span>
       <strong>{name}</strong>
       <small>直连 {c.direct} · 中转 {c.relay}{(c.blocked??0)>0?' · 已拦截 '+(c.blocked??0):''}{c.failed>0?' · 异常 '+c.failed:''}</small>
      </span>
      <span className="traffic-track"><i style={{width:(d.today.media_bytes>0?100*c.media_bytes/d.today.media_bytes:0)+'%'}}/></span>
      <b className={c.media_bytes>0?'traffic-bytes-relay':'traffic-bytes-zero'}>{c.media_bytes>0?size(c.media_bytes):'0 B'}</b>
     </button>;
    })}
    <details>
     <summary>近 7 日中转汇总 · 累计 {size(d.total.media_bytes)}</summary>
     {d.days.map(x=><div className="traffic-day" key={x.date}><span>{x.date}</span><span className="traffic-track"><i style={{width:100*x.media_bytes/maxBytes+'%'}}/></span><strong>{size(x.media_bytes)}</strong></div>)}
     <small>统计始于 {stamp(d.started)} · 按北京时间按天汇总，保留最近 7 个有记录的日期。</small>
    </details>
   </section>

   <section className="panel" id="traffic-history">
    <div className="traffic-heading">
     <h2>最近播放记录</h2>
     <div className="traffic-tools">
      <select aria-label="筛选用户" value={account} onChange={e=>setAccount(e.target.value)}><option value="">全部用户</option>{userNames.map(name=><option key={name}>{name}</option>)}</select>
      <select aria-label="筛选播放器" value={player} onChange={e=>setPlayer(e.target.value)}><option value="">全部播放器</option>{playerNames.map(name=><option key={name}>{name}</option>)}</select>
     </div>
    </div>
    <div className="traffic-pills" role="group" aria-label="按状态筛选">
     {([['all','全部'],['relay','服务器中转'],['direct','115 直连'],['blocked','已拦截中转'],['failed','播放异常']] as const).map(([key,label])=>(
      <button type="button" key={key} className={'traffic-pill'+(filter===key?' active':'')} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>
     ))}
    </div>
    {!rows.length&&<p className="muted">{player||account||filter!=='all'?'没有符合筛选条件的记录。':'暂无播放记录。监控从启用后开始计量，无法回溯此前的 FRP 流量。'}</p>}
    {rows.map((row,i)=><article className="traffic-entry" key={i}>
     <div className="traffic-entry-main">
      <strong>{row.title||(row.item?'媒体 #'+row.item:'媒体请求')}</strong>
      <div className="traffic-meta">
       <span className="traffic-user-tag"><User size={12}/>{row.user||'未识别用户'}</span>
       <span>{row.client}</span>
       {row.device&&<span className="traffic-device-tag"><Smartphone size={12}/>{row.device}</span>}
       <span>{stamp(row.last)}</span>
      </div>
     </div>
     <div className="traffic-entry-status">
      <div>
       <span className={'traffic-mode mode-'+row.mode}>{modes[row.mode]}</span>
       {!!row.active&&<span className="traffic-live">传输中</span>}
      </div>
      <small>{reasons[row.reason]||'播放请求'}</small>
      <small className="traffic-tech">HTTP {row.status} · {row.requests} 次请求{row.interrupted?' · 中断 '+row.interrupted+' 次':''}{row.mode==='blocked'&&row.path_template?' · '+row.path_template:''}{row.mode==='blocked'&&row.content_type?' · '+row.content_type:''}</small>
     </div>
     <div className="traffic-entry-size">
      {row.mode==='relay'?<><strong className="traffic-bytes-relay">{size(row.size)}</strong><small>服务器中转</small></>
       :row.mode==='direct'?<><strong className="traffic-bytes-ok">0 B</strong><small>走 115 直连</small></>
       :row.mode==='blocked'?<><strong className="traffic-bytes-shield">0 B</strong><small>已拦截省流量</small></>
       :<><strong className="traffic-bytes-zero">—</strong><small>未产生流量</small></>}
     </div>
    </article>)}
   </section>
   <p className="traffic-foot">同一影片、用户、播放器和结果的相邻请求在 90 秒内合并，最多保留 120 条。Emby 用户名在登录或播放鉴权后自动识别；302 直连流量直接走 115，不消耗你的服务器或 FRP 带宽。</p>
  </>}
 </div>;
}
