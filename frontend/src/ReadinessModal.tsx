import {useEffect, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock3,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {api} from './api';
import {Loading} from './Loading';
import {useToast} from './themes/LiquidGlassPrimitives';

export type SchedulerSubtask = {
  key: string;
  label: string;
  running: boolean;
  enabled: boolean;
  status: 'ready' | 'idle' | 'warning' | 'stopped';
  detail: string;
  next_run?: number | null;
  last_success?: number | null;
  retry_at?: number | null;
  heartbeat?: number | null;
  recoverable?: boolean;
};

export type SchedulerReadiness = {
  ready: boolean;
  status: 'ready' | 'warning' | 'pending';
  running: boolean;
  summary: string;
  tasks: SchedulerSubtask[];
};

export type ReadinessOverviewPayload = {
  runtime: {
    collector_running: boolean;
    configured_channels: number;
    transfer_status: string;
    organizer_running: boolean;
    scheduler_status: string;
    database?: string;
    storage?:{free_bytes?:number;db_bytes?:number;last_channel:number;failed_jobs:number;failed_records:number};
    probes?:Partial<Record<'drive'|'emby'|'re0',{ok:boolean;points?:number;expires?:number}>>;
    output_access?: string;
    output_warning?: boolean;
    uncertain_write?: boolean;
    recovery_job?: number | null;
    subscription_lifecycle_running?: boolean;
    subscription_lifecycle_error?: string;
    runtime_cleanup_running?: boolean;
    scheduler?: SchedulerReadiness;
  };
  connections: {
    drive115_session_saved: boolean;
    tmdb_configured: boolean;
    tmdb_last_check?: {ok: boolean};
    processing_configured?: boolean;
    scheduler_ready?: boolean;
    emby_configured?: boolean;
    re0_configured?: boolean;
    ai_configured?: boolean;
    ai_enabled?: boolean;
  };
  checked_at?: number;
  generated_at?: number;
};

export type ReadinessItem = {
  key: string;
  tier: 'required' | 'recommended';
  title: string;
  status: 'ready' | 'warning' | 'pending';
  hint: string;
  to: string;
  action: string;
  extraLink?: {to: string; label: string};
  subtasks?: SchedulerSubtask[];
};

export type ReadinessSummary = {
  items: ReadinessItem[];
  required: ReadinessItem[];
  recommended: ReadinessItem[];
  requiredReady: number;
  recommendedReady: number;
  totalReady: number;
  totalCount: number;
  pendingRequired: number;
  allCoreReady: boolean;
  allReady: boolean;
};

function computeSchedulerStatus(data: ReadinessOverviewPayload): {
  status: 'ready' | 'warning' | 'pending';
  hint: string;
  subtasks?: SchedulerSubtask[];
} {
  const sched = data.runtime.scheduler;
  if (sched) {
    return {
      status: sched.status,
      hint: sched.summary || (sched.ready ? '后台调度引擎运行中' : '后台调度器状态待检查'),
      subtasks: sched.tasks,
    };
  }
  const hasError =
    data.runtime.scheduler_status === 'error' ||
    data.runtime.scheduler_status === 'blocked_tmdb' ||
    Boolean(data.runtime.subscription_lifecycle_error);
  const alive = Boolean(data.connections.scheduler_ready ?? data.runtime.subscription_lifecycle_running);
  if (hasError) {
    return {
      status: 'warning',
      hint: data.runtime.subscription_lifecycle_error || '部分定时子任务异常，请前往整理设置与日志核对',
    };
  }
  if (alive) {
    return {
      status: 'ready',
      hint: '后台定时整理、订阅核对与运行态清理运行中',
    };
  }
  return {
    status: 'pending',
    hint: '后台定时任务调度器尚未启动运行',
  };
}

export function computeReadiness(data: ReadinessOverviewPayload): ReadinessSummary {
  const c = data.connections;
  const r = data.runtime;
  const tmdbFailed = c.tmdb_configured && c.tmdb_last_check?.ok === false;
  const schedulerState = computeSchedulerStatus(data);
  const probes=r.probes;
  const re0=probes?.re0;
  const expiry=re0?.expires?re0.expires*1000-Date.now():null;
  const points=re0?.points;
  const sourceHints=[
    r.configured_channels+' 个监控频道',
    r.storage?.last_channel?'最近采集成功 '+new Date(r.storage.last_channel*1000).toLocaleString('zh-CN'):null,
    re0?(re0.ok?'RE0 已连接':'RE0 检查未通过，请核对授权和网络'):c.re0_configured?'RE0 已配置':null,
    expiry===null?null:expiry<=0?'令牌已到期':expiry<86400000?'令牌剩余 '+Math.ceil(expiry/3600000)+' 小时':'令牌剩余 '+Math.floor(expiry/86400000)+' 天',
    points==null?null:points===0?'积分为 0，付费资源不可解锁':points+' 积分',
  ].filter(Boolean).join(' · ');

  const items: ReadinessItem[] = [
    {
      key: 'drive115',
      tier: 'required',
      title: '115 网盘授权',
      status: r.uncertain_write || probes?.drive?.ok===false ? 'warning' : c.drive115_session_saved ? 'ready' : 'pending',
      hint: r.uncertain_write ? '写入结果待核对，登录失效时请使用原账号扫码' : probes?.drive?(probes.drive.ok?'目录读取成功':'目录读取失败，请核对网络或重新扫码'): c.drive115_session_saved ? '会话已保存' : '扫码授权 115 以支持转存与整理',
      to: '/settings/drive115',
      extraLink: r.recovery_job ? {to:'/jobs?job='+r.recovery_job,label:'核对任务'} : undefined,
      action: c.drive115_session_saved ? '查看' : '前往授权',
    },
    {
      key: 'tmdb',
      tier: 'required',
      title: 'TMDB 元数据',
      status: !c.tmdb_configured ? 'pending' : tmdbFailed ? 'warning' : 'ready',
      hint: !c.tmdb_configured
        ? '配置 API Key 或 Token 以启用发现与刮削'
        : tmdbFailed
          ? '上次连接检查未通过，请核对凭证'
          : '凭证已配置',
      to: '/settings/tmdb',
      action: c.tmdb_configured && !tmdbFailed ? '查看' : '前往配置',
    },
    {
      key: 'processing',
      tier: 'required',
      title: '整理目录与 STRM 输出',
      status: r.output_warning ? 'warning' : c.processing_configured ? 'ready' : 'pending',
      hint: [c.processing_configured ? '已配置整理目录' : '配置 115 目录与 STRM 输出路径', r.output_access].filter(Boolean).join(' · '),
      to: '/processing',
      action: c.processing_configured ? '查看' : '前往设置',
    },
    {
      key: 'scheduler',
      tier: 'required',
      title: '任务调度器',
      status: schedulerState.status,
      hint: [schedulerState.hint,r.database].filter(Boolean).join(' · '),
      to: '/processing',
      action: '整理调度',
      extraLink: {to: '/jobs', label: '任务中心'},
      subtasks: schedulerState.subtasks,
    },
    {
      key: 'emby',
      tier: 'recommended',
      title: 'Emby 媒体库',
      status: probes?.emby?.ok===false?'warning':c.emby_configured ? 'ready' : 'pending',
      hint: probes?.emby?(probes.emby.ok?'Emby 连接正常':'连接失败，请核对服务器地址和 API 密钥'):c.emby_configured ? 'Emby 已配置' : '连接后可展示馆藏、避免重复转存',
      to: '/settings/emby',
      action: c.emby_configured ? '查看' : '连接 Emby',
    },
    {
      key: 'sources',
      tier: 'recommended',
      title: '资源来源（频道 / RE0）',
      status: re0&&(!re0.ok||points===0||(expiry!==null&&expiry<86400000))?'warning':r.configured_channels>0||c.re0_configured?'ready':'pending',
      hint: r.configured_channels||c.re0_configured?sourceHints:'配置公开频道监控或授权 RE0 资源',
      to: '/channels',
      action: '频道监控',
      extraLink: {to: '/settings/re0', label: 'RE0 设置'},
    },
    {
      key: 'ai',
      tier: 'recommended',
      title: 'AI 识别与小映管家',
      status: c.ai_configured ? 'ready' : 'pending',
      hint: c.ai_configured
        ? c.ai_enabled
          ? '模型已配置且辅助识别已开启'
          : '模型已配置，可驱动小映管家'
        : '配置模型以启用小映找片与 AI 辅助识别',
      to: '/plugins/ai-recognition',
      action: c.ai_configured ? '管理' : '前往配置',
    },
  ];
  const required = items.filter(x => x.tier === 'required');
  const recommended = items.filter(x => x.tier === 'recommended');
  const requiredReady = required.filter(x => x.status === 'ready').length;
  const recommendedReady = recommended.filter(x => x.status === 'ready').length;
  const totalReady = requiredReady + recommendedReady;
  const totalCount = items.length;
  const pendingRequired = required.length - requiredReady;
  return {
    items,
    required,
    recommended,
    requiredReady,
    recommendedReady,
    totalReady,
    totalCount,
    pendingRequired,
    allCoreReady: pendingRequired === 0,
    allReady: totalReady === totalCount,
  };
}

export function useReadinessQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['overview'],
    queryFn: ({signal}) => api<ReadinessOverviewPayload>('/overview', {signal}),
    enabled,
    staleTime: 15000,
  });
}

function formatCheckedTime(ts: number | null): string {
  if (!ts) return '';
  return new Date(ts * 1000).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function statusPillLabel(status: ReadinessItem['status']): string {
  if (status === 'ready') return '已就绪';
  if (status === 'warning') return '需关注';
  return '待配置';
}

export function ReadinessModal({onClose}: {onClose: () => void}) {
  const ref = useRef<HTMLDialogElement>(null);
  const mountedRef = useRef(true);
  const queryClient = useQueryClient();
  const showToast = useToast();
  const query = useReadinessQuery(true);

  const [checking, setChecking] = useState(false);
  const [scanIndex, setScanIndex] = useState(-1);
  const [progressPct, setProgressPct] = useState(0);
  const [freshPayload, setFreshPayload] = useState<ReadinessOverviewPayload | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [recheckError, setRecheckError] = useState('');

  useEffect(() => {
    mountedRef.current = true;
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      mountedRef.current = false;
      if (dialog?.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    const ts = query.data?.checked_at ?? query.data?.generated_at ?? null;
    if (ts && !lastCheckedAt) setLastCheckedAt(ts);
  }, [query.data, lastCheckedAt]);

  const effectiveData = freshPayload ?? query.data ?? null;
  const summary = effectiveData ? computeReadiness(effectiveData) : null;

  const [recovering,setRecovering]=useState('');
  async function recover(key:string){
    setRecovering(key);
    try{
      await api('/overview/workers/'+key+'/recover','POST');
      setFreshPayload(null);
      await query.refetch();
      showToast('已恢复调度，原配置保持不变','success');
    }catch(e){setRecheckError((e as Error).message);}
    finally{setRecovering('');}
  }
  async function handleRecheck() {
    if (checking || query.isPending) return;
    setChecking(true);
    setRecheckError('');
    setScanIndex(0);
    setProgressPct(6);

    const requestPromise = Promise.all([
      api<ReadinessOverviewPayload>('/overview/readiness-check','POST'),
      api<ReadinessOverviewPayload['runtime']['probes']>('/overview/connections-check','POST')
    ]).then(([data,probes])=>({...data,runtime:{...data.runtime,probes}}));
    const total = summary?.items.length ?? 7;

    try {
      const wait = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));
      let fresh: ReadinessOverviewPayload | null = null;
      let requestDone = false;
      let requestErr: unknown = null;

      requestPromise
        .then(res => {
          fresh = res;
          requestDone = true;
        })
        .catch(err => {
          requestErr = err;
          requestDone = true;
        });

      for (let idx = 0; idx < total; idx++) {
        if (!mountedRef.current) return;
        setScanIndex(idx);
        setProgressPct(Math.round(((idx + 0.55) / total) * 100));
        await wait(175);
        if (requestDone && requestErr) throw requestErr;
        if (fresh && mountedRef.current) {
          setFreshPayload(fresh);
        }
        if (!mountedRef.current) return;
        setProgressPct(Math.round(((idx + 1) / total) * 100));
      }

      if (!requestDone) {
        fresh = await requestPromise;
      } else if (requestErr) {
        throw requestErr;
      }

      if (!mountedRef.current || !fresh) return;
      setFreshPayload(fresh);
      setScanIndex(total);
      setProgressPct(100);
      const checkedTs = fresh.checked_at ?? Math.floor(Date.now() / 1000);
      setLastCheckedAt(checkedTs);

      queryClient.setQueryData<ReadinessOverviewPayload | undefined>(['overview'], prev =>
        prev
          ? {
              ...prev,
              runtime: fresh!.runtime,
              connections: fresh!.connections,
              checked_at: checkedTs,
            }
          : fresh!
      );

      const finalSummary = computeReadiness(fresh);
      await wait(160);
      if (!mountedRef.current) return;
      setChecking(false);
      setScanIndex(-1);
      showToast(
        `系统就绪检查已完成：${finalSummary.totalReady}/${finalSummary.totalCount} 项就绪`,
        finalSummary.allCoreReady ? 'success' : 'info'
      );
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = (err as Error).message || '重新检查失败，请稍后重试';
      setRecheckError(msg);
      setChecking(false);
      setScanIndex(-1);
      setProgressPct(0);
      showToast(msg, 'error');
    }
  }

  const itemIndexMap = new Map<string, number>();
  summary?.items.forEach((item, idx) => itemIndexMap.set(item.key, idx));
  const currentScanItem =
    checking && summary && scanIndex >= 0 && scanIndex < summary.items.length
      ? summary.items[scanIndex]
      : null;

  return (
    <dialog
      ref={ref}
      className="readiness-dialog"
      aria-labelledby="readiness-dialog-title"
      onCancel={e => {
        e.preventDefault();
        onClose();
      }}
      onClick={e => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dialog-head readiness-dialog-head">
        <div className="readiness-dialog-title-wrap">
          <span
            className={
              'readiness-dialog-icon' +
              (checking
                ? ' is-scanning'
                : summary
                  ? summary.allCoreReady
                    ? ' is-ready'
                    : ' is-pending'
                  : '')
            }
            aria-hidden="true"
          >
            <ShieldCheck size={20} strokeWidth={2} />
          </span>
          <div className="readiness-dialog-heading-copy">
            <h2 id="readiness-dialog-title">系统健康与就绪检查</h2>
            {summary && (
              <small>
                必选 {summary.requiredReady}/{summary.required.length} · 推荐 {summary.recommendedReady}/
                {summary.recommended.length}
                {lastCheckedAt ? ` · 最近检查 ${formatCheckedTime(lastCheckedAt)}` : ''}
              </small>
            )}
          </div>
          {summary && (
            <span
              className={
                'readiness-pill ' +
                (checking ? 'is-scanning' : summary.allCoreReady ? 'is-ready' : 'is-pending')
              }
            >
              {checking
                ? `检测中 ${Math.min(scanIndex + 1, summary.totalCount)}/${summary.totalCount}`
                : summary.allReady
                  ? `${summary.totalReady}/${summary.totalCount} 已就绪`
                  : summary.allCoreReady
                    ? `${summary.totalReady}/${summary.totalCount} · 核心已就绪`
                    : `待配置 ${summary.pendingRequired} 项`}
            </span>
          )}
        </div>
        <button type="button" className="icon-button" aria-label="关闭系统就绪检查" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      {checking && summary && (
        <div className="readiness-progress-panel" role="status" aria-live="polite">
          <div className="readiness-progress-meta">
            <span className="readiness-progress-label">
              <LoaderCircle size={14} className="readiness-spin" aria-hidden="true" />
              {currentScanItem
                ? `正在检查 ${currentScanItem.title}… (${scanIndex + 1}/${summary.totalCount})`
                : '正在汇总检查结果…'}
            </span>
            <strong className="readiness-progress-pct">{progressPct}%</strong>
          </div>
          <div
            className="readiness-progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPct}
            aria-label="系统就绪检查进度"
          >
            <span className="readiness-progress-fill" style={{width: `${progressPct}%`}} />
          </div>
        </div>
      )}

      <div className="dialog-body readiness-dialog-body">
        {recheckError && (
          <p className="error readiness-recheck-error" role="alert">
            {recheckError}
          </p>
        )}
        {query.isPending && !summary ? (
          <Loading count={4} label="正在检测系统服务就绪状态…" />
        ) : query.error && !summary ? (
          <div className="readiness-dialog-error">
            <p className="error" role="alert">
              {query.error.message}
            </p>
            <button type="button" className="button-soft" onClick={() => void query.refetch()}>
              重新检测
            </button>
          </div>
        ) : (
          summary && (
            <div className="readiness-modal-groups">
              {effectiveData?.runtime.storage?<section className="readiness-modal-group" aria-label="存储与异常">
                <strong>数据盘剩余 {effectiveData.runtime.storage.free_bytes==null?'未知':(effectiveData.runtime.storage.free_bytes/1073741824).toFixed(1)+' GB'} · 数据库 {effectiveData.runtime.storage.db_bytes==null?'未知':(effectiveData.runtime.storage.db_bytes/1048576).toFixed(1)+' MB'}</strong>
                <p className="muted">近 24 小时 · 转存失败或受阻 {effectiveData.runtime.storage.failed_jobs} 条 · 整理异常记录 {effectiveData.runtime.storage.failed_records} 条</p>
              </section>:<small className="muted">点击「重新检查」可读取存储状态，并只读验证已配置的 115、Emby 和 RE0 连接。</small>}
              {(
                [
                  ['核心必选', `完成以下 ${summary.required.length} 项即可启动完整自动化流水线`, summary.required],
                  ['推荐增强', '按需配置以提升片库展示、资源获取与识别能力', summary.recommended],
                ] as const
              ).map(([groupTitle, groupDesc, groupItems]) => (
                <section className="readiness-modal-group" key={groupTitle} aria-label={groupTitle}>
                  <div className="readiness-modal-group-head">
                    <h3>{groupTitle}</h3>
                    <small>{groupDesc}</small>
                  </div>
                  <ul className="readiness-list">
                    {groupItems.map(item => {
                      const idx = itemIndexMap.get(item.key) ?? 0;
                      const isScanningItem = checking && scanIndex === idx;
                      const isQueuedItem = checking && scanIndex < idx;
                      const isRevealedItem = checking && scanIndex > idx;
                      const stateClass = isScanningItem
                        ? ' is-scanning'
                        : isQueuedItem
                          ? ' is-scan-queued'
                          : isRevealedItem
                            ? ' is-scan-revealed'
                            : '';

                      return (
                        <li
                          key={item.key}
                          data-readiness-key={item.key}
                          className={`readiness-item is-${item.status}${stateClass}`}
                        >
                          <span className="readiness-status-icon" aria-hidden="true">
                            {isScanningItem ? (
                              <LoaderCircle size={18} className="readiness-spin" />
                            ) : isQueuedItem ? (
                              <Circle size={18} />
                            ) : item.status === 'ready' ? (
                              <CheckCircle2 size={18} />
                            ) : item.status === 'warning' ? (
                              <AlertCircle size={18} />
                            ) : (
                              <Circle size={18} />
                            )}
                          </span>
                          <div className="readiness-item-copy">
                            <div className="readiness-item-title-row">
                              <b>{item.title}</b>
                              <span
                                className={
                                  'readiness-item-badge ' +
                                  (isScanningItem
                                    ? 'is-scanning'
                                    : isQueuedItem
                                      ? 'is-queued'
                                      : `is-${item.status}`)
                                }
                              >
                                {isScanningItem
                                  ? '检测中…'
                                  : isQueuedItem
                                    ? '等待检测'
                                    : statusPillLabel(item.status)}
                              </span>
                            </div>
                            <small>{isScanningItem ? '正在核验运行状态与配置…' : item.hint}</small>
                            {!!item.subtasks?.length&&!isScanningItem&&<details open={item.status==='warning'} style={{marginTop:6}}>
                              <summary style={{cursor:'pointer',fontSize:12}}>查看运行详情</summary>
                              {item.subtasks.map(sub=><small key={sub.key} style={{display:'block',marginTop:5,whiteSpace:'normal'}}>
                              {sub.label} · {sub.detail}
                              {sub.last_success?' · 最近正常检查 '+new Date(sub.last_success*1000).toLocaleTimeString():''}
                              {sub.recoverable&&<button type="button" className="button-soft" disabled={!!recovering||checking} onClick={()=>void recover(sub.key)}>{recovering===sub.key?'恢复中…':'恢复调度'}</button>}
                              {sub.retry_at?' · 下次重试 '+new Date(sub.retry_at*1000).toLocaleTimeString():''}
                            </small>)}
                            </details>}
                            {item.subtasks && item.subtasks.length > 0 && !isScanningItem && (
                              <div className="readiness-subtasks" aria-label="调度子任务状态">
                                {item.subtasks.map(sub => (
                                  <span
                                    key={sub.key}
                                    className={`readiness-subtask-chip is-${sub.status}`}
                                    title={`${sub.label}：${sub.detail}`}
                                  >
                                    <i aria-hidden="true" />
                                    {sub.label}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="readiness-item-actions">
                            <Link className="readiness-action-link" to={item.to} onClick={onClose}>
                              <span>{item.action}</span>
                              <ArrowRight size={13} aria-hidden="true" />
                            </Link>
                            {item.extraLink && (
                              <Link className="readiness-action-link" to={item.extraLink.to} onClick={onClose}>
                                <span>{item.extraLink.label}</span>
                                <ArrowRight size={13} aria-hidden="true" />
                              </Link>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )
        )}
      </div>

      <div className="dialog-foot readiness-dialog-foot">
        <span className="muted readiness-foot-meta">
          <Clock3 size={13} aria-hidden="true" />
          {lastCheckedAt ? `最近检查：${formatCheckedTime(lastCheckedAt)}` : '点击任意配置项将直接前往对应设置页'}
        </span>
        <div className="readiness-foot-actions">
          <button type="button" className="button-soft" onClick={onClose}>
            完成
          </button>
          <button
            type="button"
            className="primary readiness-recheck-btn"
            disabled={checking || query.isPending}
            onClick={() => void handleRecheck()}
          >
            <RefreshCw size={15} className={checking ? 'readiness-spin' : ''} aria-hidden="true" />
            <span>{checking ? '正在检查…' : '重新检查'}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
