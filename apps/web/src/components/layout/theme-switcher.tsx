'use client';

import type { ReactNode } from 'react';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useThemePreference } from '@/lib/theme/theme-context';
import type { ThemePreference } from '@/lib/theme/theme-preference';

export interface ThemeSwitcherProps {
  /** Root testid; buttons are `${testIdPrefix}-light`, `-dark`, `-system`. */
  testIdPrefix: string;
  /** 'toolbar' (default): <button aria-pressed>, 32px wide. 'menu': role="menuitemradio" + aria-checked, 40px wide. */
  variant?: 'toolbar' | 'menu';
  /** Render the visible "Theme" label (aria-hidden) before the buttons. Default false. */
  showLabel?: boolean;
  className?: string;
}

const ICON_PROPS = {
  'aria-hidden': true,
  width: 16,
  height: 16,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
} as const;

function SunIcon() {
  return (
    <svg {...ICON_PROPS}>
      <circle cx="8" cy="8" r="3" />
      <path
        d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path d="M13.5 9.6A5.6 5.6 0 0 1 6.4 2.5a5.6 5.6 0 1 0 7.1 7.1Z" strokeLinejoin="round" />
    </svg>
  );
}

function MonitorIcon() {
  return (
    <svg {...ICON_PROPS}>
      <rect x="2" y="3" width="12" height="8.5" rx="1.2" />
      <path d="M5.5 14h5M8 11.5V14" strokeLinecap="round" />
    </svg>
  );
}

const THEME_OPTIONS: {
  value: ThemePreference;
  /** Appended to testIdPrefix for the button's testid. */
  testIdSuffix: '-light' | '-dark' | '-system';
  labelKey: 'nav.themeLight' | 'nav.themeDark' | 'nav.themeSystem';
  icon: ReactNode;
}[] = [
  { value: 'light', testIdSuffix: '-light', labelKey: 'nav.themeLight', icon: <SunIcon /> },
  { value: 'dark', testIdSuffix: '-dark', labelKey: 'nav.themeDark', icon: <MoonIcon /> },
  { value: 'system', testIdSuffix: '-system', labelKey: 'nav.themeSystem', icon: <MonitorIcon /> },
];

const STRIP_CLASS =
  'inline-flex h-[30px] items-stretch overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-neutral-300)]';

// Light / Dark / Match device control. The pressed button is the stored preference,
// not the resolved theme; all instances share state through ThemeProvider.
export function ThemeSwitcher({
  testIdPrefix,
  variant = 'toolbar',
  showLabel = false,
  className,
}: ThemeSwitcherProps) {
  const { t } = useTranslation();
  const { preference, setPreference } = useThemePreference();
  const isMenu = variant === 'menu';

  const buttons = THEME_OPTIONS.map((option) => {
    const pressed = preference === option.value;
    const label = t(option.labelKey);
    const stateProps = isMenu
      ? { role: 'menuitemradio' as const, 'aria-checked': pressed }
      : { 'aria-pressed': pressed };
    const base = isMenu
      ? 'inline-flex h-[30px] w-10 items-center justify-center outline-none focus-visible:bg-[var(--color-surface)]'
      : 'inline-flex h-[30px] w-8 items-center justify-center';
    const state = pressed
      ? 'bg-[var(--color-text)] text-[var(--color-bg)]'
      : isMenu
        ? 'bg-transparent text-[var(--color-neutral-700)]'
        : 'bg-transparent text-[var(--color-neutral-700)] transition-colors hover:text-[var(--color-text)]';
    return (
      <button
        key={option.value}
        type="button"
        data-testid={`${testIdPrefix}${option.testIdSuffix}`}
        aria-label={label}
        title={label}
        onClick={() => setPreference(option.value)}
        className={`${base} ${state}`}
        {...stateProps}
      >
        {option.icon}
      </button>
    );
  });

  const groupClass = showLabel ? 'flex items-center justify-between gap-2' : STRIP_CLASS;

  return (
    <div
      role="group"
      aria-label={t('nav.themeLabel')}
      data-testid={testIdPrefix}
      className={className ? `${groupClass} ${className}` : groupClass}
    >
      {showLabel ? (
        <>
          <span aria-hidden="true" className="text-sm text-[var(--color-text)]">
            {t('nav.themeLabel')}
          </span>
          <span className={STRIP_CLASS}>{buttons}</span>
        </>
      ) : (
        buttons
      )}
    </div>
  );
}
