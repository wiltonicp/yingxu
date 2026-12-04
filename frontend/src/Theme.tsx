import {Monitor, Moon, Sun} from 'lucide-react';
import {useSyncExternalStore} from 'react';

export type ColorMode = 'light' | 'dark' | 'system';
export type UiTheme = 'ios26';

const COLOR_KEY = 'yingxu-theme';
const LEGACY_UI_THEME_KEY = 'yingxu-ui-theme';

const system = matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function readColorMode(): ColorMode {
  try {
    const value = localStorage.getItem(COLOR_KEY);
    if (value === 'dark' || value === 'system') return value;
  } catch {
    /* storage may be disabled */
  }
  return 'light';
}

function clearLegacyUiTheme() {
  try {
    localStorage.removeItem(LEGACY_UI_THEME_KEY);
  } catch {
    /* storage may be disabled */
  }
}

type ThemeSnapshot = {
  mode: ColorMode;
  resolvedDark: boolean;
  uiTheme: UiTheme;
};

let selectedColor: ColorMode = readColorMode();
clearLegacyUiTheme();

let snapshot: ThemeSnapshot = {
  mode: selectedColor,
  resolvedDark: selectedColor === 'dark' || (selectedColor === 'system' && system.matches),
  uiTheme: 'ios26',
};

function computeDark(mode: ColorMode) {
  return mode === 'dark' || (mode === 'system' && system.matches);
}

function apply() {
  const dark = computeDark(selectedColor);
  snapshot = {mode: selectedColor, resolvedDark: dark, uiTheme: 'ios26'};
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.uiTheme = 'ios26';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#090B11' : '#EEF2F7');
}

function notify() {
  listeners.forEach(fn => fn());
}

export function setColorMode(value: ColorMode) {
  try {
    localStorage.setItem(COLOR_KEY, value);
  } catch {
    /* still apply for this page */
  }
  selectedColor = value;
  apply();
  notify();
}

system.addEventListener('change', () => {
  if (selectedColor === 'system') {
    apply();
    notify();
  }
});

window.addEventListener('storage', e => {
  if (e.key === COLOR_KEY || e.key === LEGACY_UI_THEME_KEY || e.key === null) {
    selectedColor = readColorMode();
    clearLegacyUiTheme();
    apply();
    notify();
  }
});

apply();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function getSnapshot() {
  return snapshot;
}

export function useColorMode() {
  const state = useSyncExternalStore(subscribe, getSnapshot);
  return {
    mode: state.mode,
    resolvedDark: state.resolvedDark,
    setMode: setColorMode,
    toggleDark: () => setColorMode(state.resolvedDark ? 'light' : 'dark'),
  };
}

export function useUiTheme() {
  return {
    uiTheme: 'ios26' as const,
    isIos26: true as const,
  };
}

export function ThemeChooser({
  className = '',
  iconOnly = false,
}: {
  className?: string;
  iconOnly?: boolean;
}) {
  const {mode, setMode} = useColorMode();

  if (iconOnly) {
    const Icon = mode === 'dark' ? Moon : mode === 'system' ? Monitor : Sun;
    const colorOptions = [
      ['light', '浅色', Sun],
      ['dark', '深色', Moon],
      ['system', '跟随系统', Monitor],
    ] as const;

    return (
      <div className={'header-theme-control ' + className}>
        <button
          type="button"
          className="header-theme-icon"
          popoverTarget="header-theme-menu"
          aria-label="外观设置"
          title="外观设置"
        >
          <Icon size={19} aria-hidden="true" />
        </button>
        <div
          popover="auto"
          id="header-theme-menu"
          className="header-theme-menu"
          role="group"
          aria-label="外观设置"
        >
          <div className="header-theme-title">外观</div>
          <div className="header-theme-options">
            {colorOptions.map(([theme, label, OptionIcon]) => (
              <button
                key={theme}
                type="button"
                aria-pressed={mode === theme}
                onClick={() => setMode(theme)}
              >
                <OptionIcon size={19} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={'theme-chooser-group ' + className}>
      <label className="theme-chooser">
        外观
        <select value={mode} onChange={e => setMode(e.target.value as ColorMode)}>
          <option value="light">浅色</option>
          <option value="dark">深色</option>
          <option value="system">跟随系统</option>
        </select>
      </label>
    </div>
  );
}
