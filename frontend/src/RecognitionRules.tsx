import {useState} from 'react';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {api} from './api';
import {useConfirm, useToast} from './themes/LiquidGlassPrimitives';
import './recognitionRules.css';

type Draft={id:string;alias:string;directory:string;media_type:'tv'|'movie';tmdb_id:string};
type Rule=Draft&{title:string;year:string};
const empty:Draft={id:'',alias:'',directory:'',media_type:'tv',tmdb_id:''};
const url='/processing/aliases';

export function IdentityEvidence({item}:{item:{confidence?:string;evidence?:string[];episodes?:number[]}}){
 if(!item.confidence&&!item.episodes?.length)return null;
 return <section className="identity-evidence">
  <strong>识别依据 · {item.confidence||'待核验'}</strong>
  {item.episodes?.length&&<p>合并文件 · 第 {item.episodes.join('、')} 集</p>}
  <div>{item.evidence?.map(text=><span key={text}>{text}</span>)}</div>
 </section>;
}

export function RecognitionRules({initial}:{initial?:Partial<Draft>}){
 const [open,setOpen]=useState(false),[draft,setDraft]=useState<Draft>({...empty,...initial});
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const cache=useQueryClient(),ask=useConfirm(),toast=useToast();
 const query=useQuery({queryKey:['recognition-aliases'],queryFn:()=>api<Rule[]>(url),enabled:open});
 const edit=(row:Draft)=>{setError('');setDraft({id:row.id,alias:row.alias,directory:row.directory,media_type:row.media_type,tmdb_id:row.tmdb_id});};
 async function change(remove?:Rule){
  if(busy)return;
  if(!await ask({title:remove?'删除这条纠错规则？':'保存这条纠错规则？',description:remove?'后续识别将不再应用「'+remove.alias+'」。':'当'+(draft.directory?'目录「'+draft.directory+'」':'所有目录')+'内的解析片名匹配「'+draft.alias+'」时，使用 TMDB '+draft.tmdb_id+' 核验。此操作会影响后续自动整理。',tone:remove?'danger':'default',confirmLabel:remove?'删除':'确认保存'}))return;
  setBusy(true);setError('');
  try{
   if(remove){await api(url+'/'+remove.id,'DELETE');toast('已删除规则','success');}
   else{const saved=await api<Rule>(url,'PUT',draft);toast('已记住「'+saved.alias+'」对应《'+saved.title+'》','success');}
   edit(empty);await cache.invalidateQueries({queryKey:['recognition-aliases']});
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <details className="recognition-rules" onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary>{initial?'记住这次修正':'别名与纠错记忆'}</summary>
  <p>只匹配完整片名或简称。可限定直接上级目录，留空则对所有目录生效。明确的 TMDB ID 优先。</p>
  <div className="rule-fields">
   <label>原片名或简称<input value={draft.alias} maxLength={120} placeholder="例如：庆余二" onChange={e=>setDraft({...draft,alias:e.target.value})}/></label>
   <label>影视类别<select value={draft.media_type} onChange={e=>setDraft({...draft,media_type:e.target.value as 'tv'|'movie'})}><option value="tv">剧集</option><option value="movie">电影</option></select></label>
   <label>TMDB ID<input value={draft.tmdb_id} maxLength={12} inputMode="numeric" onChange={e=>setDraft({...draft,tmdb_id:e.target.value})}/></label>
   <label>限定目录（可选）<input value={draft.directory} maxLength={150} placeholder="单层目录名" onChange={e=>setDraft({...draft,directory:e.target.value})}/></label>
  </div>
  <div className="card-actions"><button type="button" className="button-soft" disabled={busy||!draft.alias.trim()||!/^[1-9]\d{0,11}$/.test(draft.tmdb_id)} onClick={()=>void change()}>{draft.id?'核验并更新':'核验并保存'}</button>{draft.id&&<button type="button" disabled={busy} onClick={()=>edit(empty)}>取消编辑</button>}</div>
  {(error||query.error)&&<p className="error" role="alert">{error||query.error?.message}</p>}
  {query.data?.map(row=><div className="alias-row" key={row.id}>
   <span><b>{row.alias} → {row.title} ({row.year})</b><small>{row.directory||'全部目录'} · {row.media_type==='movie'?'电影':'剧集'} · TMDB {row.tmdb_id}</small></span>
   <button className="button-soft" type="button" disabled={busy} onClick={()=>edit(row)}>编辑</button>
   <button type="button" disabled={busy} onClick={()=>void change(row)}>删除</button>
  </div>)}
 </details>;
}
