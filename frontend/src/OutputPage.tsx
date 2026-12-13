import {Loading} from './Loading';
import {IosSwitch,useConfirm,useToast} from './themes/LiquidGlassPrimitives';
import {useEffect,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {api,type RunOptions} from './api';
type Output={directory:string;base_url:string;write_nfo:boolean};
export function OutputPage({busy,run}:{busy:boolean;run:(work:()=>Promise<unknown>,options?:RunOptions)=>Promise<void>}){
 const showToast=useToast();
 const query=useQuery({queryKey:['processing-policy'],queryFn:({signal})=>api<{output:Output}&Record<string,unknown>>('/settings/processing-policy',{signal})});
 const address=useQuery({queryKey:['output-address'],queryFn:({signal})=>api<{suggested_base_url:string|null;source:string;error:string|null;legacy_default:boolean}>('/settings/output-address',{signal}),refetchOnWindowFocus:false});
 const [value,setValue]=useState<Output|null>(null),[message,setMessage]=useState('');
 useEffect(()=>{if(query.data&&address.data){const suggestion=address.data.legacy_default&&address.data.suggested_base_url;setValue({...query.data.output,...(suggestion?{base_url:suggestion}:{})});if(suggestion)setMessage('已填入检测到的服务地址，保存后用于新输出；已有STRM未自动改写。');}},[query.data,address.data]);
 if(query.error||address.error)return <p className="error">{query.error?.message||address.error?.message}</p>;
 if(!value)return <Loading label="正在加载输出配置…"/>;
 return <><h1>STRM 输出</h1><p className="subtitle">文件留在115，本地只保存轻量索引和元数据。外部媒体服务的挂载与播放由你处理。</p><section className="panel"><h2>本地目录与播放入口</h2><label>固定基础目录内的输出路径<input value={value.directory} onChange={e=>setValue({...value,directory:e.target.value})}/><small>例如 library/strm，不使用系统临时目录，不允许越出固定基础目录；内部更新不改变输出位置。</small></label><label>播放入口地址<input value={value.base_url} onChange={e=>setValue({...value,base_url:e.target.value})}/><small>采用实际可访问的映序地址。</small>{address.data?.suggested_base_url&&<button type="button" className="text-link" onClick={()=>{setValue({...value,base_url:address.data!.suggested_base_url!});setMessage('已采用检测地址，请保存；已有STRM不会自动改写。');}}>使用检测地址</button>}{address.data?.error&&<small className="error">{address.data.error}</small>}</label><div className="switch-row"><span><b>输出 NFO 元数据</b><small>包含片名、年份、简介和TMDB标识，与STRM同目录。</small></span><IosSwitch checked={value.write_nfo} onChange={next=>setValue({...value,write_nfo:next})} ariaLabel="输出 NFO 元数据"/></div><div className="notice">STRM使用固定签名入口，不把会过期的115直链长期写死。每次播放按客户端标识解析新地址；若上游要求额外Cookie，返回明确错误，不把账号凭证交给播放器。</div><button className="primary" disabled={busy} onClick={()=>run(async()=>{await api('/settings/processing-policy?output_address_confirmed=true','PUT',{...query.data,output:value});setMessage('输出配置已保存，不会移动网盘文件或自动生成索引。');showToast('STRM 输出配置已保存','success');},{domains:['output']})}>保存输出配置</button><p role="status">{message}</p></section><details className="advanced-options"><summary>高级维护 · 核对旧版本输出</summary><OutputRecovery/></details></>;
}

type RecoveryPlan={fingerprint:string;resolved_directory:string;copy_count:number;already_present:number;items:{relative:string;status:string}[];conflicts:{relative?:string;file_id?:string;reason:string}[]};
function OutputRecovery(){
 const askConfirm=useConfirm(),showToast=useToast();
 const [plan,setPlan]=useState<RecoveryPlan|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 async function inspect(){setBusy(true);setError('');setMessage('');try{setPlan(await api<RecoveryPlan>('/output/recovery'));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 async function apply(){
  if(!plan)return;
  const ok=await askConfirm({title:'确认恢复本地索引？',description:'仅将核对通过的 STRM/NFO 复制到固定输出目录，不覆盖不同内容、不删除原文件、不操作 115。',confirmLabel:'确认恢复',tone:'warning'});
  if(!ok)return;
  setBusy(true);setError('');
  try{const result=await api<{copied:number}>('/output/recovery','POST',{fingerprint:plan.fingerprint,confirmed:true});const msg='已恢复 '+result.copied+' 个本地文件，原文件保留；请在媒体服务中重新扫描。';setMessage(msg);showToast(msg,'success');setPlan(null);}
  catch(e){const msg=(e as Error).message;setError(msg);showToast(msg,'error');}
  finally{setBusy(false);}
 }
 return <section className="panel"><h2>核对旧版本输出</h2><p>用于内部更新后索引误写到版本目录的情况。先按完成记录、播放签名和NFO影视标识只读核对，再确认复制；不重新整理115。</p><button disabled={busy} onClick={inspect}>{busy?'处理中…':'只读核对旧输出'}</button>{plan&&<><p>固定输出目录：<code>{plan.resolved_directory}</code></p><p>待复制 {plan.copy_count} 个 · 已存在相同内容 {plan.already_present} 个 · 冲突 {plan.conflicts.length} 个</p><details><summary>查看文件与冲突</summary><ul>{plan.items.map(x=><li key={x.relative}>{x.relative} · {x.status==='copy'?'待复制':'已存在'}</li>)}{plan.conflicts.map((x,i)=><li className="error" key={i}>{x.relative||x.file_id}：{x.reason}</li>)}</ul></details><button className="primary" disabled={busy||!plan.copy_count||!!plan.conflicts.length} onClick={apply}>确认恢复本地索引</button></>}{error&&<p className="error">{error}</p>}{message&&<p className="notice" role="status">{message}</p>}</section>;
}
