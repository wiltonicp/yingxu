import {useRef,useState,type ChangeEvent,type DragEvent} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {
 AlertTriangle,
 ArchiveRestore,
 CheckCircle2,
 Download,
 FileJson2,
 Loader2,
 Lock,
 ShieldAlert,
 ShieldCheck,
 Upload,
} from 'lucide-react';
import {api} from './api';
import {IosSwitch,useConfirm,useToast} from './themes/LiquidGlassPrimitives';
import './SystemBackup.css';

type BackupModule='config'|'subscriptions'|'processing_rules';
type RestoreStrategy='merge'|'overwrite';

interface BackupExportPayload{
 schema_version:number;
 app_version:string;
 exported_at:string;
 exported_at_ts?:number;
 include_secrets:boolean;
 secrets_included?:string[];
 secrets_redacted?:string[];
 modules:{
  config?:Record<string,unknown>;
  subscriptions?:unknown[];
  confirmed_seasons?:Record<string,Record<string,number>>;
  processing_rules?:Record<string,unknown>;
 };
}

interface BackupPreviewResult{
 valid:boolean;
 schema_version:number;
 app_version:string;
 exported_at:string;
 include_secrets:boolean;
 contains_secrets:boolean;
 secrets_included:string[];
 secrets_included_labels:string[];
 secrets_redacted:string[];
 secrets_redacted_labels:string[];
 modules:{
  config:{present:boolean;count:number;keys:string[];items:string[]};
  subscriptions:{present:boolean;count:number;new_count:number;existing_count:number;confirmed_seasons_count:number};
  processing_rules:{present:boolean;count:number;incoming_dirs:number;has_organized_dir:boolean;has_naming_templates:boolean;scheduling_enabled:boolean;washing_mode:string};
 };
 warnings:string[];
}

interface BackupRestoreResult{
 restored:boolean;
 strategy:RestoreStrategy;
 modules:BackupModule[];
 summary:{
  config_restored:number;
  subscriptions_created:number;
  subscriptions_updated:number;
  subscriptions_removed:number;
  processing_rules_restored:boolean;
 };
 warnings:string[];
}

const MODULE_LABELS:Record<BackupModule,string>={
 config:'系统配置与连接',
 subscriptions:'全部订阅列表',
 processing_rules:'整理设置与规则',
};

const INVALIDATE_KEYS=[
 'tmdb','emby','emby-accounts','emby-connection','re0','re0-status',
 'processing-policy','processing-status','subscriptions','subscription-calendar',
 'channels','collector-status','overview','review-config','access-settings',
 'ai-recognition','daily-checkin','telegram-notifications','readiness',
];

function formatExportTime(iso:string):string{
 if(!iso)return '未知时间';
 const parsed=new Date(iso);
 if(Number.isNaN(parsed.getTime()))return iso;
 return parsed.toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
}

function formatFileSize(bytes:number):string{
 if(bytes<1024)return `${bytes} B`;
 if(bytes<1024*1024)return `${(bytes/1024).toFixed(1)} KB`;
 return `${(bytes/(1024*1024)).toFixed(2)} MB`;
}

export function SystemBackup(){
 const cache=useQueryClient();
 const askConfirm=useConfirm();
 const showToast=useToast();
 const fileInputRef=useRef<HTMLInputElement>(null);

 // Export state
 const [includeSecrets,setIncludeSecrets]=useState(false);
 const [exporting,setExporting]=useState(false);
 const [exportError,setExportError]=useState('');
 const [lastExport,setLastExport]=useState<{filename:string;configCount:number;subCount:number;includeSecrets:boolean;at:string}|null>(null);

 // Import / Preview / Restore state
 const [dragging,setDragging]=useState(false);
 const [parsing,setParsing]=useState(false);
 const [fileMeta,setFileMeta]=useState<{name:string;size:number}|null>(null);
 const [rawBackup,setRawBackup]=useState<Record<string,unknown>|null>(null);
 const [preview,setPreview]=useState<BackupPreviewResult|null>(null);
 const [importError,setImportError]=useState('');
 const [selectedModules,setSelectedModules]=useState<BackupModule[]>([]);
 const [strategy,setStrategy]=useState<RestoreStrategy>('merge');
 const [restoring,setRestoring]=useState(false);
 const [restoreResult,setRestoreResult]=useState<BackupRestoreResult|null>(null);

 async function handleExport(){
  if(exporting)return;
  setExporting(true);
  setExportError('');
  try{
   const data=await api<BackupExportPayload>('/system/backup/export?include_secrets='+(includeSecrets?'true':'false'));
   const now=new Date();
   const datePart=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
   const timePart=`${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}`;
   const filename=`yingxu-backup-${datePart}-${timePart}${includeSecrets?'-secrets':''}.json`;
   const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'});
   const url=URL.createObjectURL(blob);
   const link=document.createElement('a');
   link.href=url;
   link.download=filename;
   document.body.appendChild(link);
   link.click();
   link.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),1200);

   const configCount=Object.keys(data.modules?.config||{}).length;
   const subCount=Array.isArray(data.modules?.subscriptions)?data.modules.subscriptions.length:0;
   setLastExport({filename,configCount,subCount,includeSecrets:Boolean(data.include_secrets),at:formatExportTime(data.exported_at)});
   showToast(`已导出备份文件 ${filename}`,'success');
  }catch(e){
   const msg=(e as Error).message||'导出备份失败';
   setExportError(msg);
   showToast(msg,'error');
  }finally{
   setExporting(false);
  }
 }

 async function inspectFile(file:File){
  setImportError('');
  setRestoreResult(null);
  setPreview(null);
  setRawBackup(null);
  setSelectedModules([]);

  if(file.size>10*1024*1024){
   setImportError('备份文件过大（超过 10 MB），请确认选择了正确的 JSON 备份文件。');
   return;
  }

  setFileMeta({name:file.name,size:file.size});
  setParsing(true);
  try{
   const text=await file.text();
   let parsed:unknown;
   try{
    parsed=JSON.parse(text);
   }catch{
    throw new Error('文件不是合法的 JSON 格式，请检查文件是否损坏。');
   }
   if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)){
    throw new Error('备份文件内容必须为 JSON 对象。');
   }
   const result=await api<BackupPreviewResult>('/system/backup/preview','POST',{backup:parsed});
   setRawBackup(parsed as Record<string,unknown>);
   setPreview(result);

   const defaults:BackupModule[]=[];
   if(result.modules.config.present)defaults.push('config');
   if(result.modules.subscriptions.present)defaults.push('subscriptions');
   if(result.modules.processing_rules.present)defaults.push('processing_rules');
   setSelectedModules(defaults);
   showToast('备份文件校验通过，请确认要恢复的模块','success');
  }catch(e){
   const msg=(e as Error).message||'备份文件预检失败';
   setImportError(msg);
   showToast(msg,'error');
  }finally{
   setParsing(false);
  }
 }

 function handleFileInput(e:ChangeEvent<HTMLInputElement>){
  const file=e.target.files?.[0];
  e.target.value='';
  if(file)void inspectFile(file);
 }

 function handleDragOver(e:DragEvent<HTMLDivElement>){
  e.preventDefault();
  if(!dragging)setDragging(true);
 }

 function handleDragLeave(e:DragEvent<HTMLDivElement>){
  e.preventDefault();
  setDragging(false);
 }

 function handleDrop(e:DragEvent<HTMLDivElement>){
  e.preventDefault();
  setDragging(false);
  const file=e.dataTransfer.files?.[0];
  if(file)void inspectFile(file);
 }

 function toggleModule(mod:BackupModule){
  setSelectedModules(prev=>prev.includes(mod)?prev.filter(x=>x!==mod):[...prev,mod]);
 }

 function clearSelection(){
  setFileMeta(null);
  setRawBackup(null);
  setPreview(null);
  setSelectedModules([]);
  setImportError('');
  setRestoreResult(null);
 }

 async function handleRestore(){
  if(!rawBackup||!preview||selectedModules.length===0||restoring)return;
  const moduleNames=selectedModules.map(m=>MODULE_LABELS[m]).join('、');
  const strategyLabel=strategy==='overwrite'?'覆盖恢复':'合并更新';
  const ok=await askConfirm({
   title:`确认${strategyLabel}备份？`,
   description:strategy==='overwrite'
    ?`即将以覆盖模式恢复「${moduleNames}」。所选模块内不在备份中的现有配置或订阅会被移除（网盘媒体文件与历史记录不受影响），且操作在单一事务内执行，失败将完整回滚。`
    :`即将以合并更新模式恢复「${moduleNames}」。现有同名订阅与配置将按备份更新，其余数据保持不变，且操作在单一事务内执行。`,
   confirmLabel:`确认${strategyLabel}`,
   cancelLabel:'取消',
   tone:strategy==='overwrite'?'danger':'warning',
  });
  if(!ok)return;

  setRestoring(true);
  setImportError('');
  setRestoreResult(null);
  try{
   const result=await api<BackupRestoreResult>('/system/backup/restore','POST',{
    backup:rawBackup,
    modules:selectedModules,
    strategy,
    confirmed:true,
   });
   setRestoreResult(result);
   await Promise.all(INVALIDATE_KEYS.map(key=>cache.invalidateQueries({queryKey:[key]})));
   showToast(`备份恢复完成（${strategyLabel}）`,'success');
  }catch(e){
   const msg=(e as Error).message||'恢复备份失败，数据已自动回滚';
   setImportError(msg);
   showToast(msg,'error');
  }finally{
   setRestoring(false);
  }
 }

 return <section className="system-backup-page" aria-labelledby="backup-page-title">
  <div className="backup-page-header">
   <h1 id="backup-page-title">备份与恢复</h1>
   <p className="subtitle">一键导出或导入系统配置、订阅列表与整理规则；恢复支持预检摘要、按模块勾选与事务原子写入，异常自动回滚。</p>
  </div>

  <div className="backup-grid">
   <section className="panel backup-card" aria-label="导出系统备份">
    <div className="backup-card-head">
     <span className="backup-card-icon is-export" aria-hidden="true"><Download size={19}/></span>
     <div className="backup-card-title">
      <h2>一键导出备份</h2>
      <small>打包配置、订阅策略（含播出时刻/确认季号）与整理规则为 JSON</small>
     </div>
    </div>

    <div className="backup-scope-pills" aria-label="导出内容概览">
     <span>系统与连接配置</span>
     <span>订阅与播出时刻</span>
     <span>目录映射 / 命名 / 洗版规则</span>
    </div>

    <div className="backup-secret-row">
     <div className="backup-secret-copy">
      <label htmlFor="backup-include-secrets">
       <Lock size={14} aria-hidden="true"/>
       <span>包含敏感凭据（Cookie / API Key）</span>
      </label>
      <small>包含 115 Cookie、TMDB Key、Emby Token、TG Bot Token、RE0 密钥及 AI Key</small>
     </div>
     <IosSwitch
      id="backup-include-secrets"
      ariaLabel="包含敏感凭据（Cookie / API Key）"
      checked={includeSecrets}
      disabled={exporting}
      onChange={setIncludeSecrets}
     />
    </div>

    <div className={'backup-security-note '+(includeSecrets?'is-warning':'is-safe')} role="note">
     {includeSecrets?<ShieldAlert size={16} aria-hidden="true"/>:<ShieldCheck size={16} aria-hidden="true"/>}
     <span>
      {includeSecrets
       ?'高敏感模式：导出文件将包含明文 115 Cookie 与各类 API 密钥，仅限个人离线迁移，切勿公开分享或上传公共仓库。'
       :'默认安全脱敏：不导出 115 Cookie / API Key / Token 等敏感凭据，适合日常备份留档，避免误分享泄露。'}
     </span>
    </div>

    <div className="backup-card-actions">
     <button type="button" className="primary backup-action-btn" disabled={exporting} onClick={()=>void handleExport()}>
      {exporting?<><Loader2 size={16} className="backup-spin"/><span>正在打包导出…</span></>:<><Download size={16}/><span>导出备份文件（JSON）</span></>}
     </button>
    </div>

    {exportError&&<p className="error backup-inline-msg" role="alert">{exportError}</p>}

    {lastExport&&<div className="backup-export-receipt" role="status">
     <CheckCircle2 size={16} aria-hidden="true"/>
     <div>
      <strong>已生成：{lastExport.filename}</strong>
      <small>包含 {lastExport.configCount} 项配置 · {lastExport.subCount} 条订阅 · 完整整理规则 · {lastExport.includeSecrets?'含敏感凭据':'已脱敏'} · {lastExport.at}</small>
     </div>
    </div>}
   </section>

   <section className="panel backup-card" aria-label="导入并恢复备份">
    <div className="backup-card-head">
     <span className="backup-card-icon is-import" aria-hidden="true"><ArchiveRestore size={19}/></span>
     <div className="backup-card-title">
      <h2>一键导入恢复</h2>
      <small>上传本地 .json 备份文件，自动校验格式与版本并预览摘要</small>
     </div>
    </div>

    <input
     ref={fileInputRef}
     type="file"
     accept=".json,application/json"
     className="backup-file-input"
     aria-label="选择本地备份 JSON 文件"
     onChange={handleFileInput}
    />

    <div
     className={'backup-dropzone'+(dragging?' is-dragging':'')+(fileMeta?' has-file':'')}
     onDragOver={handleDragOver}
     onDragLeave={handleDragLeave}
     onDrop={handleDrop}
     onClick={()=>!parsing&&!restoring&&fileInputRef.current?.click()}
     role="button"
     tabIndex={0}
     aria-label="拖拽或点击选择本地 JSON 备份文件"
     onKeyDown={e=>{if((e.key==='Enter'||e.key===' ')&&!parsing&&!restoring){e.preventDefault();fileInputRef.current?.click();}}}
    >
     {parsing?<Loader2 size={22} className="backup-spin"/>:fileMeta?<FileJson2 size={22}/>:<Upload size={22}/>}
     <div className="backup-dropzone-copy">
      <strong>{parsing?'正在校验备份文件…':fileMeta?fileMeta.name:'拖拽备份文件到此处，或点击选择 .json 文件'}</strong>
      <small>{fileMeta?`${formatFileSize(fileMeta.size)} · 点击可更换其他备份文件`:'仅支持映序导出的结构化 JSON 备份（≤ 10 MB）'}</small>
     </div>
    </div>

    {importError&&<p className="error backup-inline-msg" role="alert">{importError}</p>}

    {preview&&<div className="backup-preview-box">
     <div className="backup-preview-head">
      <div className="backup-preview-meta">
       <strong>预检通过 · v{preview.app_version}</strong>
       <small>Schema v{preview.schema_version} · 导出于 {formatExportTime(preview.exported_at)}</small>
      </div>
      <span className={'backup-secret-badge '+(preview.contains_secrets?'is-warning':'is-safe')}>
       {preview.contains_secrets?'含敏感凭据':'不含凭据（脱敏）'}
      </span>
     </div>

     {preview.warnings.length>0&&<div className="backup-preview-warnings">
      {preview.warnings.map((w,i)=><p key={i}><AlertTriangle size={14} aria-hidden="true"/><span>{w}</span></p>)}
     </div>}

     <div className="backup-module-list" role="group" aria-label="选择要恢复的模块">
      <label className={'backup-module-item'+(selectedModules.includes('config')?' is-checked':'')+(!preview.modules.config.present?' is-disabled':'')}>
       <input
        type="checkbox"
        checked={selectedModules.includes('config')}
        disabled={!preview.modules.config.present||restoring}
        onChange={()=>toggleModule('config')}
       />
       <span className="backup-module-copy">
        <strong>系统基础与连接配置</strong>
        <small>{preview.modules.config.count>0?`共 ${preview.modules.config.count} 项：${preview.modules.config.items.join('、')}`:'备份中暂无已保存的配置项'}</small>
       </span>
       <b className="backup-module-count">{preview.modules.config.count}</b>
      </label>

      <label className={'backup-module-item'+(selectedModules.includes('subscriptions')?' is-checked':'')+(!preview.modules.subscriptions.present?' is-disabled':'')}>
       <input
        type="checkbox"
        checked={selectedModules.includes('subscriptions')}
        disabled={!preview.modules.subscriptions.present||restoring}
        onChange={()=>toggleModule('subscriptions')}
       />
       <span className="backup-module-copy">
        <strong>全部订阅列表</strong>
        <small>
         共 {preview.modules.subscriptions.count} 条（预计新增 {preview.modules.subscriptions.new_count} · 更新 {preview.modules.subscriptions.existing_count}）
         {preview.modules.subscriptions.confirmed_seasons_count>0?` · 含 ${preview.modules.subscriptions.confirmed_seasons_count} 项确认季号`:''}
        </small>
       </span>
       <b className="backup-module-count">{preview.modules.subscriptions.count}</b>
      </label>

      <label className={'backup-module-item'+(selectedModules.includes('processing_rules')?' is-checked':'')+(!preview.modules.processing_rules.present?' is-disabled':'')}>
       <input
        type="checkbox"
        checked={selectedModules.includes('processing_rules')}
        disabled={!preview.modules.processing_rules.present||restoring}
        onChange={()=>toggleModule('processing_rules')}
       />
       <span className="backup-module-copy">
        <strong>整理设置与规则</strong>
        <small>
         {preview.modules.processing_rules.present
          ?`待整理目录 ${preview.modules.processing_rules.incoming_dirs} 个 · ${preview.modules.processing_rules.has_organized_dir?'含已整理目录':'未设已整理目录'} · 命名与洗版规则`
          :'备份中未包含整理规则'}
        </small>
       </span>
       <b className="backup-module-count">{preview.modules.processing_rules.count}</b>
      </label>
     </div>

     <div className="backup-strategy-group" role="radiogroup" aria-label="冲突处理策略">
      <button
       type="button"
       role="radio"
       aria-checked={strategy==='merge'}
       disabled={restoring}
       className={'backup-strategy-option'+(strategy==='merge'?' is-active':'')}
       onClick={()=>setStrategy('merge')}
      >
       <strong>合并更新（推荐）</strong>
       <small>按项合并配置与订阅，保留本机其余条目</small>
      </button>
      <button
       type="button"
       role="radio"
       aria-checked={strategy==='overwrite'}
       disabled={restoring}
       className={'backup-strategy-option is-danger'+(strategy==='overwrite'?' is-active':'')}
       onClick={()=>setStrategy('overwrite')}
      >
       <strong>覆盖恢复</strong>
       <small>以备份完全替换所选模块内容</small>
      </button>
     </div>

     <div className="backup-card-actions">
      <button type="button" disabled={restoring} onClick={clearSelection}>清除文件</button>
      <button
       type="button"
       className={strategy==='overwrite'?'danger backup-action-btn':'primary backup-action-btn'}
       disabled={restoring||selectedModules.length===0}
       onClick={()=>void handleRestore()}
      >
       {restoring?<><Loader2 size={16} className="backup-spin"/><span>正在事务恢复…</span></>:<><ArchiveRestore size={16}/><span>{strategy==='overwrite'?'确认覆盖恢复':'确认合并恢复'}</span></>}
      </button>
     </div>
    </div>}

    {restoreResult&&<div className="backup-restore-receipt" role="status">
     <CheckCircle2 size={16} aria-hidden="true"/>
     <div>
      <strong>备份恢复成功（{restoreResult.strategy==='overwrite'?'覆盖模式':'合并模式'}）</strong>
      <small>
       配置恢复 {restoreResult.summary.config_restored} 项 · 订阅新增 {restoreResult.summary.subscriptions_created} / 更新 {restoreResult.summary.subscriptions_updated}
       {restoreResult.summary.subscriptions_removed>0?` / 移除 ${restoreResult.summary.subscriptions_removed}`:''}
       {' · '}整理规则{restoreResult.summary.processing_rules_restored?'已恢复':'未变更'}
      </small>
      {restoreResult.warnings.map((w,i)=><small key={i} className="backup-receipt-warn">{w}</small>)}
     </div>
    </div>}
   </section>
  </div>
 </section>;
}
