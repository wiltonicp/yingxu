import {useCallback, useEffect, useId, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {useNavigate} from 'react-router-dom';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Bookmark,
  CheckCheck,
  ClipboardCheck,
  Film,
  Trash2,
  X,
} from 'lucide-react';
import {api} from './api';
import {useConfirm, useToast} from './themes/LiquidGlassPrimitives';

export type NotificationCategory = 'all' | 'ingest' | 'subscription' | 'request' | 'system';

export type NotificationItem = {
  id: number;
  category: 'ingest' | 'subscription' | 'request' | 'system';
  level: 'info' | 'success' | 'warning' | 'error';
  title: string;
  body: string;
  target_path: string;
  is_read: boolean;
  created_at: number;
};

export type NotificationListResponse = {
  items: NotificationItem[];
  total: number;
  unread_count: number;
  category_counts: Record<string, number>;
};

const CATEGORIES: {key: NotificationCategory; label: string; adminOnly?: boolean}[] = [
  {key: 'all', label: '全部'},
  {key: 'ingest', label: '入库'},
  {key: 'subscription', label: '订阅'},
  {key: 'request', label: '审核'},
  {key: 'system', label: '系统', adminOnly: true},
];

function formatRelativeTime(ts: number): string {
  if (!ts) return '';
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - ts);
  if (diff < 60) return '刚刚';
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} 天前`;
  return new Date(ts * 1000).toLocaleDateString('zh-CN', {month: '2-digit', day: '2-digit'});
}

function formatFullTime(ts: number): string {
  if (!ts) return '';
  return new Date(ts * 1000).toLocaleString('zh-CN', {hour12: false});
}

function CategoryIcon({category}: {category: NotificationItem['category']}) {
  if (category === 'ingest') return <Film size={15} aria-hidden="true" />;
  if (category === 'subscription') return <Bookmark size={15} aria-hidden="true" />;
  if (category === 'request') return <ClipboardCheck size={15} aria-hidden="true" />;
  return <AlertTriangle size={15} aria-hidden="true" />;
}

function hideNativeHeaderPopovers() {
  for (const id of ['header-theme-menu', 'header-account-menu']) {
    const el = document.getElementById(id) as (HTMLElement & {hidePopover?: () => void}) | null;
    try {
      el?.hidePopover?.();
    } catch {
      /* popover already closed */
    }
  }
}

export function useUnreadNotificationCount(enabled = true): number {
  const query = useQuery({
    queryKey: ['notifications', 'all'] as const,
    queryFn: ({signal}) =>
      api<NotificationListResponse>('/notifications?category=&limit=50', {signal}),
    enabled,
    refetchInterval: enabled ? 30000 : false,
    refetchIntervalInBackground: false,
    staleTime: 10000,
  });
  return query.data?.unread_count ?? 0;
}

export function NotificationCenter({
  admin,
  variant = 'classic',
  onBeforeOpen,
  onNavigate,
  closeSignal = 0,
  renderTrigger,
}: {
  admin: boolean;
  variant?: 'classic' | 'xiaoying' | 'mobile' | 'tile';
  onBeforeOpen?: () => void;
  onNavigate?: () => void;
  closeSignal?: number;
  renderTrigger?: (props: {
    open: boolean;
    unreadCount: number;
    toggle: () => void;
    popoverId: string;
  }) => ReactNode;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const askConfirm = useConfirm();
  const showToast = useToast();
  const popoverId = useId();

  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<NotificationCategory>('all');
  const [busyAction, setBusyAction] = useState(false);
  const [deletingIds, setDeletingIds] = useState<number[]>([]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const confirmActiveRef = useRef(false);
  const usePortal = variant === 'mobile' || variant === 'tile';

  const visibleCategories = CATEGORIES.filter(c => !c.adminOnly || admin);

  useEffect(() => {
    if (!admin && category === 'system') {
      setCategory('all');
    }
  }, [admin, category]);

  useEffect(() => {
    if (closeSignal > 0) setOpen(false);
  }, [closeSignal]);

  const queryKey = ['notifications', category] as const;
  const query = useQuery({
    queryKey,
    queryFn: ({signal}) =>
      api<NotificationListResponse>(
        `/notifications?category=${encodeURIComponent(category === 'all' ? '' : category)}&limit=50`,
        {signal}
      ),
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
    staleTime: 10000,
  });

  const data = query.data;
  const unreadCount = data?.unread_count ?? 0;
  const items = data?.items ?? [];
  const categoryCounts = data?.category_counts ?? {};

  const closePanel = useCallback(() => setOpen(false), []);

  // Mutual exclusion with native header popovers (Appearance & Account menus)
  useEffect(() => {
    const onNativeToggle = (event: Event) => {
      const toggle = event as Event & {newState?: string};
      if (toggle.newState === 'open') {
        setOpen(false);
      }
    };
    const ids = ['header-theme-menu', 'header-account-menu'];
    const els = ids.map(id => document.getElementById(id)).filter((el): el is HTMLElement => Boolean(el));
    els.forEach(el => el.addEventListener('toggle', onNativeToggle));
    return () => {
      els.forEach(el => el.removeEventListener('toggle', onNativeToggle));
    };
  }, [open]);

  // Outside click & Escape dismissal
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (confirmActiveRef.current) return;
      const target = e.target as Node | null;
      if (!target) return;
      if (wrapRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('dialog')) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmActiveRef.current) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function handleToggle() {
    if (open) {
      setOpen(false);
      return;
    }
    hideNativeHeaderPopovers();
    onBeforeOpen?.();
    setOpen(true);
    void query.refetch();
  }

  async function handleItemClick(item: NotificationItem) {
    if (!item.is_read) {
      queryClient.setQueryData<NotificationListResponse | undefined>(queryKey, prev => {
        if (!prev) return prev;
        const nextUnread = Math.max(0, prev.unread_count - 1);
        const catPrev = prev.category_counts[item.category] ?? 0;
        return {
          ...prev,
          unread_count: nextUnread,
          category_counts: {
            ...prev.category_counts,
            all: nextUnread,
            [item.category]: Math.max(0, catPrev - 1),
          },
          items: prev.items.map(n => (n.id === item.id ? {...n, is_read: true} : n)),
        };
      });
      try {
        await api(`/notifications/${item.id}/read`, 'POST');
        void queryClient.invalidateQueries({queryKey: ['notifications']});
      } catch {
        void queryClient.invalidateQueries({queryKey: ['notifications']});
      }
    }
    closePanel();
    if (item.target_path && item.target_path.startsWith('/')) {
      onNavigate?.();
      navigate(item.target_path);
    }
  }

  async function handleDeleteOne(e: React.MouseEvent, item: NotificationItem) {
    e.stopPropagation();
    if (deletingIds.includes(item.id)) return;
    setDeletingIds(prev => [...prev, item.id]);
    queryClient.setQueryData<NotificationListResponse | undefined>(queryKey, prev => {
      if (!prev) return prev;
      const wasUnread = !item.is_read;
      const nextUnread = wasUnread ? Math.max(0, prev.unread_count - 1) : prev.unread_count;
      const catPrev = prev.category_counts[item.category] ?? 0;
      return {
        ...prev,
        total: Math.max(0, prev.total - 1),
        unread_count: nextUnread,
        category_counts: {
          ...prev.category_counts,
          all: nextUnread,
          [item.category]: wasUnread ? Math.max(0, catPrev - 1) : catPrev,
        },
        items: prev.items.filter(n => n.id !== item.id),
      };
    });
    try {
      await api(`/notifications/${item.id}`, 'DELETE');
      showToast('已删除通知', 'info');
      void queryClient.invalidateQueries({queryKey: ['notifications']});
    } catch (err) {
      showToast((err as Error).message || '删除通知失败', 'error');
      void queryClient.invalidateQueries({queryKey: ['notifications']});
    } finally {
      setDeletingIds(prev => prev.filter(id => id !== item.id));
    }
  }

  async function handleMarkAllRead() {
    if (busyAction || unreadCount === 0) return;
    setBusyAction(true);
    try {
      const catParam = category === 'all' ? '' : category;
      await api('/notifications/read-all' + (catParam ? `?category=${encodeURIComponent(catParam)}` : ''), 'POST');
      showToast(catParam ? '当前分类已全部标为已读' : '全部通知已标为已读', 'success');
      await queryClient.invalidateQueries({queryKey: ['notifications']});
    } catch (err) {
      showToast((err as Error).message || '操作失败', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleClearAll() {
    if (busyAction || items.length === 0) return;
    const activeCatLabel = visibleCategories.find(c => c.key === category)?.label || '全部';
    const isAll = category === 'all';
    confirmActiveRef.current = true;
    const confirmed = await askConfirm({
      title: isAll ? '清空全部通知？' : `清空「${activeCatLabel}」通知？`,
      description: isAll
        ? '将永久删除你账号下的全部站内通知记录，不影响其他用户，也不会影响媒体库或订阅数据。'
        : `将永久删除「${activeCatLabel}」分类下的全部站内通知记录。`,
      confirmLabel: '确认清空',
      tone: 'danger',
    });
    confirmActiveRef.current = false;
    if (!confirmed) return;
    setBusyAction(true);
    try {
      const qs = isAll ? '' : `?category=${encodeURIComponent(category)}`;
      const res = await api<{deleted: number}>('/notifications' + qs, 'DELETE');
      showToast(res.deleted > 0 ? `已清空 ${res.deleted} 条通知` : '暂无可清空的通知', 'info');
      await queryClient.invalidateQueries({queryKey: ['notifications']});
    } catch (err) {
      showToast((err as Error).message || '清空失败', 'error');
    } finally {
      setBusyAction(false);
    }
  }

  const badgeText = unreadCount > 99 ? '99+' : String(unreadCount);
  const triggerClass =
    variant === 'xiaoying'
      ? 'notif-trigger af-icon-pill liquid-glass glass-interactive'
      : 'notif-trigger header-theme-icon';

  const popoverPanel = open ? (
    <div
      ref={popoverRef}
      id={popoverId}
      role="dialog"
      aria-label="通知中心"
      className={
        'notif-center-popover glass-pop liquid-glass-strong is-open' +
        (usePortal ? ' notif-center-popover--sheet' : '')
      }
    >
      <div className="notif-popover-head">
        <div className="notif-popover-title-wrap">
          <h3>通知中心</h3>
          {unreadCount > 0 && (
            <span className="notif-head-unread">{unreadCount > 99 ? '99+' : unreadCount} 条未读</span>
          )}
        </div>
        <div className="notif-popover-tools">
          <button
            type="button"
            className="notif-tool-btn"
            disabled={busyAction || unreadCount === 0}
            title="全部标为已读"
            onClick={() => void handleMarkAllRead()}
          >
            <CheckCheck size={14} aria-hidden="true" />
            <span>全部已读</span>
          </button>
          <button
            type="button"
            className="notif-tool-btn is-danger"
            disabled={busyAction || items.length === 0}
            title="清空通知"
            onClick={() => void handleClearAll()}
          >
            <Trash2 size={13} aria-hidden="true" />
            <span>清空</span>
          </button>
          {usePortal && (
            <button
              type="button"
              className="notif-tool-btn notif-tool-close"
              aria-label="关闭通知中心"
              title="关闭"
              onClick={closePanel}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="notif-cat-tabs" role="tablist" aria-label="通知分类">
        {visibleCategories.map(cat => {
          const count = cat.key === 'all' ? unreadCount : categoryCounts[cat.key] ?? 0;
          const selected = category === cat.key;
          return (
            <button
              key={cat.key}
              type="button"
              role="tab"
              aria-selected={selected}
              className={'notif-cat-pill' + (selected ? ' is-active' : '')}
              onClick={() => setCategory(cat.key)}
            >
              <span>{cat.label}</span>
              {count > 0 && <em className="notif-cat-count">{count > 99 ? '99+' : count}</em>}
            </button>
          );
        })}
      </div>

      <div className="notif-list-scroll">
        {query.isPending && !data ? (
          <div className="notif-empty-state">
            <p className="muted">正在读取通知…</p>
          </div>
        ) : query.error && !data ? (
          <div className="notif-empty-state">
            <p className="error">{query.error.message}</p>
            <button type="button" className="button-soft" onClick={() => void query.refetch()}>
              重试
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="notif-empty-state">
            <span className="notif-empty-icon" aria-hidden="true">
              <BellOff size={22} />
            </span>
            <b>{category === 'all' ? '暂无站内通知' : '该分类暂无通知'}</b>
            <small>影片入库、订阅追更、申请审核与系统告警会实时汇总在这里。</small>
          </div>
        ) : (
          <ul className="notif-list" role="list">
            {items.map(item => (
              <li
                key={item.id}
                className={`notif-item is-cat-${item.category} is-lvl-${item.level}${item.is_read ? ' is-read' : ' is-unread'}`}
              >
                <button
                  type="button"
                  className="notif-item-body-btn"
                  onClick={() => void handleItemClick(item)}
                >
                  <span className={`notif-item-icon is-cat-${item.category} is-lvl-${item.level}`}>
                    <CategoryIcon category={item.category} />
                  </span>
                  <div className="notif-item-copy">
                    <div className="notif-item-top">
                      {!item.is_read && <i className="notif-unread-dot" aria-label="未读" />}
                      <strong title={item.title}>{item.title}</strong>
                      <time dateTime={new Date(item.created_at * 1000).toISOString()} title={formatFullTime(item.created_at)}>
                        {formatRelativeTime(item.created_at)}
                      </time>
                    </div>
                    {item.body && <p className="notif-item-desc">{item.body}</p>}
                  </div>
                </button>
                <button
                  type="button"
                  className="notif-item-delete"
                  aria-label={`删除通知：${item.title}`}
                  title="删除此条通知"
                  disabled={deletingIds.includes(item.id)}
                  onClick={e => void handleDeleteOne(e, item)}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className={`notif-center-wrap notif-center-wrap--${variant}`} ref={wrapRef}>
      {renderTrigger ? (
        renderTrigger({open, unreadCount, toggle: handleToggle, popoverId})
      ) : (
        <button
          type="button"
          className={triggerClass + (open ? ' is-open' : '')}
          aria-label={unreadCount > 0 ? `通知中心（${unreadCount} 条未读）` : '通知中心'}
          title="通知中心"
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={popoverId}
          onClick={handleToggle}
        >
          <Bell size={variant === 'xiaoying' ? 18 : 19} strokeWidth={1.9} aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="notif-unread-badge" aria-hidden="true">
              {badgeText}
            </span>
          )}
        </button>
      )}

      {open &&
        (usePortal
          ? createPortal(
              <div className="notif-portal-root">
                <div className="notif-portal-backdrop" onClick={closePanel} aria-hidden="true" />
                {popoverPanel}
              </div>,
              document.body
            )
          : popoverPanel)}
    </div>
  );
}
