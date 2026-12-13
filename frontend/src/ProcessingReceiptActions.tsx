import {submitProcessing} from './ManualProcessing';
import {useConfirm,useToast} from './themes/LiquidGlassPrimitives';
import {useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {ScanSearch,Play,EyeOff,Undo2} from 'lucide-react';
import {api} from './api';
export function ProcessingReceiptActions({fileId,updatedAt,disabled=false,ignored=false,dismissOnly=false,compact=false,onMessage}:{fileId:string;updatedAt:number;disabled?:boolean;ignored?:boolean;dismissOnly?:boolean;compact?:boolean;onMessage?:(s:string)=>void}){
 const cache=useQueryClient(),askConfirm=useConfirm(),showToast=useToast(),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 async function action(work:()=>Promise<string>){setBusy(true);setError('');try{const text=await work();setMessage(text);onMessage?.(text);showToast(text,'success');await Promise.all([cache.invalidateQueries({queryKey:['overview']}),cache.invalidateQueries({queryKey:['processing-status']}),cache.invalidateQueries({queryKey:['processing-records']}),cache.invalidateQueries({queryKey:['processing-record']}),cache.invalidateQueries({queryKey:['processing-history']}),cache.invalidateQueries({queryKey:['task-center']}),cache.invalidateQueries({queryKey:['jobs']})]);}catch(e){const msg=(e as Error).message;setError(msg);showToast(msg,'error');}finally{setBusy(false);}}
 async function dismiss(){
  const ok=await askConfirm({
   title:ignored?'恢复待处理提示？':'忽略此失败记录？',
   description:ignored?'恢复此记录的待处理提示？不会自动执行网盘操作。':'只移出待处理提示，保留原始错误和历史；不删除、不移动网盘文件，也不把失败标记为成功。',
   confirmLabel:ignored?'确认恢复':'确认忽略',
   tone:ignored?'default':'warning',
  });
  if(!ok)return;
  void action(async()=>{const r=await api<{uncertain_operation_preserved:boolean}>('/processing/receipts/'+fileId+'/dismiss','POST',{confirmed:true,dismissed:!ignored,expected_updated_at:updatedAt});return ignored?'已恢复待处理提示，尚未执行网盘操作。':r.uncertain_operation_preserved?'已忽略提示；未确认的操作记录与账号写入保护仍保留。':'已忽略记录，不再显示为待处理；历史和网盘文件保留。';});
 }
 async function resumeTask(){
  const ok=await askConfirm({
   title:'核对后继续原任务？',
   description:'先核对实际位置，再继续原任务？可能执行移动、改名或已验证的清理。',
   confirmLabel:'确认继续',
   tone:'warning',
  });
  if(!ok)return;
  void action(async()=>{await submitProcessing({kind:'resume',file_id:fileId});return '已提交后台继续整理，可切换页面；进度请查看任务中心';});
 }
 return <div className="receipt-action-group"><div className="receipt-action-buttons">{!dismissOnly&&!ignored&&<><button type="button" className="action-inspect" disabled={disabled||busy} onClick={()=>action(async()=>{const r=await api<{verified:boolean;resolved?:boolean}>('/processing/receipts/'+fileId+'/inspect','POST');return r.resolved?'只读核对确认：保留版正常，重复源文件已不存在；此条已标记跳过。':r.verified?'只读核对通过，可选择继续。':'结果尚未明确，保持原任务记录。';})}><ScanSearch size={16}/>只读核对</button><button type="button" className="action-resume" disabled={disabled||busy} onClick={()=>void resumeTask()}><Play size={16}/>核对后继续</button></>}<button type="button" className={ignored?'action-restore':'action-ignore'} aria-label={ignored?'恢复待处理':'忽略此记录'} disabled={disabled||busy} onClick={()=>void dismiss()}>{ignored?<Undo2 size={16}/>:<EyeOff size={16}/>} {compact?(ignored?'恢复':'忽略'):(ignored?'恢复待处理':'忽略此记录')}</button></div>{error&&<p className="error" role="alert">{error}</p>}{!onMessage&&message&&(!dismissOnly||message.includes('写入保护'))&&<p className="muted" role="status">{message}</p>}</div>;
}
