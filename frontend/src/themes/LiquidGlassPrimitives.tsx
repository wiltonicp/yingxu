import {useEffect, useRef, useState} from 'react';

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

/** Authentic Yingxu system brand mark framed with iOS 26 spatial depth. */
export function BrandLensMark({size = 'sm'}: {size?: 'sm' | 'lg'}) {
  const dimension = size === 'lg' ? 42 : 28;
  return (
    <span className={`ios-lens-mark ios-lens-mark--${size}`} aria-hidden="true">
      <img
        className="ios-lens-mark-img"
        src="/yingxu-logo.svg?v=3"
        alt=""
        width={dimension}
        height={dimension}
        decoding="async"
      />
    </span>
  );
}

export const BrandLogoMark = BrandLensMark;

/** Accessible iOS 26 spring toggle switch button. */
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

export type ToastTone = 'success' | 'info' | 'warning';

/** Hook to manage ephemeral Liquid Glass toast notifications. */
export function useGlassToast(durationMs = 2400) {
  const [toast, setToast] = useState<{text: string; tone: ToastTone; open: boolean}>({
    text: '',
    tone: 'success',
    open: false,
  });
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function showToast(text: string, tone: ToastTone = 'success') {
    window.clearTimeout(timer.current);
    setToast({text, tone, open: true});
    timer.current = window.setTimeout(() => {
      setToast(prev => ({...prev, open: false}));
    }, durationMs);
  }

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
        role="status"
      >
        <span className={`ios-toast-dot ios-toast-dot--${tone}`} aria-hidden="true" />
        <span>{text}</span>
      </div>
    </div>
  );
}
