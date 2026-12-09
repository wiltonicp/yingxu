import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import {createPortal} from 'react-dom';
import {ChevronRight, Compass, Download, MoreHorizontal, X} from 'lucide-react';
import {useMobileLayout} from './authDevice';

const DISMISS_STORAGE_KEY = 'yingxu-install-banner-dismissed-at';
const INSTALLED_STORAGE_KEY = 'yingxu-pwa-installed';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type InstallPlatform = 'inapp' | 'ios-safari' | 'other';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  readonly userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
  prompt(): Promise<void>;
}

interface InstallStoreSnapshot {
  hasDeferredPrompt: boolean;
  installed: boolean;
  dismissed: boolean;
  standalone: boolean;
  sheetOpen: boolean;
  mobileDevice: boolean;
  viewportCompact: boolean;
}

const listeners = new Set<() => void>();
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let sheetOpen = false;
let initialized = false;
let cachedSnapshot: InstallStoreSnapshot | null = null;

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* Ignore storage write failures in private browsing mode. */
  }
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & {standalone?: boolean};
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    document.documentElement.dataset.standalone === 'true' ||
    document.referrer.startsWith('android-app://')
  );
}

export function isMobileDeviceEnv(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {userAgentData?: {mobile?: boolean}};
  const ua = nav.userAgent || '';
  if (nav.userAgentData?.mobile === true) return true;
  if (/iPhone|iPad|iPod|Android|Mobile|Windows Phone|IEMobile|HarmonyOS|MicroMessenger|DingTalk|\bQQ\/\d/i.test(ua)) {
    return true;
  }
  const isIPadDesktopUA =
    (/Macintosh/i.test(ua) || nav.platform === 'MacIntel') && (nav.maxTouchPoints || 0) > 1;
  return isIPadDesktopUA;
}

export function detectInstallPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent || '';
  if (/MicroMessenger|DingTalk|\bQQ\/\d|Qzone|Weibo|AlipayClient|Lark|Feishu/i.test(ua)) {
    return 'inapp';
  }
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    ((/Macintosh/i.test(ua) || navigator.platform === 'MacIntel') && (navigator.maxTouchPoints || 0) > 1);
  const isIOSThirdParty = /CriOS|FxiOS|EdgiOS|OPiOS|UCBrowser|Quark|baiduboxapp/i.test(ua);
  if (isIOS && /Safari/i.test(ua) && !isIOSThirdParty) {
    return 'ios-safari';
  }
  return 'other';
}

function isDismissedWithinWindow(): boolean {
  if (typeof window === 'undefined') return false;
  const raw = readStorage(DISMISS_STORAGE_KEY);
  if (!raw) return false;
  const timestamp = Number(raw);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return false;
  return Date.now() - timestamp < DISMISS_TTL_MS;
}

function isInstalledRecorded(): boolean {
  if (typeof window === 'undefined') return false;
  return readStorage(INSTALLED_STORAGE_KEY) === '1';
}

function computeSnapshot(): InstallStoreSnapshot {
  const next: InstallStoreSnapshot = {
    hasDeferredPrompt: deferredPrompt !== null,
    installed: isInstalledRecorded(),
    dismissed: isDismissedWithinWindow(),
    standalone: isStandaloneMode(),
    sheetOpen,
    mobileDevice: isMobileDeviceEnv(),
    viewportCompact: typeof window !== 'undefined' ? window.innerWidth <= 1100 : false,
  };
  if (
    cachedSnapshot &&
    cachedSnapshot.hasDeferredPrompt === next.hasDeferredPrompt &&
    cachedSnapshot.installed === next.installed &&
    cachedSnapshot.dismissed === next.dismissed &&
    cachedSnapshot.standalone === next.standalone &&
    cachedSnapshot.sheetOpen === next.sheetOpen &&
    cachedSnapshot.mobileDevice === next.mobileDevice &&
    cachedSnapshot.viewportCompact === next.viewportCompact
  ) {
    return cachedSnapshot;
  }
  cachedSnapshot = next;
  return next;
}

function emitChange(): void {
  cachedSnapshot = null;
  for (const listener of listeners) {
    listener();
  }
}

export function initMobileInstallCapture(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    emitChange();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    sheetOpen = false;
    writeStorage(INSTALLED_STORAGE_KEY, '1');
    emitChange();
  });

  const standaloneMedia = window.matchMedia('(display-mode: standalone)');
  standaloneMedia.addEventListener?.('change', emitChange);
  window.addEventListener('resize', emitChange, {passive: true});
  window.addEventListener('storage', event => {
    if (event.key === DISMISS_STORAGE_KEY || event.key === INSTALLED_STORAGE_KEY) {
      emitChange();
    }
  });
}

// Register capture listeners immediately when module loads so early browser events are never missed.
initMobileInstallCapture();

function subscribeStore(listener: () => void): () => void {
  initMobileInstallCapture();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const SERVER_SNAPSHOT: InstallStoreSnapshot = {
  hasDeferredPrompt: false,
  installed: false,
  dismissed: false,
  standalone: false,
  sheetOpen: false,
  mobileDevice: false,
  viewportCompact: false,
};

export function useMobileInstallState() {
  const mobileLayout = useMobileLayout();
  const snap = useSyncExternalStore(subscribeStore, computeSnapshot, () => SERVER_SNAPSHOT);
  const eligible =
    mobileLayout &&
    snap.mobileDevice &&
    snap.viewportCompact &&
    !snap.standalone &&
    !snap.installed;

  return {
    ...snap,
    eligible,
    showBanner: eligible && !snap.dismissed,
  };
}

export function dismissMobileInstallBanner(): void {
  writeStorage(DISMISS_STORAGE_KEY, String(Date.now()));
  emitChange();
}

export function openMobileInstallSheet(): void {
  sheetOpen = true;
  emitChange();
}

export function closeMobileInstallSheet(): void {
  if (!sheetOpen) return;
  sheetOpen = false;
  emitChange();
}

export async function triggerMobileInstall(): Promise<'prompted-accepted' | 'prompted-dismissed' | 'sheet'> {
  if (deferredPrompt) {
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    emitChange();
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        sheetOpen = false;
        writeStorage(INSTALLED_STORAGE_KEY, '1');
        emitChange();
        return 'prompted-accepted';
      }
      return 'prompted-dismissed';
    } catch {
      /* Fall back to platform guidance sheet if native prompt cannot be shown. */
    }
  }
  openMobileInstallSheet();
  return 'sheet';
}

function IosShareIcon() {
  return (
    <svg
      className="mib-step-svg"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
      <path d="M5 11v7.2A2.8 2.8 0 0 0 7.8 21h8.4a2.8 2.8 0 0 0 2.8-2.8V11" />
    </svg>
  );
}

function AddHomeSquareIcon() {
  return (
    <svg
      className="mib-step-svg"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.5" y="3.5" width="17" height="17" rx="4.2" />
      <path d="M12 8.2v7.6" />
      <path d="M8.2 12h7.6" />
    </svg>
  );
}

function HomeReadyIcon() {
  return (
    <svg
      className="mib-step-svg"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="16" height="16" rx="4.5" />
      <path d="m8.8 12.2 2.2 2.2 4.3-4.6" />
    </svg>
  );
}

function BrowserMenuIcon() {
  return (
    <svg
      className="mib-step-svg"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="12" cy="5.5" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="12" cy="18.5" r="1.75" />
    </svg>
  );
}

/** Fixed top-floating Apple Liquid Glass capsule shown on mobile primary pages in browser mode. */
export function MobileInstallBanner() {
  const {showBanner} = useMobileInstallState();
  const [collapsing, setCollapsing] = useState(false);
  const collapseTimerRef = useRef<number | null>(null);
  const capsuleRef = useRef<HTMLElement | null>(null);
  const offsetActive = showBanner && !collapsing;

  useEffect(() => {
    return () => {
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (!offsetActive) {
      root.classList.remove('has-mobile-install-banner');
      root.style.removeProperty('--mib-banner-height');
      return;
    }

    const syncHeight = () => {
      const el = capsuleRef.current;
      if (!el) return;
      const height = Math.ceil(el.getBoundingClientRect().height);
      if (height > 0) {
        root.style.setProperty('--mib-banner-height', `${height}px`);
      }
    };

    root.classList.add('has-mobile-install-banner');
    syncHeight();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && capsuleRef.current) {
      observer = new ResizeObserver(syncHeight);
      observer.observe(capsuleRef.current);
    }
    window.addEventListener('resize', syncHeight, {passive: true});

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', syncHeight);
      root.classList.remove('has-mobile-install-banner');
      root.style.removeProperty('--mib-banner-height');
    };
  }, [offsetActive]);

  const handleDismiss = useCallback(() => {
    if (collapsing) return;
    setCollapsing(true);
    // Persist immediately so a quick reload still honors the 7-day dismissal window.
    writeStorage(DISMISS_STORAGE_KEY, String(Date.now()));
    collapseTimerRef.current = window.setTimeout(() => {
      collapseTimerRef.current = null;
      setCollapsing(false);
      emitChange();
    }, 280);
  }, [collapsing]);

  const handleInstall = useCallback(() => {
    void triggerMobileInstall();
  }, []);

  if ((!showBanner && !collapsing) || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={'mib-floating' + (collapsing ? ' is-collapsing' : '')}
      aria-hidden={collapsing || undefined}
    >
      <aside
        ref={capsuleRef}
        className="mib-capsule"
        role="region"
        aria-label="安装映序到桌面"
      >
        <img
          className="mib-logo"
          src="/yingxu-logo.svg?v=4"
          alt=""
          width={26}
          height={26}
          decoding="async"
        />
        <div className="mib-copy">
          <strong className="mib-title">把「映序」安装到桌面</strong>
          <span className="mib-subtitle">像 App 一样全屏秒开</span>
        </div>
        <div className="mib-actions">
          <button type="button" className="mib-install-btn" onClick={handleInstall}>
            安装
          </button>
          <button
            type="button"
            className="mib-close-btn"
            aria-label="7天内不再提示安装"
            onClick={handleDismiss}
          >
            <X size={14} strokeWidth={2.3} aria-hidden="true" />
          </button>
        </div>
      </aside>
    </div>,
    document.body
  );
}

/** Lightweight install entry inside MobileProfilePage (visible even after dismissing top bar). */
export function MobileInstallProfileEntry() {
  const {eligible} = useMobileInstallState();
  if (!eligible) return null;

  return (
    <button
      type="button"
      className="me-row me-install-row"
      onClick={() => void triggerMobileInstall()}
    >
      <span className="me-row-icon is-tone-blue" aria-hidden="true">
        <Download size={17} strokeWidth={2} />
      </span>
      <span className="me-row-label">安装到桌面</span>
      <span className="me-install-hint">全屏秒开</span>
      <ChevronRight size={16} className="me-row-chevron" aria-hidden="true" />
    </button>
  );
}

/** Portal-rendered Apple Liquid Glass bottom sheet with platform-specific install steps. */
export function MobileInstallSheet() {
  const {sheetOpen: open} = useMobileInstallState();
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const dragStartY = useRef<number | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setDragOffset(0);
      const frame = window.requestAnimationFrame(() => {
        setVisible(true);
        closeBtnRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(frame);
    }
    setVisible(false);
    const timer = window.setTimeout(() => setRendered(false), 280);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeMobileInstallSheet();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [rendered]);

  const handleTouchStart = useCallback((event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length !== 1) return;
    dragStartY.current = event.touches[0].clientY;
  }, []);

  const handleTouchMove = useCallback((event: ReactTouchEvent<HTMLDivElement>) => {
    if (dragStartY.current === null || event.touches.length !== 1) return;
    const delta = event.touches[0].clientY - dragStartY.current;
    if (delta > 0) {
      setDragOffset(Math.min(delta, 180));
    }
  }, []);

  const handleTouchEnd = useCallback(() => {
    if (dragStartY.current === null) return;
    dragStartY.current = null;
    if (dragOffset > 72) {
      closeMobileInstallSheet();
    } else {
      setDragOffset(0);
    }
  }, [dragOffset]);

  if (!rendered || typeof document === 'undefined') return null;

  const platform = detectInstallPlatform();

  return createPortal(
    <div
      className={'mib-sheet-backdrop' + (visible ? ' is-open' : '')}
      role="presentation"
      onClick={event => {
        if (event.target === event.currentTarget) {
          closeMobileInstallSheet();
        }
      }}
    >
      <div
        className={'mib-sheet' + (visible ? ' is-open' : '')}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mib-sheet-title"
        style={dragOffset > 0 ? {transform: `translateY(${dragOffset}px)`, transition: 'none'} : undefined}
      >
        <div
          className="mib-sheet-grab-area"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <span className="mib-sheet-handle" aria-hidden="true" />
        </div>

        <button
          ref={closeBtnRef}
          type="button"
          className="mib-sheet-close"
          aria-label="关闭安装指引"
          onClick={closeMobileInstallSheet}
        >
          <X size={16} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <div className="mib-sheet-hero">
          <span className="mib-sheet-appicon" aria-hidden="true">
            <img
              src="/yingxu-logo.svg?v=4"
              alt=""
              width={60}
              height={60}
              decoding="async"
            />
          </span>
          <h2 id="mib-sheet-title" className="mib-sheet-title">
            {platform === 'inapp' ? '在系统浏览器中安装「映序」' : '将「映序」添加到主屏幕'}
          </h2>
          <p className="mib-sheet-desc">
            {platform === 'inapp'
              ? '当前内置浏览器暂不支持直接创建桌面图标，请先切换至外部浏览器'
              : '添加到主屏幕后，像原生 App 一样全屏秒开、畅享沉浸观影'}
          </p>
        </div>

        {platform === 'ios-safari' && (
          <ol className="mib-step-list" aria-label="安装步骤">
            <li className="mib-step-item">
              <span className="mib-step-num" aria-hidden="true">1</span>
              <div className="mib-step-copy">
                <p>
                  点击浏览器底部的 <strong>「分享」</strong> 按钮
                </p>
              </div>
              <span className="mib-step-glyph is-blue" aria-hidden="true">
                <IosShareIcon />
              </span>
            </li>
            <li className="mib-step-item">
              <span className="mib-step-num" aria-hidden="true">2</span>
              <div className="mib-step-copy">
                <p>
                  向上滑动菜单，选择 <strong>「添加到主屏幕」</strong>
                </p>
              </div>
              <span className="mib-step-glyph is-indigo" aria-hidden="true">
                <AddHomeSquareIcon />
              </span>
            </li>
            <li className="mib-step-item">
              <span className="mib-step-num" aria-hidden="true">3</span>
              <div className="mib-step-copy">
                <p>
                  点击右上角 <strong>「添加」</strong>，即可从桌面全屏秒开映序
                </p>
              </div>
              <span className="mib-step-glyph is-green" aria-hidden="true">
                <HomeReadyIcon />
              </span>
            </li>
          </ol>
        )}

        {platform === 'inapp' && (
          <ol className="mib-step-list" aria-label="内置浏览器安装指引">
            <li className="mib-step-item">
              <span className="mib-step-num" aria-hidden="true">1</span>
              <div className="mib-step-copy">
                <p>
                  点击右上角 <strong>「···」</strong>，选择在 <strong>Safari / 系统浏览器</strong> 中打开
                </p>
              </div>
              <span className="mib-step-glyph is-blue" aria-hidden="true">
                <MoreHorizontal size={20} strokeWidth={2.2} />
              </span>
            </li>
            <li className="mib-step-item">
              <span className="mib-step-num" aria-hidden="true">2</span>
              <div className="mib-step-copy">
                <p>
                  在外部浏览器中打开页面后，点击菜单选择 <strong>「添加到主屏幕」</strong> 即可
                </p>
              </div>
              <span className="mib-step-glyph is-indigo" aria-hidden="true">
                <Compass size={20} strokeWidth={2} />
              </span>
            </li>
          </ol>
        )}

        {platform === 'other' && (
          <ol className="mib-step-list" aria-label="浏览器安装指引">
            <li className="mib-step-item">
              <span className="mib-step-num" aria-hidden="true">1</span>
              <div className="mib-step-copy">
                <p>
                  点击浏览器菜单中的 <strong>「添加到主屏幕 / 安装应用」</strong> 即可
                </p>
              </div>
              <span className="mib-step-glyph is-blue" aria-hidden="true">
                <BrowserMenuIcon />
              </span>
            </li>
            <li className="mib-step-item">
              <span className="mib-step-num" aria-hidden="true">2</span>
              <div className="mib-step-copy">
                <p>
                  确认添加后，从手机桌面点击 <strong>「映序」</strong> 图标即可全屏秒开
                </p>
              </div>
              <span className="mib-step-glyph is-green" aria-hidden="true">
                <AddHomeSquareIcon />
              </span>
            </li>
          </ol>
        )}

        <button
          type="button"
          className="mib-sheet-done"
          onClick={closeMobileInstallSheet}
        >
          我知道了
        </button>
      </div>
    </div>,
    document.body
  );
}
