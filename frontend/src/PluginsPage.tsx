import {Suspense, lazy} from 'react';
import {useNavigate, useParams} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {ArrowRight, ImagePlus, Network, Sparkles} from 'lucide-react';
import {api} from './api';
import './plugins.css';

const loadAiRecognitionSettings = () => import('./AiRecognitionSettings').then(m => ({default: m.AiRecognitionSettings}));
const loadEmbyLibraryCoverDialog = () => import('./EmbyLibraryCoverDialog').then(m => ({default: m.EmbyLibraryCoverDialog}));
const loadAccessSettingsDialog = () => import('./AccessSettings').then(m => ({default: m.AccessSettingsDialog}));

const AiRecognitionSettings = lazy(loadAiRecognitionSettings);
const EmbyLibraryCoverDialog = lazy(loadEmbyLibraryCoverDialog);
const AccessSettingsDialog = lazy(loadAccessSettingsDialog);

const AI_RECOGNITION_ENDPOINT = '/settings/plugins/ai-recognition';

const builtInPlugins = [
 {id:'ai-recognition', name:'AI 识别', icon:Sparkles, dialog:AiRecognitionSettings, preload:loadAiRecognitionSettings, description:'同时驱动小映管家与自动整理辅助识别；为自动整理补充影视身份与季集，通过 TMDB 核验后自动整理。'},
 {id:'emby-cover', name:'Emby 封面生成', icon:ImagePlus, dialog:EmbyLibraryCoverDialog, preload:loadEmbyLibraryCoverDialog, description:'批量制作 Emby 媒体库横版封面，自动选材，预览后确认同步。'},
 {id:'access',name:'访问与反代',icon:Network,dialog:AccessSettingsDialog,preload:loadAccessSettingsDialog,description:'管理可信访问地址与反向代理入口。'},
] as const;

const statusLabels={enabled:'已启用',disabled:'未启用',error:'状态读取失败',loading:'读取中…',preview:'可用'};

export function PluginsPage(){
 const ai=useQuery({queryKey:[AI_RECOGNITION_ENDPOINT],queryFn:({signal})=>api<{enabled:boolean}>(AI_RECOGNITION_ENDPOINT,{signal})});
 const {plugin:active}=useParams();
 const navigate=useNavigate();
 const ActiveDialog=builtInPlugins.find(plugin=>plugin.id===active)?.dialog;
 return <>
  <div className="page-title"><div><h1>插件</h1><p className="subtitle">管理内置扩展能力与外部访问服务，按需开启并配置参数。</p></div></div>
  <section className="built-in-plugins" aria-label="内置插件">
   {builtInPlugins.map(({id,name,icon:Icon,description,preload})=>{
    const status=id!=="ai-recognition"?"preview":ai.data?(ai.data.enabled?"enabled":"disabled"):ai.isError?"error":"loading";
    const warm=()=>{void preload();};
    return <article className="panel built-in-plugin" key={id} aria-labelledby={id} onMouseEnter={warm}>
     <div className="built-in-plugin-heading">
      <span className="built-in-plugin-icon" data-plugin={id} aria-hidden="true"><Icon size={22} strokeWidth={1.9}/></span>
      <h2 id={id}>{name}</h2>
      <span className="built-in-plugin-status" data-status={status}>{statusLabels[status]}</span>
     </div>
     <p className="built-in-plugin-description" title={description}>{description}</p>
     <div className="built-in-plugin-actions"><button type="button" className="button-soft" aria-haspopup="dialog" aria-label={'管理 '+name} onMouseEnter={warm} onFocus={warm} onClick={()=>navigate("/plugins/"+id)}><span>管理</span><ArrowRight size={14} aria-hidden="true"/></button></div>
    </article>;
   })}
  </section>
  {ActiveDialog&&<Suspense fallback={null}><ActiveDialog close={()=>navigate("/plugins",{replace:true})}/></Suspense>}
 </>;
}
