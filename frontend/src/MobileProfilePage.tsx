import {Link} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {
  Bell,
  ChevronRight,
  LibraryBig,
  LogOut,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import metadata from '../package.json';
import {api, type User} from './api';
import {type ReadinessMenuBadge} from './AccountPreferencesPanel';
import {NotificationCenter} from './NotificationCenter';
import {profileNavGroups} from './Sidebar';
import {useColorMode, type ColorMode} from './Theme';
import {useConfirm} from './themes/LiquidGlassPrimitives';
import {MobileInstallProfileEntry} from './MobileInstallBanner';
import {XiaoyingPreferences} from './XiaoyingPreferences';

export interface MobileProfilePageProps {
  user: User;
  admin: boolean;
  pendingReviews: number;
  readinessBadge?: ReadinessMenuBadge;
  onOpenReadiness?: () => void;
  onLogout: () => Promise<void> | void;
  loggingOut: boolean;
}

const COLOR_OPTIONS: readonly (readonly [ColorMode, string, typeof Sun])[] = [
  ['light', '浅色', Sun],
  ['dark', '深色', Moon],
  ['system', '跟随系统', Monitor],
];

export function MobileProfilePage({
  user,
  admin,
  pendingReviews,
  readinessBadge,
  onOpenReadiness,
  onLogout,
  loggingOut,
}: MobileProfilePageProps) {
  const {mode, setMode} = useColorMode();
  const askConfirm = useConfirm();

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: ({signal}) => api<{version?: string}>('/health', {signal}),
    staleTime: 5 * 60 * 1000,
  });

  const versionText = healthQuery.data?.version || metadata.version;
  const groups = profileNavGroups(admin);
  const initial = (user.username.trim().slice(0, 1) || 'U').toUpperCase();

  async function handleLogoutClick() {
    if (loggingOut) return;
    const confirmed = await askConfirm({
      title: '退出当前账号？',
      description: `确定要退出「${user.username}」的登录会话吗？退出后需重新输入密码登录。`,
      confirmLabel: '退出登录',
      cancelLabel: '取消',
      tone: 'danger',
    });
    if (confirmed) {
      await onLogout();
    }
  }

  return (
    <div className="me-page">
      <section className="me-hero-card" aria-label="个人资料">
        <div className="me-identity-row">
          <span className={'me-avatar' + (admin ? ' is-admin' : '')} aria-hidden="true">
            {initial}
          </span>
          <div className="me-identity-copy">
            <h1 className="me-username" title={user.username}>
              {user.username}
            </h1>
            <span className={'me-role-pill' + (admin ? ' is-admin' : '')}>
              {admin ? '超级管理员' : '普通用户'}
            </span>
          </div>
          <span
            className="me-version-pill"
            aria-label={`当前版本 v${versionText}`}
            title={`映序 v${versionText}`}
          >
            v{versionText}
          </span>
        </div>

        <div className="me-quick-grid">
          <NotificationCenter
            admin={admin}
            variant="tile"
            renderTrigger={({open, unreadCount, toggle, popoverId}) => (
              <button
                type="button"
                className={'me-quick-tile' + (open ? ' is-open' : '')}
                aria-expanded={open}
                aria-haspopup="dialog"
                aria-controls={popoverId}
                aria-label={unreadCount > 0 ? `通知中心（${unreadCount} 条未读）` : '通知中心'}
                onClick={toggle}
              >
                <div className="me-quick-tile-top">
                  <span className="me-quick-tile-icon is-tone-blue" aria-hidden="true">
                    <Bell size={18} strokeWidth={2} />
                  </span>
                  {unreadCount > 0 ? (
                    <span className="me-tile-badge is-danger">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  ) : (
                    <span className="me-tile-badge is-muted">0</span>
                  )}
                </div>
                <strong className="me-quick-tile-title">通知中心</strong>
                <span className="me-quick-tile-sub">
                  {unreadCount > 0
                    ? `${unreadCount > 99 ? '99+' : unreadCount} 条未读提醒`
                    : '暂无未读消息'}
                </span>
              </button>
            )}
          />

          {admin && onOpenReadiness ? (
            <button
              type="button"
              className="me-quick-tile"
              onClick={onOpenReadiness}
              aria-label={`系统就绪检查${readinessBadge ? `（${readinessBadge.label}）` : ''}`}
            >
              <div className="me-quick-tile-top">
                <span
                  className={
                    'me-quick-tile-icon ' +
                    (readinessBadge?.tone === 'ready'
                      ? 'is-tone-green'
                      : readinessBadge?.tone === 'pending'
                        ? 'is-tone-orange'
                        : 'is-tone-slate')
                  }
                  aria-hidden="true"
                >
                  <ShieldCheck size={18} strokeWidth={2} />
                </span>
                {readinessBadge && (
                  <span className={`me-tile-badge is-${readinessBadge.tone}`}>
                    {readinessBadge.label}
                  </span>
                )}
              </div>
              <strong className="me-quick-tile-title">系统就绪检查</strong>
              <span className="me-quick-tile-sub">
                {readinessBadge?.tone === 'ready'
                  ? '核心服务运行正常'
                  : readinessBadge?.tone === 'pending'
                    ? '点击查看待配置项'
                    : '正在检查服务状态'}
              </span>
            </button>
          ) : (
            <Link to="/library" className="me-quick-tile">
              <div className="me-quick-tile-top">
                <span className="me-quick-tile-icon is-tone-indigo" aria-hidden="true">
                  <LibraryBig size={18} strokeWidth={2} />
                </span>
                <ChevronRight size={15} className="me-quick-tile-arrow" aria-hidden="true" />
              </div>
              <strong className="me-quick-tile-title">媒体库</strong>
              <span className="me-quick-tile-sub">浏览已入库影视</span>
            </Link>
          )}
        </div>
      </section>

      {groups.map(group => (
        <section className="me-group" key={group.label} aria-label={group.label}>
          <h2 className="me-group-title">{group.label}</h2>
          <div className="me-group-card">
            {group.links.map(([url, title, Icon, tone]) => (
              <Link to={'/' + url} key={url} className="me-row">
                <span className={`me-row-icon is-tone-${tone}`} aria-hidden="true">
                  <Icon size={17} strokeWidth={2} />
                </span>
                <span className="me-row-label">{title}</span>
                {url === 'requests' && admin && pendingReviews > 0 && (
                  <span className="me-row-badge" aria-label={`${pendingReviews}条待审核`}>
                    {pendingReviews > 99 ? '99+' : pendingReviews}
                  </span>
                )}
                <ChevronRight size={16} className="me-row-chevron" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section className="me-group" aria-label="外观与偏好">
        <h2 className="me-group-title">外观与偏好</h2>
        <div className="me-group-card me-pref-card">
          <div className="me-appearance-row">
            <span className="me-appearance-label">外观模式</span>
            <div className="me-segmented" role="group" aria-label="外观模式">
              {COLOR_OPTIONS.map(([opt, label, Icon]) => {
                const active = mode === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={active}
                    className={'me-segment-btn' + (active ? ' is-active' : '')}
                    onClick={() => setMode(opt)}
                  >
                    <Icon size={14} strokeWidth={2} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="me-pref-xiaoying">
            <XiaoyingPreferences key={user.id} id={user.id} />
          </div>
          <MobileInstallProfileEntry />
        </div>
      </section>

      <div className="me-logout-wrap">
        <button
          type="button"
          className="me-logout-pill"
          disabled={loggingOut}
          onClick={() => void handleLogoutClick()}
        >
          <LogOut size={17} strokeWidth={2} aria-hidden="true" />
          <span>{loggingOut ? '正在退出…' : '退出登录'}</span>
        </button>
      </div>
    </div>
  );
}
