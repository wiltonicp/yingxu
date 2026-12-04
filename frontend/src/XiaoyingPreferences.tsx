import {useState} from 'react';
import {clearXiaoyingHistory,resizeXiaoyingHistory} from './XiaoyingHistory';
export {clearXiaoyingHistory} from './XiaoyingHistory';

type Retention='off'|'short'|'hour'|'day';
type Preferences={home:'classic'|'assistant';retention:Retention};
const prefKey=(id:number)=>'yingxu.xiaoying.preferences.'+id;

export function readXiaoyingPreferences(id:number):Preferences{
 try{
  const p=JSON.parse(localStorage.getItem(prefKey(id))||'null');
  return {home:p?.home==='assistant'?'assistant':'classic',retention:p?.retention==='off'||p?.retention==='short'||p?.retention==='day'?p.retention:'hour'};
 }catch{return {home:'classic',retention:'hour'};}
}
export function xiaoyingExpiry(id:number,now=Date.now()){
 const p=readXiaoyingPreferences(id);
 if(p.retention==='day'){
  const date=new Date(now);
  return date.setHours(24,0,0,0);
 }
 return now+(p.retention==='off'?0:p.retention==='short'?300000:3600000);
}

export function XiaoyingPreferences({id,onChange}:{id:number;onChange?:()=>void}){
 const [prefs,setPrefs]=useState(()=>readXiaoyingPreferences(id));
 const [error,setError]=useState(false);
 function save(next:Preferences){
  try{localStorage.setItem(prefKey(id),JSON.stringify(next));}
  catch{setError(true);return;}
  setError(false);setPrefs(next);
  if(next.retention==='off')clearXiaoyingHistory(id);
  else if(next.retention!==prefs.retention)resizeXiaoyingHistory(id,xiaoyingExpiry(id));
  if(next.retention!==prefs.retention)onChange?.();
 }
 return <div className="af-preferences af-preferences--ios26">
  <label><span>登录首页</span><select value={prefs.home} onChange={e=>save({...prefs,home:e.target.value==='assistant'?'assistant':'classic'})}><option value="classic">经典</option><option value="assistant">小映</option></select></label>
  <label><span>对话记录保留</span><select value={prefs.retention} onChange={e=>save({...prefs,retention:e.target.value as Retention})}><option value="off">不保留</option><option value="short">5 分钟</option><option value="hour">1 小时</option><option value="day">当天（本机时区零点）</option></select></label>
  {error&&<small role="alert">浏览器没有保存这次设置。请检查是否允许本站使用本地存储。</small>}
 </div>;
}
