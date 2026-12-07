import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {AlertTriangle, HelpCircle, ShieldAlert, X} from 'lucide-react';

/** Ambient floating gradient orbs backdrop for Liquid Glass pages. */
export function AmbientStage() {
  return (
    <div className="ambient-stage" aria-hidden="true">
      <div className="ambient-orb orb-1" />
      <div className="ambient-orb orb-2" />
      <div className="ambient-orb orb-3" />
    </div>
  );
}

/** Authentic Yingxu system brand mark framed with Liquid Glass depth. */
export function BrandLensMark({size = 'sm'}: {size?: 'sm' | 'lg'}) {
  const dimension = size === 'lg' ? 42 : 28;
  return (
    <span className={`ios-lens-mark ios-lens-mark--${size}`} aria-hidden="true">
      <img
        className="ios-lens-mark-img"
        src="/yingxu-logo.svg?v=4"
        alt=""
        width={dimension}
        height={dimension}
        decoding="async"
      />
    </span>
  );
}

export const BrandLogoMark = BrandLensMark;

/** Accessible iOS spring toggle switch button. */
export function IosSwitch({
  checked,
  onChange,
  ariaLabel,
  id,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      className={'ios-switch' + (checked ? ' on' : '')}
      onClick={() => onChange(!checked)}
    />
  );
}

export type ToastTone = 'success' | 'info' | 'warning' | 'error';

/** Hook to manage ephemeral Liquid Glass toast notifications. */
export function useGlassToast(durationMs = 2600) {
  const [toast, setToast] = useState<{text: string; tone: ToastTone; open: boolean}>({
    text: '',
    tone: 'success',
    open: false,
  });
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const showToast = useCallback(
    (text: string, tone: ToastTone = 'success') => {
      if (!text) return;
      window.clearTimeout(timer.current);
      setToast({text, tone, open: true});
      timer.current = window.setTimeout(() => {
        setToast(prev => ({...prev, open: false}));
      }, durationMs);
    },
    [durationMs]
  );

  return {toast, showToast};
}

/** Floating bottom Liquid Glass toast capsule. */
export function GlassToast({
  text,
  open,
  tone = 'success',
}: {
  text: string;
  open: boolean;
  tone?: ToastTone;
}) {
  return (
    <div className="ios-toast-anchor" aria-live="polite" aria-atomic="true">
      <div
        className={'ios-toast glass-pop liquid-glass' + (open ? ' is-open' : '')}
        role={tone === 'error' ? 'alert' : 'status'}
      >
        <span className={`ios-toast-dot ios-toast-dot--${tone}`} aria-hidden="true" />
        <span>{text}</span>
      </div>
    </div>
  );
}

type ShowToastFn = (text: string, tone?: ToastTone) => void;
const ToastContext = createContext<ShowToastFn>(() => {});

/** Global Liquid Glass toast provider mounted at app root. */
export function ToastProvider({children}: {children: ReactNode}) {
  const {toast, showToast} = useGlassToast(2800);
  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <GlassToast text={toast.text} open={toast.open} tone={toast.tone} />
    </ToastContext.Provider>
  );
}

/** Access global Liquid Glass toast helper from any workspace page. */
export function useToast(): ShowToastFn {
  return useContext(ToastContext);
}

export type ConfirmTone = 'default' | 'warning' | 'danger';
export interface ConfirmOptions {
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<ConfirmFn>(async () => false);

interface PendingConfirm {
  options: ConfirmOptions;
  resolve: (accepted: boolean) => void;
}

/** Global Liquid Glass confirmation dialog provider replacing native browser confirm dialogs. */
export function ConfirmProvider({children}: {children: ReactNode}) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const queueRef = useRef<PendingConfirm[]>([]);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const openNext = useCallback(() => {
    const next = queueRef.current.shift() ?? null;
    setPending(next);
  }, []);

  const askConfirm = useCallback<ConfirmFn>(options => {
    return new Promise<boolean>(resolve => {
      const entry: PendingConfirm = {options, resolve};
      setPending(current => {
        if (!current) return entry;
        queueRef.current.push(entry);
        return current;
      });
    });
  }, []);

  const settle = useCallback(
    (accepted: boolean) => {
      setPending(current => {
        if (!current) return null;
        if (dialogRef.current?.open) {
          dialogRef.current.close();
        }
        current.resolve(accepted);
        const prev = previousFocusRef.current;
        previousFocusRef.current = null;
        window.setTimeout(() => {
          if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
            prev.focus();
          }
          openNext();
        }, 0);
        return null;
      });
    },
    [openNext]
  );

  useEffect(() => {
    if (!pending) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    const target = pending.options.tone === 'danger' ? cancelBtnRef.current : confirmBtnRef.current;
    target?.focus();
  }, [pending]);

  const tone: ConfirmTone = pending?.options.tone ?? 'default';
  const confirmButtonClass =
    tone === 'danger' ? 'danger' : tone === 'warning' ? 'button-warning' : 'primary';

  return (
    <ConfirmContext.Provider value={askConfirm}>
      {children}
      {pending && (
        <dialog
          ref={dialogRef}
          className={`glass-confirm-dialog glass-confirm-dialog--${tone}`}
          aria-labelledby="glass-confirm-title"
          aria-describedby="glass-confirm-desc"
          onCancel={event => {
            event.preventDefault();
            settle(false);
          }}
          onClick={event => {
            if (event.target === dialogRef.current) {
              settle(false);
            }
          }}
        >
          <div className="dialog-head glass-confirm-head">
            <div className="glass-confirm-title-wrap">
              <span className={`glass-confirm-icon glass-confirm-icon--${tone}`} aria-hidden="true">
                {tone === 'danger' ? (
                  <ShieldAlert size={20} />
                ) : tone === 'warning' ? (
                  <AlertTriangle size={20} />
                ) : (
                  <HelpCircle size={20} />
                )}
              </span>
              <h2 id="glass-confirm-title">{pending.options.title}</h2>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="关闭确认弹窗"
              onClick={() => settle(false)}
            >
              <X size={18} />
            </button>
          </div>
          <div id="glass-confirm-desc" className="dialog-body glass-confirm-body">
            {typeof pending.options.description === 'string' ? (
              <p className="glass-confirm-text">{pending.options.description}</p>
            ) : (
              pending.options.description
            )}
          </div>
          <div className="dialog-foot glass-confirm-foot">
            <button ref={cancelBtnRef} type="button" onClick={() => settle(false)}>
              {pending.options.cancelLabel || '取消'}
            </button>
            <button
              ref={confirmBtnRef}
              type="button"
              className={confirmButtonClass}
              onClick={() => settle(true)}
            >
              {pending.options.confirmLabel || '确认继续'}
            </button>
          </div>
        </dialog>
      )}
    </ConfirmContext.Provider>
  );
}

/** Access Liquid Glass confirmation modal from anywhere in the app. */
export function useConfirm(): ConfirmFn {
  return useContext(ConfirmContext);
}

/** Shared Liquid Glass empty state component across all workspace pages. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={'glass-empty-state' + (className ? ' ' + className : '')} role="status">
      {icon && (
        <span className="glass-empty-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <strong className="glass-empty-title">{title}</strong>
      {description && <p className="glass-empty-desc">{description}</p>}
      {action && <div className="glass-empty-action">{action}</div>}
    </div>
  );
}
