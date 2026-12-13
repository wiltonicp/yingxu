import {useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent} from 'react';
import {Link} from 'react-router-dom';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {
  Bookmark,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Compass,
  Flame,
  FolderInput,
  HelpCircle,
  Inbox,
  KeyRound,
  Layers,
  Link2,
  ListChecks,
  LoaderCircle,
  MessageSquare,
  Moon,
  Search,
  Settings,
  SkipForward,
  Sparkles,
  Star,
  Sun,
  X,
} from 'lucide-react';
import {useColorMode} from './Theme';
import {AmbientStage, BrandLensMark, useConfirm, useToast} from './themes/LiquidGlassPrimitives';
import {AccountPreferencesPanel} from './AccountPreferencesPanel';
import {NotificationCenter} from './NotificationCenter';
import {api, type Media, type MediaRequest, type Subscription} from './api';
import './AiFindPage.css';
import {XiaoyingPosterRecords, latestRecords, subscriptionRecords, type LatestMedia, type PosterRecord} from './XiaoyingSubscriptions';
import {readXiaoyingPreferences, xiaoyingExpiry} from './XiaoyingPreferences';
import {
  clearXiaoyingHistory,
  readXiaoyingHistory,
  writeXiaoyingHistory,
  type Ack,
  type BatchShareItem,
  type BatchSharePayload,
  type RecordPanel,
  type Reply,
  type Result,
  type ScheduleCard,
  type ShareCandidate,
  type Turn,
} from './XiaoyingHistory';

type Task = {title: string; state: string; job_id?: number; at: number};
type RankingItem = Media & {overview?: string; score?: number | null};
type Panel = 'subscriptions' | 'latest' | 'tasks' | 'ranking' | 'reviews';

const sourceLabels: Record<string, string> = {
  not_found: '未找到资源',
  mismatch: '已检查的候选没有符合条件的资源',
  unavailable: '读取失败或来源未配置',
  partial: '已有候选；部分清单读取失败',
  found: '已核实候选',
};

const taskLabels: Record<string, string> = {
  queued: '已提交，正在排队',
  transferring: '正在转存',
  transferred: '已转存，还没整理入库',
  organizing: '已转存，正在整理',
  organize_failed: '已转存，不过整理没完成。请前往任务中心查看。',
  failed: '转存没完成，请在任务详情核对来源和授权。',
  needs_check: '结果还没核实，请查看任务进度',
  accepted: '已提交，还没确认入库',
  rejected: '这次没提交成功，请重新核对',
  review_pending: '申请已送审，等管理员处理',
  review_approved: '审核已通过，还没确认入库',
  review_rejected: '申请未通过审核',
};

const taskProgressMeta: Record<string, {pct: number; color: string; badge: string}> = {
  queued: {pct: 22, color: '#007AFF', badge: '排队中'},
  accepted: {pct: 26, color: '#007AFF', badge: '已受理'},
  transferring: {pct: 48, color: '#007AFF', badge: '转存中'},
  transferred: {pct: 66, color: '#5856D6', badge: '已转存'},
  organizing: {pct: 84, color: '#5856D6', badge: '整理中'},
  organized: {pct: 100, color: '#34C759', badge: '已入库'},
  review_pending: {pct: 36, color: '#FF9500', badge: '待审核'},
  review_approved: {pct: 62, color: '#34C759', badge: '已通过'},
  needs_check: {pct: 55, color: '#FF9500', badge: '待核对'},
  organize_failed: {pct: 100, color: '#FF3B30', badge: '整理异常'},
  failed: {pct: 100, color: '#FF3B30', badge: '转存失败'},
  rejected: {pct: 100, color: '#FF3B30', badge: '未提交'},
  review_rejected: {pct: 100, color: '#FF3B30', badge: '未通过'},
};

const panelMeta: Record<Panel, {label: string; sheetTitle: string; waiting: string; color: string}> = {
  subscriptions: {
    label: '我的订阅',
    sheetTitle: '我的订阅 · 追更中',
    waiting: '小映去看看你的订阅…',
    color: '#007AFF',
  },
  latest: {
    label: '入库记录',
    sheetTitle: '最近入库记录',
    waiting: '小映去看看最近入库了什么…',
    color: '#5856D6',
  },
  tasks: {
    label: '任务进度',
    sheetTitle: '当前任务进度',
    waiting: '小映正在核对任务进度…',
    color: '#34C759',
  },
  ranking: {
    label: '排行榜',
    sheetTitle: '本周热门影视榜',
    waiting: '小映正在获取本周热门榜单…',
    color: '#FF9500',
  },
  reviews: {
    label: '待审核',
    sheetTitle: '待审核申请',
    waiting: '小映去看看有哪些申请待审核…',
    color: '#AF52DE',
  },
};

const shortcuts = [
  {name: '找片', alias: 'zhaopian', title: '精准搜片', action: 'find', hint: '输入片名、年份或想补的季集', color: '#007AFF'},
  {name: '订阅', alias: 'dingyue', title: '我的订阅', action: 'subscriptions', hint: '查看自己的订阅与追更进度', color: '#5856D6'},
  {name: '入库记录', alias: 'ruku', title: '最近入库', action: 'latest', hint: '查看你能访问的最近入库', color: '#34C759'},
  {name: '任务', alias: 'renwu', title: '任务进度', action: 'tasks', hint: '查看提交、转存、整理和审核进度', color: '#0EA5E9'},
  {name: '排行榜', alias: 'paihangbang', title: '本周热榜', action: 'ranking', hint: '查看 TMDB 本周热门影视', color: '#FF9500'},
  {name: '待审核', alias: 'daishenhe', title: '待审核申请', action: 'reviews', hint: '查看待审核的订阅申请', color: '#AF52DE'},
  {name: '帮助', alias: 'help', title: '使用帮助', action: 'help', hint: '查看找片、追剧日历与 115 链接批量转存说明', color: '#0A84FF'},
  {name: '清空', alias: 'qingkong', title: '清空对话', action: 'clear', hint: '只清除本地对话，不取消任务', color: '#8E8E93'},
] as const;

const share115Pattern = /(?:https?:\/\/)?(?:(?:www\.)?(?:115\.com|115cdn\.com|anxia\.com|115vod\.com)\/s\/|share\.115\.com\/)[A-Za-z0-9]+/gi;
const scheduleHintPattern = /(?:今天|今日|今晚|明天|明日|这周|本周|下周|未来|最近|近期).*(?:更新|追剧|排期|日历|看啥|看什么|更啥|更什么|上映)|(?:待上映|即将上映|追剧日历|订阅日历|什么时候上映|什么时候更|下一集什么时候|几点更|周几更)/;

function countShareLinks(text: string) {
  const matches = text.match(share115Pattern);
  if (!matches) return 0;
  return new Set(matches.map(m => m.toLowerCase())).size;
}

function scheduleTone(state: string) {
  switch (state) {
    case 'airing_today':
      return 'today';
    case 'waiting_air':
      return 'silent';
    case 'upcoming_silent':
      return 'upcoming';
    case 'missing_aired':
      return 'missing';
    case 'ended':
      return 'ended';
    default:
      return 'neutral';
  }
}

function batchStatusTone(status: string) {
  switch (status) {
    case 'ready':
      return 'ready';
    case 'needs_confirm':
      return 'confirm';
    case 'needs_password':
      return 'password';
    case 'invalid':
      return 'invalid';
    case 'skipped':
      return 'skipped';
    case 'transferred':
      return 'transferred';
    case 'failed':
      return 'failed';
    default:
      return 'neutral';
  }
}

function formatBytes(size?: number | null) {
  if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) return '';
  if (size >= 1024 ** 3) return (size / 1024 ** 3).toFixed(2) + ' GiB';
  if (size >= 1024 ** 2) return (size / 1024 ** 2).toFixed(1) + ' MiB';
  return Math.max(1, Math.round(size / 1024)) + ' KiB';
}

function searchError(error: unknown) {
  const detail = error instanceof Error ? error.message : '';
  const known: Record<string, string> = {
    '选择或确认已失效，请重新搜索': '这次选择过期了。请重新找片，再选一次。',
    '请先搜索，再选择候选作品': '小映还没有候选清单。请先告诉我片名。',
    '该序号不在候选中': '这个序号不在候选清单里。请选一个现有序号。',
    '当前状态不支持候选项选择': '当前对话状态不支持点选候选，请重新发送消息或 115 分享链接。',
    '批量 115 分享队列已过期或已结束，请重新发送分享链接': detail,
    '请输入有效的 4–8 位字母/数字提取码': detail,
    '请指定要操作的队列条目序号': detail,
    '单条查找消息过长，请精简片名和筛选条件': detail,
    '请只输入片名和筛选条件，不要输入链接或凭证': '请不要在对话里发非 115 链接或凭证；找片时告诉小映片名和筛选条件，转存入库可直接粘贴单条或多条 115 分享链接。',
    '仅管理员可执行 115 分享转存与整理入库；如需观影，可直接告诉小映片名提交订阅申请。': detail,
    '小映还没启用，或模型还没配置好。请联系管理员。': detail,
    '小映管家尚未启用（服务端环境变量 YINGXU_AI_FIND_ENABLED 未开启）。': detail,
    '小映管家尚未启用，请联系管理员开启。': detail,
    'AI 模型尚未配置，请前往「插件 → AI 识别」完成模型配置。': detail,
    '小映的 AI 模型尚未配置好，请联系管理员。': detail,
    '小映这次没能理解你的消息。请稍后重试；如果一直这样，请联系管理员检查模型。': detail,
  };
  return Object.hasOwn(known, detail) ? known[detail] : '小映暂时没查到结果。请稍后重试；如果一直这样，请联系管理员。';
}

function receiptMessage(ack: Ack) {
  if (ack.state === 'accepted') {
    if(ack.scope_label){
      const quality=ack.quality==='2160p'?'4K':ack.quality||'统一策略';
      return ack.action==='request'
        ? `已提交申请 · ${ack.scope_label} · ${quality}，等待管理员审核。`
        : `已订阅 · ${ack.scope_label} · ${quality}。可在「我的订阅」查看补集进度。`;
    }
    if (ack.action === 'request') return ack.status === 'pending' || !ack.status ? '申请已送审，等管理员处理；这不代表已经入库。' : '申请已登记，请到任务进度查看审核状态。';
    if (ack.action === 'subscribe') {
      return ack.quality
        ? `已按 ${ack.quality} 画质提交订阅，可以在「我的订阅」看进展，还没确认入库。`
        : '订阅已提交，可以在「我的订阅」看进展，还没确认入库。';
    }
    if (ack.action === 'TG 档案' || ack.action === 'RE0') return '转存任务已提交。转存、整理和播放状态还要分别核对。';
    return '小映收到了回执，请到任务进度核对提交状态。';
  }
  return ack.message || taskLabels[ack.state] || '小映还没核实这次提交，请到任务进度看看。';
}

// Display context only; typed choices are still resolved by the search API.
const ordinalText = /^(?:选择\s*)?第?\s*([1-9]|1[0-9]|20|[一二两三四五六七八九十])\s*(?:个|部|项)?$/;

function versionWaiting(media?: Media) {
  const title = media?.title.trim();
  return title && [...title].length <= 18 && !/[\r\n《》]/.test(title) && media?.year && /^\d{4}$/.test(media.year)
    ? `小映去看看《${title}》（${media.year}）有哪些版本…`
    : '小映去看看这部有哪些版本…';
}

function Poster({media}: {media: Media}) {
  return (
    <span className="af-poster">
      {media.poster ? <img src={'https://image.tmdb.org/t/p/w185' + media.poster} alt="" loading="lazy" /> : <Compass aria-hidden="true" size={24} />}
    </span>
  );
}

function MediaName({media}: {media: ShareCandidate}) {
  return (
    <span className="af-candidate-name">
      <strong>{media.title}</strong>
      <small>
        {media.year || '年份未知'} · {media.media_type === 'movie' ? '电影' : '剧集'}
        {media.tmdb_id ? ` · TMDB #${media.tmdb_id}` : ''}
        {media.seasons?.length ? ` · 共 ${media.seasons.length} 季` : ''}
      </small>
    </span>
  );
}

function ComposerClapperIcon() {
  return (
    <svg
      className="af-composer-svg"
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="3" width="16" height="14" rx="2" />
      <path d="M2 9H18" />
      <path d="M6 3L8 9" />
      <path d="M12 3L14 9" />
    </svg>
  );
}

function ComposerSendIcon() {
  return (
    <svg
      className="af-composer-svg"
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10 15V5" />
      <path d="M5 10L10 5L15 10" />
    </svg>
  );
}

function PanelIcon({panel}: {panel: Panel}) {
  const color = panelMeta[panel].color;
  switch (panel) {
    case 'subscriptions':
      return <Bookmark size={16} style={{color}} aria-hidden="true" />;
    case 'latest':
      return <Inbox size={16} style={{color}} aria-hidden="true" />;
    case 'tasks':
      return <CheckCircle2 size={16} style={{color}} aria-hidden="true" />;
    case 'ranking':
      return <Flame size={16} style={{color}} aria-hidden="true" />;
    case 'reviews':
      return <ClipboardCheck size={16} style={{color}} aria-hidden="true" />;
  }
}

function Shortcuts({
  admin,
  panel,
  onChange,
}: {
  admin: boolean;
  panel?: Panel;
  onChange: (panel?: Panel) => void;
}) {
  const visiblePanels = (Object.keys(panelMeta) as Panel[]).filter(x => x !== 'reviews' || admin);
  return (
    <nav className="af-shortcuts" aria-label="快捷功能">
      {visiblePanels.map(x => (
        <button
          type="button"
          key={x}
          data-action={x}
          className="af-pill liquid-glass glass-interactive"
          aria-pressed={panel === x}
          onClick={() => onChange(panel === x ? undefined : x)}
        >
          <PanelIcon panel={x} />
          <span>{panelMeta[x].label}</span>
        </button>
      ))}
    </nav>
  );
}

function RecordCards({
  panel,
  items,
  historical = false,
  onClose,
}: {
  panel: RecordPanel;
  items: PosterRecord[];
  historical?: boolean;
  onClose?: () => void;
}) {
  const meta = panelMeta[panel];
  return (
    <section className="af-record-panel af-sheet liquid-glass-strong msg-enter">
      <div className="af-sheet-head">
        <div className="af-sheet-title">
          <span className="af-sheet-dot" style={{background: meta.color}} aria-hidden="true" />
          <h2>{meta.sheetTitle}</h2>
        </div>
        {onClose && (
          <button type="button" className="af-sheet-close" onClick={onClose} aria-label="关闭面板">
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {panel === 'latest' && items.length > 0 && (
        <p className="af-sheet-note">
          {historical ? '仅显示查询时可访问的 Emby 记录，未核实能否播放。' : '仅显示你可访问的 Emby 记录，未核实能否播放。'}
        </p>
      )}
      <XiaoyingPosterRecords items={items} />
    </section>
  );
}

function ReadPanel({
  panel,
  admin,
  account,
  record,
  onClose,
  onAskTitle,
}: {
  panel: Panel;
  admin: boolean;
  account: number;
  record: (panel: RecordPanel, items: PosterRecord[]) => void;
  onClose: () => void;
  onAskTitle: (title: string) => void;
}) {
  const cache = useQueryClient();
  const askConfirm = useConfirm();
  const showToast = useToast();
  const [reviewBusyId, setReviewBusyId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const subscriptions = useQuery({
    queryKey: ['subscriptions'],
    queryFn: () => api<Subscription[]>('/subscriptions'),
    enabled: panel === 'subscriptions',
  });
  const latest = useQuery({
    queryKey: ['library-latest-xiaoying', account],
    queryFn: () => api<{items: LatestMedia[]}>('/library/latest?view=xiaoying'),
    enabled: panel === 'latest',
  });
  const tasks = useQuery({
    queryKey: ['ai-find-tasks', account],
    queryFn: () => api<{items: Task[]}>('/ai-find/tasks'),
    enabled: panel === 'tasks',
    refetchInterval: panel === 'tasks' ? 5000 : false,
  });
  const ranking = useQuery({
    queryKey: ['catalog-feed', 'xiaoying-ranking'],
    queryFn: () => api<{items: RankingItem[]}>('/catalog/browse?source=tmdb&category=all&sort=popular&page=1'),
    enabled: panel === 'ranking',
    staleTime: 5 * 60 * 1000,
  });
  const reviews = useQuery({
    queryKey: ['requests'],
    queryFn: () => api<MediaRequest[]>('/requests'),
    enabled: panel === 'reviews' && admin,
  });

  async function handleApproveReview(req: MediaRequest) {
    const ok = await askConfirm({
      title: '通过订阅申请？',
      description: `确认批准 ${req.user} 对《${req.media.title}》的订阅申请？通过后将自动加入追踪队列。`,
      confirmLabel: '确认通过',
    });
    if (!ok) return;
    setReviewBusyId(req.id);
    try {
      await api('/requests/' + req.id + '/decision', 'POST', {action: 'approve'});
      showToast(`已批准《${req.media.title}》的订阅申请`, 'success');
      await Promise.all([
        cache.invalidateQueries({queryKey: ['requests']}),
        cache.invalidateQueries({queryKey: ['subscriptions']}),
        cache.invalidateQueries({queryKey: ['overview']}),
      ]);
    } catch (e) {
      showToast((e as Error).message || '审批失败，请稍后重试', 'error');
    } finally {
      setReviewBusyId(null);
    }
  }

  async function handleRejectReview(req: MediaRequest) {
    const reason = rejectReason.trim();
    if (!reason) {
      showToast('请填写拒绝原因', 'warning');
      return;
    }
    setReviewBusyId(req.id);
    try {
      await api('/requests/' + req.id + '/decision', 'POST', {action: 'reject', reason});
      setRejectingId(null);
      setRejectReason('');
      showToast(`已拒绝《${req.media.title}》的申请`, 'info');
      await Promise.all([
        cache.invalidateQueries({queryKey: ['requests']}),
        cache.invalidateQueries({queryKey: ['overview']}),
      ]);
    } catch (e) {
      showToast((e as Error).message || '拒绝申请失败，请稍后重试', 'error');
    } finally {
      setReviewBusyId(null);
    }
  }

  const query = {subscriptions, latest, tasks, ranking, reviews}[panel];
  const posterPanel = panel === 'subscriptions' || panel === 'latest';
  const subData = subscriptions.data;
  const latestData = latest.data;
  const meta = panelMeta[panel];

  useEffect(() => {
    if (query.error) return;
    if (panel === 'subscriptions' && subData) record(panel, subscriptionRecords(subData, admin));
    if (panel === 'latest' && latestData) record(panel, latestRecords(latestData.items));
  }, [panel, subData, latestData, admin, query.error, record]);

  if (!query.isPending && !query.error && posterPanel) {
    return (
      <RecordCards
        panel={panel}
        items={panel === 'subscriptions' ? subscriptionRecords(subData!, admin) : latestRecords(latestData!.items)}
        onClose={onClose}
      />
    );
  }

  const pendingReviews = panel === 'reviews' ? reviews.data?.filter(x => x.status === 'pending') || [] : [];
  const taskItems = panel === 'tasks' ? tasks.data?.items || [] : [];
  const rankingItems = panel === 'ranking' ? (ranking.data?.items || []).slice(0, 10) : [];

  return (
    <section className={(posterPanel ? 'af-record-panel' : 'af-result') + ' af-sheet liquid-glass-strong msg-enter'}>
      <div className="af-sheet-head">
        <div className="af-sheet-title">
          <span className="af-sheet-dot" style={{background: meta.color}} aria-hidden="true" />
          <h2>{meta.sheetTitle}</h2>
        </div>
        <button type="button" className="af-sheet-close" onClick={onClose} aria-label="关闭面板">
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {query.isPending ? (
        <p className="af-waiting" role="status">
          <LoaderCircle className="af-waiting-spinner" size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{meta.waiting}</span>
        </p>
      ) : query.error ? (
        <div className="af-sheet-error" role="alert">
          <p>
            {panel === 'ranking' && query.error instanceof Error && query.error.message
              ? query.error.message
              : '小映暂时读不到这项记录。请稍后重新打开；如果一直这样，请核对访问权限。'}
          </p>
          {panel === 'ranking' && admin && (
            <Link className="af-inline-link" to="/settings/tmdb">
              前往配置 TMDB →
            </Link>
          )}
        </div>
      ) : panel === 'tasks' ? (
        taskItems.length ? (
          <ul className="af-panel-list af-task-list">
            {taskItems.map((x, i) => {
              const progress = taskProgressMeta[x.state] || {pct: 50, color: '#007AFF', badge: '核对中'};
              return (
                <li key={x.at + '-' + i} className="af-task-item">
                  <div className="af-task-row">
                    <div className="af-task-copy">
                      <strong>{x.state === 'organized' ? `《${x.title}》已经入库啦` : x.title}</strong>
                      <small>
                        {x.state === 'organized'
                          ? '小映还没核实 Emby 能否播放。'
                          : taskLabels[x.state] || '状态待核对'}
                        {x.job_id && admin && (
                          <>
                            {' · '}
                            <Link to={`/jobs?job=${x.job_id}`}>
                              查看任务详情
                            </Link>
                            {x.state === 'organize_failed' && (
                              <>
                                {' · '}
                                <Link to="/jobs">查看任务中心</Link>
                              </>
                            )}
                          </>
                        )}
                      </small>
                    </div>
                    <span
                      className="af-stage-badge"
                      style={{background: progress.color + '1F', color: progress.color}}
                    >
                      {progress.badge}
                    </span>
                  </div>
                  <div className="af-progress-track" aria-hidden="true">
                    <div
                      className="af-progress-fill"
                      style={{width: progress.pct + '%', background: progress.color}}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="af-empty-copy">小映暂时没看到相关任务记录。</p>
        )
      ) : panel === 'ranking' ? (
        rankingItems.length ? (
          <ul className="af-panel-list af-ranking-list">
            {rankingItems.map((item, idx) => (
              <li key={item.media_type + ':' + item.tmdb_id} className="af-ranking-item">
                <span className={'af-rank-num' + (idx < 3 ? ' is-top' : '')}>{idx + 1}</span>
                <span className="af-ranking-poster">
                  {item.poster ? (
                    <img src={'https://image.tmdb.org/t/p/w185' + item.poster} alt="" loading="lazy" />
                  ) : (
                    <Compass size={18} aria-hidden="true" />
                  )}
                </span>
                <div className="af-ranking-info">
                  <Link className="af-ranking-title" to={`/media/${item.media_type}/${item.tmdb_id}`}>
                    {item.title}
                  </Link>
                  <small>
                    {item.year || '年份未知'} · {item.media_type === 'movie' ? '电影' : '剧集'}
                    {typeof item.score === 'number' && item.score > 0 && (
                      <span className="af-rank-score">
                        <Star size={11} aria-hidden="true" /> {item.score.toFixed(1)}
                      </span>
                    )}
                  </small>
                </div>
                <button
                  type="button"
                  className="af-rank-ask"
                  onClick={() => onAskTitle(item.title)}
                  title={`向小映找片：${item.title}`}
                >
                  <Search size={13} aria-hidden="true" />
                  <span>找片</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="af-empty-copy">暂时没有获取到本周热门榜单。</p>
        )
      ) : pendingReviews.length ? (
        <ul className="af-panel-list af-review-list">
          {pendingReviews.map(x => {
            const isBusy = reviewBusyId === x.id;
            const isRejecting = rejectingId === x.id;
            return (
              <li key={x.id} className="af-review-item">
                <div className="af-task-row">
                  <div className="af-task-copy">
                    <strong>{x.media.title}</strong>
                    <small>
                      申请人：{x.user}
                      {x.reason ? ` · ${x.reason}` : ''}
                      {' · '}
                      <Link to="/requests">审核页</Link>
                    </small>
                  </div>
                  <div className="af-review-actions">
                    <button
                      type="button"
                      className="af-review-approve"
                      disabled={isBusy}
                      onClick={() => void handleApproveReview(x)}
                    >
                      {isBusy ? '处理中…' : '通过'}
                    </button>
                    <button
                      type="button"
                      className="af-review-reject"
                      disabled={isBusy}
                      onClick={() => {
                        setRejectingId(isRejecting ? null : x.id);
                        setRejectReason('');
                      }}
                    >
                      {isRejecting ? '取消' : '拒绝'}
                    </button>
                  </div>
                </div>
                {isRejecting && (
                  <div className="af-review-reject-box">
                    <div className="af-review-presets">
                      {['暂不收录', '已有馆藏资源', '画质条件不符'].map(preset => (
                        <button
                          key={preset}
                          type="button"
                          className="af-review-preset-chip"
                          onClick={() => setRejectReason(preset)}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <div className="af-review-reject-row">
                      <input
                        type="text"
                        maxLength={200}
                        value={rejectReason}
                        onChange={e => setRejectReason(e.target.value)}
                        placeholder="请输入拒绝原因（必填）"
                        aria-label="拒绝原因"
                      />
                      <button
                        type="button"
                        className="af-review-reject-submit"
                        disabled={isBusy || !rejectReason.trim()}
                        onClick={() => void handleRejectReview(x)}
                      >
                        确认拒绝
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="af-empty-copy">小映暂时没看到相关记录。</p>
      )}
    </section>
  );
}

function SchedulePosterCard({
  card,
  admin,
  actionable,
  busy,
  onConfirm,
}: {
  card: ScheduleCard;
  admin: boolean;
  actionable: boolean;
  busy: boolean;
  onConfirm: (token: string, waitMsg: string) => void;
}) {
  const tone = scheduleTone(card.schedule_state);
  const epDisplay = card.episode_short || card.episode_code;
  const countdownHighlight = card.days_until === 0 || card.days_until === 1;
  return (
    <article className={'af-sched-card af-sched-card--' + tone}>
      <Link className="af-sched-poster" to={`/media/${card.media_type}/${card.tmdb_id}`} title={card.title}>
        {card.poster ? (
          <img src={'https://image.tmdb.org/t/p/w185' + card.poster} alt="" loading="lazy" />
        ) : (
          <Compass size={22} aria-hidden="true" />
        )}
      </Link>
      <div className="af-sched-body">
        <div className="af-sched-top">
          <Link className="af-sched-title" to={`/media/${card.media_type}/${card.tmdb_id}`}>
            {card.title}
          </Link>
          <span className={'af-sched-badge af-sched-badge--' + tone}>{card.schedule_label}</span>
        </div>

        <div className="af-sched-meta">
          {card.date_label && <span className="af-sched-chip">{card.date_label}</span>}
          {card.countdown_label && (
            <span className={'af-sched-chip' + (countdownHighlight ? ' af-sched-chip--accent' : '')}>
              {card.countdown_label}
            </span>
          )}
          {epDisplay && <span className="af-sched-chip af-sched-chip--ep">{epDisplay}</span>}
          {card.air_time && (
            <span className="af-sched-chip af-sched-chip--time">
              <Clock size={11} aria-hidden="true" />
              {card.air_time}
            </span>
          )}
        </div>

        <p className="af-sched-progress">
          {card.progress_label || card.reason || (card.media_type === 'movie' ? '电影' : '剧集')}
        </p>

        {!card.subscribed && actionable && (admin ? card.subscribe_action : card.request_action) && (
          <div className="af-sched-actions">
            {admin && card.subscribe_action ? (
              <button
                type="button"
                className="af-sched-sub-btn"
                disabled={busy}
                onClick={() => onConfirm(card.subscribe_action!, `小映正在为你订阅《${card.title}》…`)}
              >
                <Bookmark size={13} aria-hidden="true" />
                <span>一键订阅追踪</span>
              </button>
            ) : card.request_action ? (
              <button
                type="button"
                className="af-sched-sub-btn"
                disabled={busy}
                onClick={() => onConfirm(card.request_action!, `小映正在提交《${card.title}》的订阅申请…`)}
              >
                <Bookmark size={13} aria-hidden="true" />
                <span>一键申请订阅</span>
              </button>
            ) : null}
          </div>
        )}
      </div>
    </article>
  );
}

function BatchQueueSection({
  batch,
  done,
  actionable,
  busy,
  hasContext,
  admin,
  liveTaskByJobId,
  onSelectCandidate,
  onSubmitPassword,
  onSkipItem,
  onConfirmReady,
  onCancelBatch,
  onOpenTasks,
}: {
  batch: BatchSharePayload;
  done: boolean;
  actionable: boolean;
  busy: boolean;
  hasContext: boolean;
  admin: boolean;
  liveTaskByJobId: Map<number, Task>;
  onSelectCandidate: (itemIndex: number, position: number, season?: number) => void;
  onSubmitPassword: (itemIndex: number, password: string) => void;
  onSkipItem: (itemIndex: number) => void;
  onConfirmReady: () => void;
  onCancelBatch: () => void;
  onOpenTasks: () => void;
}) {
  const [pwdDrafts, setPwdDrafts] = useState<Record<number, string>>({});
  const interactive = !done && actionable && hasContext;
  const c = batch.counts;
  const unresolvedCount = c.needs_confirm + c.needs_password;

  return (
    <div className="af-batch-wrap">
      <div className="af-batch-summary">
        <span className="af-batch-pill">共 {batch.total} 条</span>
        {c.ready > 0 && <span className="af-batch-pill af-batch-pill--ready">就绪 {c.ready}</span>}
        {c.needs_confirm > 0 && <span className="af-batch-pill af-batch-pill--confirm">需确认 {c.needs_confirm}</span>}
        {c.needs_password > 0 && <span className="af-batch-pill af-batch-pill--password">缺提取码 {c.needs_password}</span>}
        {c.invalid > 0 && <span className="af-batch-pill af-batch-pill--invalid">失效 {c.invalid}</span>}
        {c.transferred > 0 && <span className="af-batch-pill af-batch-pill--transferred">已转存 {c.transferred}</span>}
        {c.failed > 0 && <span className="af-batch-pill af-batch-pill--failed">失败 {c.failed}</span>}
        {c.skipped > 0 && <span className="af-batch-pill af-batch-pill--skipped">已跳过 {c.skipped}</span>}
      </div>

      <ol className="af-batch-list">
        {batch.items.map((item: BatchShareItem) => {
          const tone = batchStatusTone(item.status);
          const liveTask = item.share?.job_id ? liveTaskByJobId.get(item.share.job_id) : undefined;
          const liveBadge = liveTask ? taskProgressMeta[liveTask.state] : undefined;
          const pwdVal = pwdDrafts[item.index] || '';
          const rootTitle = item.share?.root_name || item.hint || `分享码 ${item.code}`;
          return (
            <li key={item.index + '-' + item.code} className={'af-batch-item af-batch-item--' + tone}>
              <div className="af-batch-item-head">
                <div className="af-batch-item-id">
                  <span className="af-batch-idx">#{item.index}</span>
                  <span className="af-batch-source" title={rootTitle}>
                    {rootTitle}
                  </span>
                </div>
                <span className={'af-batch-status af-batch-status--' + tone}>{item.status_label}</span>
              </div>

              <div className="af-batch-item-body">
                {item.media ? (
                  <div className="af-batch-media">
                    <span className="af-batch-poster">
                      {item.media.poster ? (
                        <img src={'https://image.tmdb.org/t/p/w185' + item.media.poster} alt="" loading="lazy" />
                      ) : (
                        <Compass size={16} aria-hidden="true" />
                      )}
                    </span>
                    <div className="af-batch-media-copy">
                      <strong>
                        {item.media.title}
                        {item.season != null ? ` · 第 ${item.season} 季` : ''}
                      </strong>
                      <small>
                        {item.media.year || '年份未知'} · {item.media.media_type === 'movie' ? '电影' : '剧集'}
                        {typeof item.share?.video_count === 'number' && item.share.video_count > 0
                          ? ` · ${item.share.video_count} 个视频`
                          : ''}
                        {formatBytes(item.share?.total_size) ? ` · ${formatBytes(item.share?.total_size)}` : ''}
                      </small>
                      {item.message && <p className="af-batch-item-msg">{item.message}</p>}
                    </div>
                  </div>
                ) : (
                  <div className="af-batch-plain">
                    <small className="af-batch-code">
                      115 分享码：{item.code}
                      {typeof item.share?.video_count === 'number' && item.share.video_count > 0
                        ? ` · ${item.share.video_count} 个视频`
                        : ''}
                      {formatBytes(item.share?.total_size) ? ` · ${formatBytes(item.share?.total_size)}` : ''}
                    </small>
                    {item.message && <p className="af-batch-item-msg">{item.message}</p>}
                  </div>
                )}

                {item.status === 'transferred' && (liveBadge || item.share?.job_id) && (
                  <div className="af-batch-transfer-meta">
                    {liveBadge && (
                      <span
                        className="af-stage-badge"
                        style={{background: liveBadge.color + '1F', color: liveBadge.color}}
                      >
                        {liveBadge.badge}
                      </span>
                    )}
                    {item.share?.target_path && (
                      <span className="af-batch-target" title={item.share.target_path}>
                        {item.share.target_path}
                      </span>
                    )}
                    {admin && item.share?.job_id && (
                      <Link className="af-inline-link" to={`/jobs?job=${item.share.job_id}`}>
                        任务 #{item.share.job_id} →
                      </Link>
                    )}
                  </div>
                )}

                {interactive && item.status === 'needs_password' && (
                  <div className="af-batch-pwd-row">
                    <input
                      type="text"
                      maxLength={8}
                      value={pwdVal}
                      disabled={busy}
                      placeholder={item.password_invalid ? '提取码有误，请重新输入' : '输入 4 位提取码'}
                      aria-label={`第 ${item.index} 条提取码`}
                      onChange={e => setPwdDrafts(prev => ({...prev, [item.index]: e.target.value}))}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && pwdVal.trim() && !busy) {
                          e.preventDefault();
                          onSubmitPassword(item.index, pwdVal.trim());
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="af-batch-mini-primary"
                      disabled={busy || !pwdVal.trim()}
                      onClick={() => onSubmitPassword(item.index, pwdVal.trim())}
                    >
                      验证提取码
                    </button>
                    <button
                      type="button"
                      className="af-batch-mini-ghost"
                      disabled={busy}
                      onClick={() => onSkipItem(item.index)}
                    >
                      <SkipForward size={13} aria-hidden="true" /> 跳过
                    </button>
                  </div>
                )}

                {interactive && item.status === 'needs_confirm' && (
                  <div className="af-batch-confirm-box">
                    {!!item.season_options?.length ? (
                      <div className="af-season-pills">
                        {item.season_options.map(opt => (
                          <button
                            key={opt.season_number}
                            type="button"
                            className="af-season-pill"
                            disabled={busy}
                            onClick={() => onSelectCandidate(item.index, 1, opt.season_number)}
                          >
                            <strong>第 {opt.season_number} 季</strong>
                            {typeof opt.episode_count === 'number' && opt.episode_count > 0 && (
                              <span>{opt.episode_count} 集</span>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : !!item.candidates?.length ? (
                      <div className="af-batch-cand-list">
                        {item.candidates.slice(0, 6).map((cand, idx) => (
                          <button
                            key={cand.media_type + ':' + cand.tmdb_id}
                            type="button"
                            className="af-batch-cand-btn"
                            disabled={busy}
                            onClick={() => onSelectCandidate(item.index, idx + 1)}
                          >
                            <span className="af-batch-cand-num">{idx + 1}</span>
                            <span className="af-batch-cand-poster">
                              {cand.poster ? (
                                <img src={'https://image.tmdb.org/t/p/w185' + cand.poster} alt="" loading="lazy" />
                              ) : (
                                <Compass size={14} aria-hidden="true" />
                              )}
                            </span>
                            <span className="af-batch-cand-copy">
                              <strong>{cand.title}</strong>
                              <small>
                                {cand.year || '年份未知'} · {cand.media_type === 'movie' ? '电影' : '剧集'}
                              </small>
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                    <div className="af-batch-item-tools">
                      <button
                        type="button"
                        className="af-batch-mini-ghost"
                        disabled={busy}
                        onClick={() => onSkipItem(item.index)}
                      >
                        <SkipForward size={13} aria-hidden="true" /> 跳过第 {item.index} 条
                      </button>
                    </div>
                  </div>
                )}

                {interactive && item.status === 'ready' && (
                  <div className="af-batch-item-tools">
                    <button
                      type="button"
                      className="af-batch-mini-ghost"
                      disabled={busy}
                      onClick={() => onSkipItem(item.index)}
                    >
                      <SkipForward size={13} aria-hidden="true" /> 暂不转存（跳过）
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {interactive && (
        <div className="af-share-footer">
          <p className="af-share-hint">
            也可直接打字操作，如「第2条选第一个」「第3条提取码 abcd」「跳过第3条」「全部确认转存」。
          </p>
          <div className="af-result-actions">
            {c.ready > 0 && (
              <button
                type="button"
                className="af-primary"
                disabled={busy}
                onClick={onConfirmReady}
              >
                {unresolvedCount > 0
                  ? `确认全部已识别（${c.ready} 条先转存）`
                  : `全部确认转存并入库（${c.ready} 条）`}
              </button>
            )}
            <button type="button" className="af-secondary" disabled={busy} onClick={onCancelBatch}>
              取消队列
            </button>
          </div>
        </div>
      )}

      {done && c.transferred > 0 && (
        <div className="af-result-actions">
          <button type="button" className="af-inline af-secondary" onClick={onOpenTasks}>
            <ListChecks size={16} aria-hidden="true" /> 查看任务进度
          </button>
        </div>
      )}
    </div>
  );
}

export default function AiFindPage({
  admin,
  account,
  username,
  classic,
  keyboardOpen,
  logout,
  loggingOut,
  logoutFailed,
}: {
  admin: boolean;
  account: number;
  username?: string;
  classic: string;
  keyboardOpen: boolean;
  logout: () => void;
  loggingOut: boolean;
  logoutFailed: boolean;
}) {
  const {resolvedDark, setMode} = useColorMode();
  const showToast = useToast();
  const cache = useQueryClient();

  const [initial] = useState(() =>
    readXiaoyingPreferences(account).retention === 'off' ? undefined : readXiaoyingHistory(account, admin)
  );
  const [text, setText] = useState('');
  const [turns, setTurns] = useState<Turn[]>(initial?.turns || []);
  const [panel, setPanel] = useState<Panel>();
  const [atHome, setAtHome] = useState(false);

  const expiry = useRef(initial?.expires || 0);
  const [deadline, setDeadline] = useState(expiry.current);
  const [dismissed, setDismissed] = useState(false);
  const [slashForced, setSlashForced] = useState(false);
  const [composerFocused, setComposerFocused] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notifCloseSignal, setNotifCloseSignal] = useState(0);
  const [index, setIndex] = useState(0);
  const [commandError, setCommandError] = useState('');
  const [running, setRunning] = useState(false);

  const input = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const compositionEnded = useRef(-Infinity);
  const sequence = useRef(Math.max(0, ...(initial?.turns.map(x => x.id) || [])));
  const inFlight = useRef(false);
  const following = useRef(true);
  const scrollPosition = useRef(0);
  const returnScroll = useRef<number | null>(null);
  const recordTurn = useRef<Pick<Turn, 'id' | 'user'> | undefined>(undefined);
  const header = useRef<HTMLElement>(null);
  const tail = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLDivElement>(null);
  const settingsWrap = useRef<HTMLDivElement>(null);

  const latest = turns.at(-1);
  const latestConversation = turns.filter(turn => turn.reply.kind !== 'records').at(-1);
  const busy = running;
  const current =
    !latestConversation?.restored && latestConversation?.reply.kind === 'result'
      ? latestConversation.reply.result
      : undefined;

  const trackedShareJobIds = admin
    ? turns.flatMap(t => {
        if (t.reply.kind !== 'result') return [];
        const r = t.reply.result;
        const ids: number[] = [];
        if (r.state === 'share_transferred' && typeof r.share?.job_id === 'number' && r.share.job_id > 0) {
          ids.push(r.share.job_id);
        }
        if ((r.state === 'share_batch' || r.state === 'share_batch_done') && r.batch?.items?.length) {
          for (const it of r.batch.items) {
            if (it.status === 'transferred' && typeof it.share?.job_id === 'number' && it.share.job_id > 0) {
              ids.push(it.share.job_id);
            }
          }
        }
        return ids;
      })
    : [];
  const shareTasksQuery = useQuery({
    queryKey: ['ai-find-tasks', account],
    queryFn: () => api<{items: Task[]}>('/ai-find/tasks'),
    enabled: admin && trackedShareJobIds.length > 0 && !panel && !atHome,
    refetchInterval: query => {
      const items = query.state.data?.items || [];
      const hasLive = trackedShareJobIds.some(jid => {
        const match = items.find(item => item.job_id === jid);
        return !match || ['queued', 'accepted', 'transferring', 'transferred', 'organizing'].includes(match.state);
      });
      return hasLive ? 4000 : false;
    },
  });
  const liveTaskByJobId = new Map<number, Task>();
  for (const item of shareTasksQuery.data?.items || []) {
    if (typeof item.job_id === 'number') liveTaskByJobId.set(item.job_id, item);
  }

  const commandText = text.trimStart();
  const commands = shortcuts.filter(item => admin || item.action !== 'reviews');
  const querySlice = commandText.startsWith('/') ? commandText.slice(1) : '';
  const matching = commands.filter(
    item =>
      item.name.includes(querySlice) ||
      item.alias.includes(querySlice.toLowerCase()) ||
      item.title.includes(querySlice)
  );
  const slashTypedOpen = !dismissed && /^\/\S*$/.test(commandText);
  const menuOpen = slashTypedOpen || slashForced;
  const highlight = Math.min(index, Math.max(0, matching.length - 1));

  function touch() {
    expiry.current = readXiaoyingPreferences(account).retention === 'off' ? 0 : xiaoyingExpiry(account);
    setDeadline(expiry.current);
  }

  function clear(announce = false) {
    clearXiaoyingHistory(account);
    recordTurn.current = undefined;
    expiry.current = 0;
    setDeadline(0);
    setTurns([]);
    setPanel(undefined);
    setAtHome(false);
    setText('');
    setCommandError('');
    setSlashForced(false);
    returnScroll.current = null;
    if (announce) showToast('已清空本地对话记录', 'info');
  }

  useEffect(() => {
    if (!deadline) return;
    const check = () => {
      if (expiry.current === deadline && Date.now() >= deadline) clear();
    };
    const timer = window.setTimeout(check, Math.max(0, deadline - Date.now()));
    window.addEventListener('focus', check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', check);
    };
  }, [account, deadline]);

  useEffect(() => {
    if (!deadline || deadline <= Date.now()) return;
    writeXiaoyingHistory(
      account,
      admin,
      turns.map(turn =>
        turn.reply.kind === 'receipt'
          ? {...turn, reply: {...turn.reply, display: turn.reply.display ?? receiptMessage(turn.reply.ack)}}
          : turn
      ),
      deadline
    );
  }, [account, admin, deadline, turns]);

  // Close settings popover or slash menu on outside click / Escape
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (settingsOpen && settingsWrap.current && !settingsWrap.current.contains(target)) {
        setSettingsOpen(false);
      }
      if (menuOpen && composer.current && !composer.current.contains(target)) {
        setSlashForced(false);
        setDismissed(true);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        if (slashForced) setSlashForced(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen, menuOpen, slashForced]);

  function followReply() {
    if (!following.current || !tail.current || !composer.current) return;
    const rect = tail.current.getBoundingClientRect();
    const limit = composer.current.getBoundingClientRect().top - 14;
    const top = Math.max(window.visualViewport?.offsetTop ?? 0, header.current?.getBoundingClientRect().bottom ?? 0) + 12;
    if (rect.bottom > limit) {
      const delta = rect.height > limit - top ? rect.top - top : rect.bottom - limit;
      if (delta > 1) window.scrollBy({top: delta, behavior: 'instant'});
    }
    scrollPosition.current = window.scrollY;
  }

  useLayoutEffect(() => {
    if (panel || atHome) return;
    if (returnScroll.current !== null) {
      window.scrollTo({top: returnScroll.current, behavior: 'instant'});
      returnScroll.current = null;
      scrollPosition.current = window.scrollY;
    }
    followReply();
  }, [turns, panel, atHome, keyboardOpen]);

  useEffect(() => {
    if (panel || atHome || !latest) return;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < scrollPosition.current - 1) following.current = false;
      else if (
        tail.current &&
        composer.current &&
        tail.current.getBoundingClientRect().bottom <= composer.current.getBoundingClientRect().top + 20
      ) {
        following.current = true;
      }
      scrollPosition.current = y;
    };
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(followReply);
    };
    window.addEventListener('scroll', onScroll, {passive: true});
    window.visualViewport?.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.visualViewport?.removeEventListener('resize', onResize);
      cancelAnimationFrame(frame);
    };
  }, [!!latest, panel, atHome]);

  const record = useCallback((recordPanel: RecordPanel, items: PosterRecord[]) => {
    const entry = recordTurn.current;
    if (!entry) return;
    const turn: Turn = {...entry, reply: {kind: 'records', panel: recordPanel, items}};
    setTurns(previous => [...previous.filter(x => x.id !== entry.id), turn].sort((a, b) => a.id - b.id));
  }, []);

  function changePanel(next?: Panel, user?: string) {
    if (!panel && next && latest && !atHome) returnScroll.current = window.scrollY;
    recordTurn.current = next === 'subscriptions' || next === 'latest' ? {id: ++sequence.current, user} : undefined;
    if (next) setAtHome(false);
    touch();
    setPanel(next);
  }

  function append(message: string, user?: string, selected?: number) {
    inFlight.current = true;
    setRunning(true);
    touch();
    following.current = true;
    returnScroll.current = null;
    recordTurn.current = undefined;
    setPanel(undefined);
    setAtHome(false);
    const id = ++sequence.current;
    setTurns(previous => [
      ...previous.map(turn => (turn.id === latestConversation?.id && selected !== undefined ? {...turn, selected} : turn)),
      {id, user, reply: {kind: 'waiting', message}},
    ]);
    return id;
  }

  function replace(id: number, reply: Reply, selection?: {id: number; index: number}) {
    setTurns(previous =>
      previous.map(turn =>
        turn.id === id ? {...turn, reply} : turn.id === selection?.id ? {...turn, selected: selection.index} : turn
      )
    );
  }

  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  }, [text]);

  function notifyShareOutcome(found: Result) {
    if (found.state === 'share_batch_done' && found.batch) {
      const ok = found.batch.counts.transferred;
      const fail = found.batch.counts.failed;
      if (ok > 0 && fail === 0) {
        showToast(`批量 115 转存完成：成功 ${ok} 条，已触发整理入库`, 'success');
      } else if (ok > 0 && fail > 0) {
        showToast(`批量 115 转存完成：成功 ${ok} 条，失败 ${fail} 条`, 'warning');
      } else if (fail > 0) {
        showToast(`批量转存未能完成（失败 ${fail} 条）`, 'error');
      }
      if (ok > 0) {
        void Promise.all([
          cache.invalidateQueries({queryKey: ['jobs']}),
          cache.invalidateQueries({queryKey: ['overview']}),
          cache.invalidateQueries({queryKey: ['ai-find-tasks']}),
          cache.invalidateQueries({queryKey: ['processing-status']}),
        ]);
      }
      return;
    }
    if (found.state === 'share_batch' && found.batch && found.batch.counts.transferred > 0) {
      void Promise.all([
        cache.invalidateQueries({queryKey: ['jobs']}),
        cache.invalidateQueries({queryKey: ['overview']}),
        cache.invalidateQueries({queryKey: ['ai-find-tasks']}),
        cache.invalidateQueries({queryKey: ['processing-status']}),
      ]);
      return;
    }
    if (found.state !== 'share_transferred') return;
    if (found.share?.skipped_existing) {
      showToast('媒体库已有相同内容，已跳过重复转存', 'info');
    } else if (found.share?.already_transferred) {
      showToast('该分享此前已转存，未重复操作', 'info');
    } else if (found.share?.transfer_status === 'queued') {
      showToast('已加入 115 转存队列', 'success');
    } else {
      showToast('115 转存成功，已触发自动整理入库', 'success');
    }
    void Promise.all([
      cache.invalidateQueries({queryKey: ['jobs']}),
      cache.invalidateQueries({queryKey: ['overview']}),
      cache.invalidateQueries({queryKey: ['ai-find-tasks']}),
      cache.invalidateQueries({queryKey: ['processing-status']}),
    ]);
  }

  async function runBatchSelect(
    payload: {
      item_index?: number;
      position?: number;
      season?: number;
      batch_action: 'select' | 'confirm_ready' | 'skip' | 'password';
      password?: string;
    },
    userLabel: string,
    waitMsg: string
  ) {
    if (inFlight.current || !current?.context) return;
    const id = append(waitMsg, userLabel);
    try {
      const found = await api<Result>('/ai-find/select', 'POST', {
        token: current.context,
        position: payload.position ?? 1,
        ...(payload.item_index !== undefined ? {item_index: payload.item_index} : {}),
        ...(payload.season !== undefined ? {season: payload.season} : {}),
        ...(payload.password !== undefined ? {password: payload.password} : {}),
        batch_action: payload.batch_action,
      });
      replace(id, {kind: 'result', result: found});
      notifyShareOutcome(found);
    } catch (e) {
      replace(id, {kind: 'error', message: searchError(e)});
    } finally {
      inFlight.current = false;
      setRunning(false);
    }
  }

  async function selectShareChoice(position: number, season?: number, cancel?: boolean) {
    if (inFlight.current || !current?.context) return;
    const picked = current.items?.[position - 1];
    const userLabel = cancel
      ? '取消转存'
      : season !== undefined
        ? picked
          ? `确认《${picked.title}》第 ${season} 季`
          : `第 ${season} 季`
        : picked
          ? `确认《${picked.title}》${picked.year ? `（${picked.year}）` : ''}`
          : `第 ${position} 个`;
    const waitMsg = cancel ? '好的，正在取消本次 115 分享处理…' : '小映正在按你的确认执行 115 转存与入库…';
    const id = append(waitMsg, userLabel, cancel ? undefined : position);
    try {
      const found = await api<Result>('/ai-find/select', 'POST', {
        token: current.context,
        position,
        ...(season !== undefined ? {season} : {}),
        ...(cancel ? {cancel: true} : {}),
      });
      replace(id, {kind: 'result', result: found});
      notifyShareOutcome(found);
    } catch (e) {
      replace(id, {kind: 'error', message: searchError(e)});
    } finally {
      inFlight.current = false;
      setRunning(false);
    }
  }

  async function fetchSearch(value: string, position?: number) {
    if (inFlight.current) return;
    if (position !== undefined && current?.state === 'share_confirm') {
      await selectShareChoice(position);
      return;
    }
    const picked = position === undefined ? undefined : current?.items?.[position - 1];
    if (position !== undefined && (!picked || !current?.context)) return;
    const sharePending =
      current?.state === 'share_need_password' ||
      current?.state === 'share_confirm' ||
      current?.state === 'share_batch';
    const ordinal = position === undefined && current?.context ? ordinalText.exec(value)?.[1] : undefined;
    const typedPick = ordinal
      ? current?.items?.[
          (/^\d+$/.test(ordinal) ? Number(ordinal) : '一二三四五六七八九十'.indexOf(ordinal === '两' ? '二' : ordinal) + 1) - 1
        ]
      : undefined;
    const shareLinkCount = position === undefined ? countShareLinks(value) : 0;
    const isScheduleAsk = position === undefined && shareLinkCount === 0 && scheduleHintPattern.test(value);
    const waitingText =
      shareLinkCount >= 2
        ? `小映正在批量只读识别 ${shareLinkCount} 条 115 分享链接…`
        : shareLinkCount === 1
          ? '小映正在只读解析 115 分享并识别影视信息…'
          : current?.state === 'share_need_password'
            ? '小映正在使用提取码读取 115 分享内容…'
            : current?.state === 'share_confirm' || current?.state === 'share_batch'
              ? '小映正在处理你的 115 分享队列指令…'
              : isScheduleAsk
                ? '小映正在核对你的追剧日历与排期…'
                : picked || ordinal
                  ? versionWaiting(picked ?? typedPick)
                  : '小映正在看你的消息…';
    const id = append(
      waitingText,
      picked ? `《${picked.title}》${picked.year ? `（${picked.year}）` : ''}` : value,
      position
    );
    if (!picked) setText('');
    try {
      const forwardContext = sharePending || Boolean(ordinal) ? current?.context : undefined;
      const found = picked
        ? await api<Result>('/ai-find/select', 'POST', {token: current?.context, position})
        : await api<Result>('/ai-find/search', 'POST', {text: value, context: forwardContext});
      const matchedIdx =
        ordinal && found.media
          ? current?.items?.findIndex(
              item => item.tmdb_id === found.media?.tmdb_id && item.media_type === found.media?.media_type
            )
          : -1;
      replace(
        id,
        {kind: 'result', result: found},
        latestConversation && matchedIdx !== undefined && matchedIdx >= 0
          ? {id: latestConversation.id, index: matchedIdx + 1}
          : undefined
      );
      notifyShareOutcome(found);
    } catch (e) {
      replace(id, {kind: 'error', message: searchError(e)});
    } finally {
      inFlight.current = false;
      setRunning(false);
    }
  }

  async function confirmAction(turnId: number, token: string, message: string) {
    if (
      inFlight.current ||
      turnId !== latestConversation?.id ||
      latestConversation.restored ||
      latestConversation.reply.kind !== 'result'
    ) {
      return;
    }
    const id = append(message);
    try {
      const ack = await api<Ack>('/ai-find/confirm', 'POST', {token, confirmed: true});
      replace(id, {kind: 'receipt', ack});
      if (ack.state === 'accepted') {
        showToast(
          ack.action === 'subscribe'
            ? ack.quality
              ? `已按 ${ack.quality} 提交订阅`
              : '已提交订阅'
            : ack.action === 'request'
              ? '申请已送审'
              : '转存任务已提交',
          'success'
        );
        void Promise.all([
          cache.invalidateQueries({queryKey: ['subscriptions']}),
          cache.invalidateQueries({queryKey: ['requests']}),
          cache.invalidateQueries({queryKey: ['jobs']}),
          cache.invalidateQueries({queryKey: ['overview']}),
          cache.invalidateQueries({queryKey: ['ai-find-tasks']}),
        ]);
      }
    } catch {
      replace(id, {kind: 'receipt', ack: {state: 'needs_check', message: '小映还没收到回执。请先看任务进度，避免重复提交。'}});
    } finally {
      inFlight.current = false;
      setRunning(false);
    }
  }

  function showHelpTurn(userLabel = '/帮助') {
    touch();
    following.current = true;
    returnScroll.current = null;
    recordTurn.current = undefined;
    setPanel(undefined);
    setAtHome(false);
    const id = ++sequence.current;
    setTurns(previous => [
      ...previous,
      {
        id,
        user: userLabel,
        reply: {
          kind: 'result',
          result: {
            state: 'help',
            message: admin
              ? '我是小映，你可以直接问我追剧排期、找片补集，或者一次粘贴单条 / 多条 115 分享链接交给我批量识别与转存入库：'
              : '我是小映，你可以直接用自然语言查追剧日历、找片查馆藏，或提交订阅申请：',
          },
        },
      },
    ]);
  }

  function command(item: (typeof shortcuts)[number]) {
    setDismissed(true);
    setSlashForced(false);
    setCommandError('');
    if (item.action === 'find') {
      setText('/找片 ');
      input.current?.focus();
      return;
    }
    if (item.action === 'help') {
      setText('');
      showHelpTurn('/' + item.name);
      input.current?.focus();
      return;
    }
    if (item.action === 'clear') {
      clear(true);
    } else {
      setText('');
      changePanel(item.action, text.trim());
    }
    input.current?.focus();
  }

  function triggerSubmit() {
    if (composing.current || performance.now() - compositionEnded.current < 50) return;
    if (menuOpen) {
      if (matching[highlight]) command(matching[highlight]);
      return;
    }
    const value = text.trim();
    if (!value || busy) return;
    if (value.startsWith('/')) {
      const find = /^\/找片\s+(.+)$/u.exec(value);
      if (find) {
        void fetchSearch('找片：' + find[1].trim());
        return;
      }
      const lower = value.toLowerCase();
      const exact = commands.find(item => '/' + item.name === value || '/' + item.alias === lower);
      if (exact) {
        command(exact);
        return;
      }
      setCommandError('小映不认识这条指令。输入 / 可以查看可用指令。');
      return;
    }
    void fetchSearch(value);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    triggerSubmit();
  }

  function navigateCommands(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing || e.keyCode === 229 || composing.current) return;
    if (e.key === 'Escape' && menuOpen) {
      e.preventDefault();
      setDismissed(true);
      setSlashForced(false);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      triggerSubmit();
      return;
    }
    if (!menuOpen || !matching.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = (highlight + (e.key === 'ArrowDown' ? 1 : -1) + matching.length) % matching.length;
      setIndex(next);
      document.getElementById('af-command-' + next)?.scrollIntoView({block: 'nearest'});
    }
  }

  function handleToggleDark(nextDark: boolean) {
    setMode(nextDark ? 'dark' : 'light');
    showToast(nextDark ? '已切换至深色液态玻璃外观' : '已切换至浅色液态玻璃外观', 'success');
  }

  function handleBrandReset() {
    setSettingsOpen(false);
    setSlashForced(false);
    setPanel(undefined);
    if (turns.length > 0) setAtHome(true);
    window.scrollTo({top: 0, behavior: 'smooth'});
    showToast('已回到小映首页', 'info');
  }

  function handleToggleSlashMenu() {
    if (menuOpen) {
      setSlashForced(false);
      setDismissed(true);
    } else {
      setDismissed(false);
      setSlashForced(true);
      setIndex(0);
      input.current?.focus();
    }
  }

  const submitted = Boolean(panel || (latest && !atHome));
  const canSend = text.trim().length > 0 && !busy;

  return (
    <main
      className={
        'af-shell af-shell--ios26' +
        (submitted ? ' af-active' : '') +
        (keyboardOpen ? ' af-keyboard' : '')
      }
    >
      <AmbientStage />

      <header className="af-header" ref={header}>
        <Link
          className="af-back liquid-glass glass-interactive"
          to={classic}
          title="返回经典模式"
        >
          <ChevronLeft size={16} strokeWidth={2.2} aria-hidden="true" />
          <span>经典</span>
        </Link>

        <button
          type="button"
          className="af-brand-pill liquid-glass glass-interactive"
          onClick={handleBrandReset}
          title="回到小映首页"
        >
          <BrandLensMark size="sm" />
          <span className="af-brand-name">映序</span>
          <span className="af-brand-sep" aria-hidden="true" />
          <span className="af-brand-sub">小映管家</span>
        </button>

        <div className="af-header-actions" ref={settingsWrap}>
          <button
            type="button"
            className="af-icon-pill liquid-glass glass-interactive"
            onClick={() => handleToggleDark(!resolvedDark)}
            title={resolvedDark ? '切换浅色外观' : '切换深色外观'}
            aria-label="切换浅色或深色外观"
          >
            {resolvedDark ? <Sun size={18} strokeWidth={1.9} aria-hidden="true" /> : <Moon size={17} strokeWidth={1.9} aria-hidden="true" />}
          </button>

          <NotificationCenter
            admin={admin}
            variant="xiaoying"
            onBeforeOpen={() => setSettingsOpen(false)}
            closeSignal={notifCloseSignal}
          />

          <button
            type="button"
            className="af-settings-trigger af-icon-pill liquid-glass glass-interactive"
            aria-label="小映设置"
            title="偏好设置"
            aria-expanded={settingsOpen}
            aria-controls="af-settings-popover"
            onClick={() => {
              setSettingsOpen(v => {
                if (!v) setNotifCloseSignal(s => s + 1);
                return !v;
              });
            }}
          >
            <Settings size={18} strokeWidth={1.85} aria-hidden="true" />
          </button>

          <div
            id="af-settings-popover"
            role="dialog"
            aria-label="小映偏好设置"
            className={'af-settings-popover glass-pop liquid-glass-strong' + (settingsOpen ? ' is-open' : '')}
          >
            <AccountPreferencesPanel
              account={account}
              username={username}
              admin={admin}
              title="小映偏好设置"
              idPrefix="af"
              loggingOut={loggingOut}
              logoutFailed={logoutFailed}
              onLogout={logout}
              onPreferencesChange={touch}
              onToggleDark={handleToggleDark}
            />
          </div>
        </div>
      </header>

      <div className="af-main">
        {!submitted && (
          <section className="af-intro">
            <div className="af-hero-emblem-wrap">
              <div className="af-hero-emblem liquid-glass">
                <BrandLensMark size="lg" />
              </div>
            </div>
            <h1 className="hero-title">你好，我是小映</h1>
            <p>
              {admin
                ? '今天想看什么？问我追剧排期、片名找片，或一次粘贴多条 115 分享链接批量转存入库。输入'
                : '今天想看什么？问我今天更什么剧、片名找片，或想补的季集。输入'}
              <kbd className="af-kbd">/</kbd>
              可以打开快捷指令。
            </p>
          </section>
        )}

        {submitted && <Shortcuts admin={admin} panel={panel} onChange={changePanel} />}

        {panel ? (
          <ReadPanel
            panel={panel}
            admin={admin}
            account={account}
            record={record}
            onClose={() => changePanel(undefined)}
            onAskTitle={title => void fetchSearch(title)}
          />
        ) : (
          !atHome &&
          turns.length > 0 && (
            <div className="af-thread" aria-label="小映对话">
              {turns.map(turn => {
                const {reply} = turn;
                const active = turn.id === latest?.id;
                const actionable = turn.id === latestConversation?.id && !turn.restored;
                const result = reply.kind === 'result' ? reply.result : undefined;
                return (
                  <div className="af-turn msg-enter" key={turn.id}>
                    {turn.user && <p className="af-query">{turn.user}</p>}
                    <div className="af-reply" ref={active ? tail : undefined}>
                      {reply.kind === 'waiting' && (
                        <div className="af-bubble liquid-glass-strong">
                          <div className="af-bubble-sender">小映管家</div>
                          <p className="af-waiting" role="status">
                            <LoaderCircle className="af-waiting-spinner" size={16} strokeWidth={1.75} aria-hidden="true" />
                            <span>{reply.message}</span>
                          </p>
                        </div>
                      )}

                      {reply.kind === 'error' && (
                        <div className="af-error" role={active ? 'alert' : undefined}>
                          <p>{reply.message}</p>
                          {admin && /AI\s*(?:模型|识别)|检查模型/.test(reply.message) && (
                            <Link className="af-inline-link" to="/plugins/ai-recognition">
                              前往 AI 插件配置 →
                            </Link>
                          )}
                        </div>
                      )}

                      {reply.kind === 'records' && (
                        <RecordCards panel={reply.panel} items={reply.items} historical />
                      )}

                      {reply.kind === 'receipt' && (
                        <div className="af-result af-receipt liquid-glass-strong">
                          <div className="af-bubble-sender">小映管家</div>
                          <p role={active ? 'status' : undefined}>{reply.display ?? receiptMessage(reply.ack)}</p>
                          <button type="button" className="af-inline af-secondary" onClick={() => changePanel('tasks')}>
                            <ListChecks size={16} aria-hidden="true" /> 查看任务进度
                          </button>
                        </div>
                      )}

                      {result && (
                        <section
                          className={'af-result liquid-glass-strong' + (result.state.startsWith('share_') ? ' af-share-card' : '')}
                          aria-live={active ? 'polite' : undefined}
                        >
                          {!result.media && (
                            <div className="af-bubble-sender">
                              {result.state === 'schedule' && result.schedule ? (
                                <div className="af-sender-row">
                                  <span className="af-share-sender">
                                    <CalendarDays size={13} aria-hidden="true" /> {result.schedule.heading}
                                  </span>
                                  <Link className="af-sender-link" to="/subscriptions?view=calendar">
                                    完整日历 →
                                  </Link>
                                </div>
                              ) : result.state === 'share_batch' ? (
                                <span className="af-share-sender">
                                  <Layers size={13} aria-hidden="true" /> 批量 115 分享队列 · 待确认
                                </span>
                              ) : result.state === 'share_batch_done' ? (
                                <span className="af-share-sender">
                                  <Layers size={13} aria-hidden="true" /> 批量 115 分享队列 · 处理完成
                                </span>
                              ) : result.state === 'share_need_password' ? (
                                <span className="af-share-sender">
                                  <KeyRound size={13} aria-hidden="true" /> 115 分享 · 需要提取码
                                </span>
                              ) : result.state === 'share_confirm' ? (
                                <span className="af-share-sender">
                                  <Sparkles size={13} aria-hidden="true" /> 115 分享识别 · 待确认
                                </span>
                              ) : result.state === 'share_error' || result.state === 'share_needs_config' ? (
                                <span className="af-share-sender">
                                  <Link2 size={13} aria-hidden="true" /> 115 分享处理
                                </span>
                              ) : result.state === 'share_cancelled' ? (
                                <span className="af-share-sender">
                                  <Link2 size={13} aria-hidden="true" /> 115 分享 · 已取消
                                </span>
                              ) : result.state === 'help' ? (
                                <span className="af-share-sender">
                                  <HelpCircle size={13} aria-hidden="true" /> 小映使用帮助
                                </span>
                              ) : (
                                '小映管家'
                              )}
                            </div>
                          )}
                          {result.media ? (
                            <div className="af-identity">
                              <Poster media={result.media} />
                              <div>
                                <p className="af-kicker">
                                  {result.state === 'share_transferred'
                                    ? result.share?.skipped_existing
                                      ? '115 分享 · 馆藏已存在'
                                      : result.share?.auto_confirmed
                                        ? '115 分享 · 智能转存入库'
                                        : '115 分享 · 已确认转存入库'
                                    : result.state === 'share_confirm'
                                      ? '115 分享识别 · 请确认'
                                      : result.state === 'share_needs_config'
                                        ? '115 分享 · 待配置目录'
                                        : result.state === 'share_error'
                                          ? '115 分享 · 转存受阻'
                                          : '影视详情'}
                                </p>
                                <h1>{result.media.title}</h1>
                                <small>
                                  {result.media.year || '年份未知'} · {result.media.media_type === 'movie' ? '电影' : '剧集'}
                                  {result.media.tmdb_id ? ` · TMDB #${result.media.tmdb_id}` : ''}
                                  {result.share?.season != null ? ` · 第 ${result.share.season} 季` : ''}
                                </small>
                                <p className="af-note">{result.message}</p>
                              </div>
                            </div>
                          ) : (
                            <p className="af-message">{result.message}</p>
                          )}

                          {result.state === 'help' && (
                            <ul className="af-help-list">
                              <li>
                                <strong>追剧日历与上映排期</strong>
                                <span>随时问我「今天有什么更新」「今晚看啥」「这周追什么剧」「有哪些待上映电影」或「《复仇者联盟5》什么时候上映」，直接联动订阅日历与 TMDB 返回带海报排期卡片。</span>
                              </li>
                              <li>
                                <strong>精准找片与补集</strong>
                                <span>例如「帮我订阅庆余年第二季，要4K的」或「帮我补齐庆余年第二季缺少的集数」。</span>
                              </li>
                              {admin && (
                                <li>
                                  <strong>115 分享链接单条 / 批量队列转存入库</strong>
                                  <span>支持一次粘贴单条或多条 115 分享链接（兼容换行、空格及各自或统一提取码）。小映先去重并逐条只读识别，全部高置信度直接按队列顺序转存入库；遇到缺提取码或不确定条目可点选海报候选、回复「第2条选第一个」「第3条提取码 abcd」「跳过第3条」或一键「确认全部已识别」。</span>
                                </li>
                              )}
                              <li>
                                <strong>快捷指令</strong>
                                <span>输入 <kbd className="af-kbd">/</kbd> 可快速查看订阅、最近入库、任务进度、本周热门榜或清空本地对话。</span>
                              </li>
                            </ul>
                          )}

                          {result.state === 'schedule' && result.schedule && (
                            <div className="af-sched-wrap">
                              {result.schedule.cards.length > 0 && (
                                <div
                                  className="af-sched-grid"
                                  data-single={result.schedule.cards.length === 1 ? 'true' : undefined}
                                >
                                  {result.schedule.cards.map((card, idx) => (
                                    <SchedulePosterCard
                                      key={card.media_type + ':' + card.tmdb_id + ':' + (card.date || idx)}
                                      card={card}
                                      admin={admin}
                                      actionable={actionable}
                                      busy={busy}
                                      onConfirm={(tok, waitMsg) => void confirmAction(turn.id, tok, waitMsg)}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {(result.state === 'share_batch' || result.state === 'share_batch_done') && result.batch && (
                            <BatchQueueSection
                              batch={result.batch}
                              done={result.state === 'share_batch_done'}
                              actionable={actionable}
                              busy={busy}
                              hasContext={Boolean(result.context)}
                              admin={admin}
                              liveTaskByJobId={liveTaskByJobId}
                              onSelectCandidate={(itemIndex, pos, season) => {
                                const it = result.batch?.items.find(x => x.index === itemIndex);
                                const cand = it?.candidates?.[pos - 1];
                                const label =
                                  season !== undefined
                                    ? `第 ${itemIndex} 条选第 ${season} 季`
                                    : cand
                                      ? `第 ${itemIndex} 条选《${cand.title}》`
                                      : `第 ${itemIndex} 条选第 ${pos} 个`;
                                void runBatchSelect(
                                  {item_index: itemIndex, position: pos, season, batch_action: 'select'},
                                  label,
                                  `小映正在更新第 ${itemIndex} 条识别结果…`
                                );
                              }}
                              onSubmitPassword={(itemIndex, pwd) =>
                                void runBatchSelect(
                                  {item_index: itemIndex, password: pwd, batch_action: 'password'},
                                  `为第 ${itemIndex} 条补充提取码`,
                                  `小映正在验证第 ${itemIndex} 条提取码并识别内容…`
                                )
                              }
                              onSkipItem={itemIndex =>
                                void runBatchSelect(
                                  {item_index: itemIndex, batch_action: 'skip'},
                                  `跳过第 ${itemIndex} 条`,
                                  `正在跳过第 ${itemIndex} 条分享链接…`
                                )
                              }
                              onConfirmReady={() =>
                                void runBatchSelect(
                                  {batch_action: 'confirm_ready'},
                                  '全部确认转存',
                                  '小映正在按队列顺序执行 115 转存并触发整理入库…'
                                )
                              }
                              onCancelBatch={() => void selectShareChoice(1, undefined, true)}
                              onOpenTasks={() => changePanel('tasks')}
                            />
                          )}

                          {result.share && (result.share.root_name || result.share.video_count) && (
                            <div className="af-share-overview">
                              <div className="af-share-meta">
                                {result.share.root_name && (
                                  <span className="af-share-chip af-share-chip--root" title={result.share.root_name}>
                                    <FolderInput size={13} aria-hidden="true" />
                                    <span>{result.share.root_name}</span>
                                  </span>
                                )}
                                {typeof result.share.video_count === 'number' && result.share.video_count > 0 && (
                                  <span className="af-share-chip">共 {result.share.video_count} 个视频</span>
                                )}
                                {formatBytes(result.share.total_size) && (
                                  <span className="af-share-chip">{formatBytes(result.share.total_size)}</span>
                                )}
                                {result.share.specs?.map(spec => (
                                  <span key={spec} className="af-share-chip af-share-chip--spec">
                                    {spec}
                                  </span>
                                ))}
                              </div>
                              {result.state === 'share_confirm' && !!result.share.sample_files?.length && (
                                <ul className="af-share-files" aria-label="分享内的示例视频文件">
                                  {result.share.sample_files.slice(0, 3).map((fname, idx) => (
                                    <li key={idx} title={fname}>
                                      {fname}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}

                          {result.state === 'share_transferred' && result.share && (() => {
                            const liveTask = result.share.job_id ? liveTaskByJobId.get(result.share.job_id) : undefined;
                            const liveState = liveTask?.state;
                            const transferBadge =
                              liveState === 'failed'
                                ? {text: '转存失败', color: '#FF3B30'}
                                : liveState === 'needs_check'
                                  ? {text: '待核对', color: '#FF9500'}
                                  : liveState === 'transferring'
                                    ? {text: '转存中', color: '#007AFF'}
                                    : result.share.skipped_existing
                                      ? {text: '已跳过重复', color: '#5856D6'}
                                      : result.share.transfer_status === 'queued' && !liveState
                                        ? {text: '排队中', color: '#007AFF'}
                                        : {text: '已转存', color: '#34C759'};
                            const organizeBadge =
                              liveState === 'organized' || result.share.organize_status === 'succeeded'
                                ? {text: '已整理入库', color: '#34C759'}
                                : liveState === 'organizing'
                                  ? {text: '正在整理入库', color: '#5856D6'}
                                  : liveState === 'organize_failed'
                                    ? {text: '整理异常', color: '#FF3B30'}
                                    : liveState === 'needs_check'
                                      ? {text: '结果待核对', color: '#FF9500'}
                                      : liveState === 'failed'
                                        ? {text: '未开始', color: '#8E8E93'}
                                        : result.share.transfer_status === 'queued'
                                          ? {text: '转存后自动整理', color: '#007AFF'}
                                          : {text: '已触发自动整理', color: '#5856D6'};
                            return (
                              <>
                                <div className="af-share-status-grid">
                                  <div className="af-share-stat">
                                    <span className="af-share-stat-label">转存目录</span>
                                    <strong className="af-share-stat-val" title={result.share.target_path || ''}>
                                      {result.share.target_path || '默认待整理目录'}
                                    </strong>
                                  </div>
                                  <div className="af-share-stat">
                                    <span className="af-share-stat-label">115 转存</span>
                                    <span
                                      className="af-stage-badge"
                                      style={{background: transferBadge.color + '1F', color: transferBadge.color}}
                                    >
                                      {transferBadge.text}
                                    </span>
                                  </div>
                                  <div className="af-share-stat">
                                    <span className="af-share-stat-label">整理入库</span>
                                    <span
                                      className="af-stage-badge"
                                      style={{background: organizeBadge.color + '1F', color: organizeBadge.color}}
                                    >
                                      {organizeBadge.text}
                                    </span>
                                  </div>
                                </div>
                                <div className="af-result-actions">
                                  <button
                                    type="button"
                                    className="af-inline af-secondary"
                                    onClick={() => changePanel('tasks')}
                                  >
                                    <ListChecks size={16} aria-hidden="true" /> 查看任务进度
                                  </button>
                                  {admin && result.share.job_id && (
                                    <Link className="af-inline-link af-share-action-link" to={`/jobs?job=${result.share.job_id}`}>
                                      查看任务 #{result.share.job_id} →
                                    </Link>
                                  )}
                                  {admin && liveState === 'organize_failed' && (
                                    <Link className="af-inline-link af-share-action-link" to="/jobs">
                                      查看任务中心 →
                                    </Link>
                                  )}
                                </div>
                              </>
                            );
                          })()}

                          {result.state === 'share_confirm' && !!result.season_options?.length && (
                            <div className="af-season-section">
                              <p className="af-season-label">请选择对应季号：</p>
                              <div className="af-season-pills">
                                {result.season_options.map(opt => (
                                  <button
                                    key={opt.season_number}
                                    type="button"
                                    className="af-season-pill"
                                    disabled={!actionable || busy || !result.context}
                                    onClick={() => void selectShareChoice(1, opt.season_number)}
                                  >
                                    <strong>第 {opt.season_number} 季</strong>
                                    {typeof opt.episode_count === 'number' && opt.episode_count > 0 && (
                                      <span>{opt.episode_count} 集</span>
                                    )}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {result.playback && (
                            <p className="af-playback-links">
                              <Link to={result.playback.path}>查看可见的媒体详情</Link>
                              {result.playback.url && (
                                <>
                                  {' · '}
                                  <a href={result.playback.url} rel="noreferrer" target="_blank">
                                    打开 Emby
                                  </a>
                                </>
                              )}
                            </p>
                          )}

                          {!!result.missing?.length && <p className="af-missing">待补集数：{result.missing.join('、')}</p>}

                          {!!result.items?.length && !(result.state === 'share_confirm' && result.items.length === 1 && result.media) && (
                            <ol className="af-candidates">
                              {result.items.map((media, i) => (
                                <li key={i}>
                                  <button
                                    type="button"
                                    onClick={() => void fetchSearch('', i + 1)}
                                    disabled={!actionable || !result.context}
                                    data-selected={turn.selected === i + 1 || undefined}
                                  >
                                    <span className="af-candidate-index">{i + 1}</span>
                                    <Poster media={media} />
                                    <MediaName media={media} />
                                    {turn.selected === i + 1 ? (
                                      <span className="af-candidate-selected">
                                        <Check size={15} aria-hidden="true" />
                                        已选
                                      </span>
                                    ) : actionable ? (
                                      <ChevronRight className="af-candidate-arrow" size={17} aria-hidden="true" />
                                    ) : null}
                                  </button>
                                </li>
                              ))}
                            </ol>
                          )}

                          {!turn.restored && result.state === 'share_confirm' && result.context && (
                            <div className="af-share-footer">
                              <p className="af-share-hint">也可以直接打字回复，如「第1个」「确认是片名第2季」或「取消」。</p>
                              <div className="af-result-actions">
                                {result.items?.length === 1 && !result.season_options?.length && (
                                  <button
                                    type="button"
                                    className="af-primary"
                                    disabled={!actionable || busy}
                                    onClick={() => void selectShareChoice(1)}
                                  >
                                    确认是这部，立即转存并入库
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="af-secondary"
                                  disabled={!actionable || busy}
                                  onClick={() => void selectShareChoice(1, undefined, true)}
                                >
                                  取消转存
                                </button>
                              </div>
                            </div>
                          )}

                          {!turn.restored && result.state === 'share_need_password' && result.context && (
                            <div className="af-result-actions">
                              <button
                                type="button"
                                className="af-secondary"
                                disabled={!actionable || busy}
                                onClick={() => void selectShareChoice(1, undefined, true)}
                              >
                                取消本次处理
                              </button>
                            </div>
                          )}

                          {admin && (result.state === 'share_error' || result.state === 'share_needs_config') && (
                            <div className="af-result-actions">
                              {(result.error_code === 'drive115_not_connected' || result.error_code === 'drive115_auth_expired') && (
                                <Link className="af-inline-link af-share-action-link" to="/settings/drive115">
                                  前往 115 网盘设置 →
                                </Link>
                              )}
                              {(result.error_code === 'tmdb_not_configured' || result.error_code === 'tmdb_auth_failed') && (
                                <Link className="af-inline-link af-share-action-link" to="/settings/tmdb">
                                  前往 TMDB 设置 →
                                </Link>
                              )}
                              {(result.state === 'share_needs_config' || result.error_code === 'target_not_configured' || result.error_code === 'overlapping_directory_tree') && (
                                <Link className="af-inline-link af-share-action-link" to="/processing">
                                  前往整理目录设置 →
                                </Link>
                              )}
                              {result.share?.job_id && (
                                <Link className="af-inline-link af-share-action-link" to={`/jobs?job=${result.share.job_id}`}>
                                  查看任务 #{result.share.job_id} →
                                </Link>
                              )}
                            </div>
                          )}

                          {admin && result.sources && (
                            <ul className="af-sources" aria-label="来源核对状态">
                              {Object.entries(result.sources).map(([name, state]) => (
                                <li key={name}>
                                  <span>{name}</span> · {sourceLabels[state] || '还没核实'}
                                </li>
                              ))}
                            </ul>
                          )}

                          {admin && !!result.resources?.length && (
                            <section className="af-available">
                              <h2>
                                资源清单 <span>{result.resources.length} 项</span>
                              </h2>
                              <ul className="af-resources">
                                {result.resources.map((r, i) => (
                                  <li key={i}>
                                    <div className="af-resource-info">
                                      <h3>{r.title}</h3>
                                      <ul className="af-specs" aria-label="资源规格">
                                        <li>{r.source}</li>
                                        <li>{r.specs.join(' / ') || '规格未标注'}</li>
                                        <li>
                                          {typeof r.size === 'number'
                                            ? (r.size / 1024 ** 3).toFixed(2) + ' GiB'
                                            : r.size || '大小未知'}
                                        </li>
                                      </ul>
                                      {r.target && <small>待整理目录：{r.target}</small>}
                                    </div>
                                    <div className="af-purchase">
                                      {r.action && !turn.restored ? (
                                        <button
                                          className="af-primary"
                                          type="button"
                                          disabled={!actionable || busy}
                                          onClick={() => void confirmAction(turn.id, r.action!, '小映正在提交转存任务…')}
                                        >
                                          {r.source === 'RE0' ? `确认转存（${r.points} 积分）` : '确认转存（本地档案）'}
                                        </button>
                                      ) : (
                                        <>
                                          <strong>{r.source === 'RE0' ? `${r.points} 积分` : '本地档案'}</strong>
                                          {!turn.restored && <small>请先在经典设置中检查整理目录和转存授权。</small>}
                                        </>
                                      )}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            </section>
                          )}

                          {turn.restored && result.needsRecheck && (
                            <p className="af-note">
                              {result.state.startsWith('share_')
                                ? '这是历史记录。如需继续操作，请重新发送 115 分享链接。'
                                : '这是历史记录。如需继续选择或提交，请重新找片并核对后再确认。'}
                            </p>
                          )}

                          {!turn.restored &&
                            ((admin && result.subscribe) || (result.state === 'request' && result.action)) && (
                              <div className="af-result-actions">
                                {admin && result.subscribe && (
                                  <button
                                    className="af-secondary"
                                    type="button"
                                    disabled={!actionable || busy}
                                    onClick={() =>
                                      void confirmAction(
                                        turn.id,
                                        result.subscribe!,
                                        result.subscribe_quality
                                          ? `小映正在按 ${result.subscribe_quality} 提交订阅…`
                                          : '小映正在提交订阅…'
                                      )
                                    }
                                  >
                                    {result.subscribe_scope ? '确认订阅 · '+result.subscribe_scope : result.subscribe_quality
                                      ? `确认按 ${result.subscribe_quality} 订阅整部`
                                      : '确认按经典策略订阅整部'}
                                  </button>
                                )}
                                {result.state === 'request' && result.action && (
                                  <button
                                    className="af-primary"
                                    type="button"
                                    disabled={!actionable || busy}
                                    onClick={() => void confirmAction(turn.id, result.action!, '小映正在把申请送审…')}
                                  >
                                    {result.subscribe_scope?'确认申请 · '+result.subscribe_scope:'确认提交审核申请'}
                                  </button>
                                )}
                              </div>
                            )}
                        </section>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>

      <div className="af-compose" ref={composer}>
        {commandError && (
          <p className="af-error af-command-error" role="alert">
            {commandError}
          </p>
        )}

        <div className="af-compose-inner">
          {menuOpen && (
            <div
              className="af-command-menu liquid-glass-strong msg-enter"
              id="af-commands"
              role="listbox"
              aria-label="快捷指令"
            >
              <div className="af-command-header">
                <span>快捷指令</span>
                <span>点击或回车选择</span>
              </div>
              {matching.length ? (
                <div className="af-command-grid">
                  {matching.map((item, i) => (
                    <button
                      type="button"
                      role="option"
                      id={'af-command-' + i}
                      aria-selected={i === highlight}
                      key={item.name}
                      tabIndex={-1}
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => command(item)}
                    >
                      <span className="af-cmd-dot" style={{background: item.color}} aria-hidden="true" />
                      <span className="af-cmd-copy">
                        <strong>
                          {item.title} <span className="af-cmd-slash">/{item.name}</span>
                        </strong>
                        <small>{item.hint}</small>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="af-command-empty" role="status">
                  小映没找到这条指令。
                </div>
              )}
            </div>
          )}

          <div className={'composer-shell' + (composerFocused ? ' is-focused' : '')}>
            <form
              className="af-composer-form liquid-glass-strong"
              onSubmit={submit}
              onFocus={() => setComposerFocused(true)}
              onBlur={e => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setComposerFocused(false);
              }}
            >
              <label className="af-visually-hidden" htmlFor="af-text">
                给小映发消息
              </label>

              <button
                type="button"
                className="af-slash-trigger"
                title="打开快捷指令 (/)"
                aria-label="打开快捷指令"
                aria-expanded={menuOpen}
                aria-controls="af-commands"
                onMouseDown={e => e.preventDefault()}
                onClick={handleToggleSlashMenu}
              >
                <ComposerClapperIcon />
              </button>

              <textarea
                ref={input}
                id="af-text"
                rows={1}
                role="combobox"
                aria-haspopup="listbox"
                aria-autocomplete="list"
                aria-expanded={menuOpen}
                aria-controls={menuOpen ? 'af-commands' : undefined}
                aria-activedescendant={menuOpen && matching.length ? 'af-command-' + highlight : undefined}
                autoComplete="off"
                enterKeyHint="send"
                maxLength={4000}
                value={text}
                onKeyDown={navigateCommands}
                onCompositionStart={() => {
                  composing.current = true;
                }}
                onCompositionEnd={() => {
                  composing.current = false;
                  compositionEnded.current = performance.now();
                }}
                onChange={e => {
                  const val = e.target.value;
                  setText(val);
                  setDismissed(false);
                  if (!val.startsWith('/')) setSlashForced(false);
                  setIndex(0);
                  setCommandError('');
                }}
                placeholder={admin ? '问追剧排期、找片，或粘贴多条 115 链接，输入 / 打开指令' : '问追剧排期、找片，或输入 / 打开指令'}
              />

              <button
                className={'af-send-btn send-btn' + (canSend ? ' is-ready' : '')}
                type="submit"
                aria-label="发送"
                aria-busy={busy}
                disabled={(!menuOpen && busy) || !text.trim()}
              >
                {busy ? (
                  <LoaderCircle className="af-waiting-spinner" size={18} aria-hidden="true" />
                ) : (
                  <ComposerSendIcon />
                )}
              </button>
            </form>
          </div>
        </div>

        {!submitted && (
          <>
            <Shortcuts admin={admin} onChange={changePanel} />
            {atHome && turns.length > 0 && (
              <div className="af-resume-wrap">
                <button
                  type="button"
                  className="af-resume-pill liquid-glass glass-interactive"
                  onClick={() => setAtHome(false)}
                >
                  <MessageSquare size={14} aria-hidden="true" />
                  <span>继续刚才的对话（{turns.length} 条）</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
