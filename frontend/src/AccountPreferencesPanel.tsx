import {ChevronRight, LogOut, ShieldCheck} from 'lucide-react';
import {useColorMode} from './Theme';
import {IosSwitch} from './themes/LiquidGlassPrimitives';
import {XiaoyingPreferences} from './XiaoyingPreferences';

export interface ReadinessMenuBadge {
  label: string;
  tone: 'ready' | 'pending' | 'loading';
}

export interface AccountPreferencesPanelProps {
  account: number;
  username?: string;
  admin: boolean;
  title?: string;
  idPrefix: string;
  loggingOut: boolean;
  logoutFailed?: boolean;
  onLogout: () => void;
  onPreferencesChange?: () => void;
  onToggleDark?: (nextDark: boolean) => void;
  onOpenReadiness?: () => void;
  readinessBadge?: ReadinessMenuBadge;
}

export function AccountPreferencesPanel({
  account,
  username,
  admin,
  title = '偏好设置',
  idPrefix,
  loggingOut,
  logoutFailed = false,
  onLogout,
  onPreferencesChange,
  onToggleDark,
  onOpenReadiness,
  readinessBadge,
}: AccountPreferencesPanelProps) {
  const {resolvedDark, setMode} = useColorMode();
  const displayName = username || '当前账号';

  function handleDarkChange(nextDark: boolean) {
    if (onToggleDark) onToggleDark(nextDark);
    else setMode(nextDark ? 'dark' : 'light');
  }

  return (
    <div className="ios-pref-panel">
      <div className="af-popover-head">
        <span className="af-popover-title">{title}</span>
      </div>

      <div className="af-account-strip">
        <span className="af-account-avatar" aria-hidden="true">
          {displayName.slice(0, 1).toUpperCase()}
        </span>
        <div className="af-account-meta">
          <strong title={displayName}>{displayName}</strong>
          <span>{admin ? '超级管理员' : '普通用户'}</span>
        </div>
      </div>

      {admin && onOpenReadiness && (
        <>
          <button
            type="button"
            className="af-menu-action-item af-readiness-entry"
            onClick={onOpenReadiness}
          >
            <span className="af-menu-action-icon" data-tone={readinessBadge?.tone || 'loading'} aria-hidden="true">
              <ShieldCheck size={16} />
            </span>
            <span className="af-menu-action-copy">
              <span className="af-switch-label">系统就绪检查</span>
            </span>
            {readinessBadge && (
              <span className="af-readiness-badge" data-tone={readinessBadge.tone}>
                {readinessBadge.label}
              </span>
            )}
            <ChevronRight size={14} className="af-menu-action-chevron" aria-hidden="true" />
          </button>
          <div className="af-popover-divider" />
        </>
      )}

      <div className="af-switch-group">
        <div className="af-switch-item">
          <div>
            <div className="af-switch-label">深色外观</div>
            <div className="af-switch-desc">自适应液态玻璃折射</div>
          </div>
          <IosSwitch
            id={`${idPrefix}-dark-switch`}
            checked={resolvedDark}
            onChange={handleDarkChange}
            ariaLabel="切换深色外观"
          />
        </div>
      </div>

      <div className="af-popover-divider" />

      <XiaoyingPreferences key={account} id={account} onChange={onPreferencesChange} />

      <div className="af-popover-divider" />

      <button type="button" className="af-logout-btn" disabled={loggingOut} onClick={onLogout}>
        <LogOut size={16} aria-hidden="true" />
        <span>{loggingOut ? '正在退出…' : '退出登录'}</span>
      </button>
      {logoutFailed && (
        <small className="af-logout-error" role="alert">
          退出还没完成，请稍后重试。
        </small>
      )}
    </div>
  );
}
