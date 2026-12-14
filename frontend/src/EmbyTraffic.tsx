import {useState} from 'react';
import {Link} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {Activity,ArrowUpRight,ArrowLeft,RefreshCw,Radio,Server,AlertTriangle} from 'lucide-react';
import {api} from './api';
import {Loading} from './Loading';
import './EmbyTraffic.css';

type Counts={direct:number;relay:number;redirect:number;failed:number;media_bytes:number;other_bytes:number};
const modes={relay:'服务器中转',direct:'115 跳转',redirect:'上游跳转',failed:'请求失败'};
type Mode=keyof typeof modes;
type Entry={mode:Mode;reason:string;client:string;item:string;title:string;first:number;last:number;active:number;requests:number;size:number;status:number;interrupted:number};
type Traffic={started:number;updated:number;warning:boolean;direct_only?:boolean;listener:{port:number|null;state:string;error:string|null};today:Counts;total:Counts;rate:number;clients:Record<string,Counts>;days:(Counts&{date:string})[];rows:Entry[]};
const reasons:Record<string,string>={
 direct:'已返回 115 临时直链',direct_compat:'已返回 115 临时直链（兼容模式）',multiple:'未选定唯一媒体源',unmanaged:'未识别为映序管理的 STRM',
 missing_static:'播放请求缺少 static=true',not_static:'未请求静态串流',transcode_params:'请求包含转码参数',relay_blocked:'已开启仅直连，阻止服务器中转',
 playlist:'HLS / DASH 播放列表',segment:'媒体分片，经 Emby 返回',
 download:'文件下载请求',file:'原始文件读取 (/Items/File)',audio:'音频流',other_stream:'其他媒体流，未命中跳转路径',upstream_redirect:'Emby 返回重定向',
 login:'请从反代入口重新登录',permission:'播放权限或直串条件不满足',missing:'媒体或索引不存在',unsupported:'服务或直链不可用',
 lookup_error:'媒体核验或地址解析失败',static:'静态播放请求未成功'
};
const size=(n:number)=>{
 const i=Math.min(4,Math.floor(Math.log2(Math.max(1,n))/10));
 return (n/1024**i).toLocaleString('zh-CN',{maximumFractionDigits:i?2:0})+' '+['B','KiB','MiB','GiB','TiB'][i];
};
const stamp=(n:number)=>new Date(n*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});

export default function EmbyTraffic(){
 const [filter,setFilter]=useState<Mode|'all'>('all'),[player,setPlayer]=useState(''),[live,setLive]=useState(true);
 const query=useQuery({queryKey:['emby-traffic'],queryFn:({signal})=>api<Traffic>('/settings/emby/traffic',{signal}),refetchInterval:live?5000:false,refetchIntervalInBackground:false});
 const d=query.data;
 const clients=Object.entries(d?.clients||{}).sort((a,b)=>b[1].media_bytes-a[1].media_bytes);
 const names=[...new Set([...clients.map(x=>x[0]),...(d?.rows||[]).map(r=>r.client),player].filter(Boolean))];
 const rows=d?.rows.filter(r=>(filter==='all'||r.mode===filter)&&(!player||r.client===player))||[];
 const running=d?.listener.state==='running';
 const maxBytes=Math.max(1,...(d?.days||[]).map(x=>x.media_bytes));
 return <div className="traffic-view">
  <Link className="text-link" to="/settings/emby"><ArrowLeft size={15}/> 返回 Emby 配置</Link>
  <div className="page-title"><div><h1>302 播放监控</h1>
   <p className="subtitle">{running?'反代运行中 · 端口 '+d.listener.port:d?.listener.error||'当前反代未运行'}{d?.direct_only?' · 仅允许直连':''}{d?' · 更新于 '+stamp(d.updated):''}</p></div>
   <div className="traffic-tools"><button className="button-soft" aria-pressed={live} onClick={()=>setLive(!live)}><Radio size={15}/>{live?'每 5 秒刷新':'已暂停刷新'}</button>
   <button className="button-soft" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw size={15}/>刷新</button></div>
  </div>
  {query.error&&<p className="error" role="alert">{query.error.message}</p>}
  {query.isPending&&<Loading count={3}/>}
  {d&&<>
   {d.warning&&<p className="error">监控历史读写异常，请检查数据目录。当前统计可能不完整。</p>}
   <div className="traffic-stats">
    <div className="panel"><span><Server size={17}/>今日中转流量</span><b>{size(d.today.media_bytes)}</b><small>{d.today.relay} 次媒体请求</small></div>
    <div className="panel"><span><Activity size={17}/>中转速度</span><b>{size(d.rate)}/s</b><small>最近 5 秒平均发送速度</small></div>
    <div className="panel"><span><ArrowUpRight size={17}/>今日 115 跳转</span><b>{d.today.direct} 次</b><small>已发出 302 响应</small></div>
    <div className="panel"><span><AlertTriangle size={17}/>今日请求失败</span><b>{d.today.failed} 次</b><small>其他 HTTP 响应 {size(d.today.other_bytes)}</small></div>
   </div>
   {d.today.media_bytes>0&&<div className="traffic-alert"><AlertTriangle size={18}/><span>今天已有 {size(d.today.media_bytes)} 媒体数据经服务器发出。通过 FRP 访问时，这部分会占用隧道流量。</span>
    <button type="button" className="button-soft" onClick={()=>{setFilter('relay');setPlayer('');document.getElementById('traffic-history')?.scrollIntoView({behavior:'smooth'});}}>只看中转</button></div>}
   <section className="panel">
    <h2>今日播放器用量</h2>
    {clients.length===0?<p className="muted">今天尚未收到媒体请求。播放器需连接反代入口，局域网测试也会记录。</p>:
    clients.map(([name,c])=><button type="button" key={name} className="traffic-client" aria-pressed={player===name} onClick={()=>setPlayer(player===name?'':name)}>
      <span><strong>{name}</strong><small>115 跳转 {c.direct} · 中转 {c.relay} · 失败 {c.failed}</small></span>
      <span className="traffic-track"><i style={{width:100*c.media_bytes/Math.max(1,d.today.media_bytes)+'%'}}/></span>
      <b>{size(c.media_bytes)}</b>
    </button>)}
    <details><summary>每日中转明细 · 累计 {size(d.total.media_bytes)}</summary>
     {d.days.map(x=><div className="traffic-day" key={x.date}><span>{x.date}</span><span className="traffic-track"><i style={{width:100*x.media_bytes/maxBytes+'%'}}/></span><strong>{size(x.media_bytes)}</strong></div>)}
     <small>始于 {stamp(d.started)} · 按北京时间统计，保留最近 7 个有记录的日期。</small>
    </details>
   </section>
   <section className="panel" id="traffic-history">
    <div className="traffic-heading"><h2>最近播放请求</h2><div className="traffic-tools">
     <select aria-label="筛选播放器" value={player} onChange={e=>setPlayer(e.target.value)}><option value="">全部播放器</option>{names.map(name=><option key={name}>{name}</option>)}</select>
     <select aria-label="筛选播放方式" value={filter} onChange={e=>setFilter(e.target.value as Mode|'all')}><option value="all">全部方式</option>{Object.entries(modes).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
    </div></div>
    {!rows.length&&<p className="muted">{player||filter!=='all'?'没有符合筛选条件的记录。':'暂无播放记录。监控从启用后开始计量，无法回溯此前的 FRP 流量。'}</p>}
    {rows.map((row,i)=><article className="traffic-entry" key={i}>
     <div><strong>{row.title|| (row.item?'媒体 #'+row.item:'媒体请求')}</strong><small>{row.client} · {stamp(row.last)}</small></div>
     <div><span className={'traffic-mode mode-'+row.mode}>{modes[row.mode]}</span>{!!row.active&&<span className="traffic-live">传输中</span>}
      <small>{reasons[row.reason]||'播放请求'} · HTTP {row.status}{row.interrupted?' · 中断 '+row.interrupted+' 次':''}</small></div>
     <div><strong>{row.mode==='relay'?size(row.size):'—'}</strong><small>{row.requests} 次请求</small></div>
    </article>)}
   </section>
   <p className="traffic-foot">同一媒体、播放器和结果的相邻请求在 90 秒内合并，最多展示 120 组。播放器按客户端标识推断。分片不一定代表转码，302 仅表示已返回跳转。统计反代发出的 HTTP 响应体，不含协议开销、WebSocket 或播放器直连 115 的数据，和 FRP 账单可能不同。</p>
  </>}
 </div>;
}
