'use client';

import { useId } from 'react';
import type { ReactNode, Ref } from 'react';

// Shared list toolbar controls: the search field, filter chips and sort select first built for
// My sets (dashboard), reused by the checklists and public sets lists. The `md` size is the
// My sets look; `lg` is the 42px variant of the browse lists. Every testid comes in as a prop.

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

const FIELD_FOCUS = 'focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent-200';

export interface SearchFieldProps {
  /** Visually hidden label, tied to the input by id. */
  label: string;
  value: string;
  /** Receives event.target.value. */
  onChange: (value: string) => void;
  placeholder?: string;
  /** data-testid of the <input type="search">. */
  testId: string;
  inputRef?: Ref<HTMLInputElement>;
  /** md (default): h-10, border-neutral-400, no icon. lg: 42px, border-neutral-300, magnifier icon. */
  size?: 'md' | 'lg';
  /** Wrapper sizing (width / flex basis). */
  className?: string;
}

export function SearchField({
  label,
  value,
  onChange,
  placeholder,
  testId,
  inputRef,
  size = 'md',
  className,
}: SearchFieldProps) {
  const id = useId();
  const large = size === 'lg';
  const inputClass = large
    ? `h-[42px] w-full rounded-[var(--radius-md)] border border-neutral-300 bg-white pl-9 pr-3 text-sm text-text placeholder:text-neutral-600 ${FIELD_FOCUS}`
    : `h-10 w-full rounded-[var(--radius-md)] border border-neutral-400 bg-white px-3 text-sm text-text placeholder:text-neutral-600 ${FIELD_FOCUS}`;

  return (
    <div className={`relative ${className ?? ''}`.trim()}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {large && (
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-600"
        >
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 14 14" />
        </svg>
      )}
      <input
        ref={inputRef}
        id={id}
        data-testid={testId}
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      />
    </div>
  );
}

export interface FilterChipGroupProps {
  /** aria-label of the role="group". */
  label: string;
  testId: string;
  /** false (default): nowrap, phone overflow-x-auto. true: wraps on desktop, one scrolling row on phone. */
  wrap?: boolean;
  children: ReactNode;
}

export function FilterChipGroup({ label, testId, wrap = false, children }: FilterChipGroupProps) {
  const layout = wrap
    ? 'flex flex-wrap gap-2 max-[899px]:w-full max-[899px]:flex-nowrap max-[899px]:overflow-x-auto'
    : 'flex flex-nowrap gap-2 max-[899px]:w-full max-[899px]:overflow-x-auto';
  return (
    <div data-testid={testId} role="group" aria-label={label} className={layout}>
      {children}
    </div>
  );
}

export interface FilterChipProps {
  label: string;
  /** Rendered in its own mono span. */
  count: number;
  /** aria-pressed. */
  active: boolean;
  onClick: () => void;
  /** data-testid of the <button>. */
  testId: string;
  /** data-testid of the count <span>. */
  countTestId: string;
  buttonRef?: Ref<HTMLButtonElement>;
}

export function FilterChip({ label, count, active, onClick, testId, countTestId, buttonRef }: FilterChipProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      data-testid={testId}
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border px-[14px] text-[13px] font-medium ${FOCUS_RING} ${
        active
          ? 'border-accent-700 bg-accent-700 text-white'
          : 'border-neutral-400 bg-white text-text hover:border-accent'
      }`}
    >
      {label}
      <span data-testid={countTestId} className="font-mono lining-nums tabular-nums">
        {count}
      </span>
    </button>
  );
}

export interface SortSelectProps<T extends string> {
  /** Visible label text ("Sort"); the label wraps the <select>. */
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  /** Receives the option value. */
  onChange: (value: T) => void;
  /** data-testid of the <select>. */
  testId: string;
  /** md (default): h-9. lg: 42px tall, 170px wide. */
  size?: 'md' | 'lg';
  /** Label wrapper classes (e.g. ml-auto, phone right-align). */
  className?: string;
}

export function SortSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  testId,
  size = 'md',
  className,
}: SortSelectProps<T>) {
  const selectClass =
    size === 'lg'
      ? `h-[42px] w-[170px] rounded-[var(--radius-md)] border border-neutral-300 bg-white px-2 text-[13px] text-text ${FIELD_FOCUS}`
      : `h-9 rounded-[var(--radius-md)] border border-neutral-400 bg-white px-2 text-[13px] text-text ${FIELD_FOCUS}`;
  return (
    <label className={`flex items-center gap-2 text-[13px] text-neutral-800 ${className ?? ''}`.trim()}>
      {label}
      <select
        data-testid={testId}
        value={value}
        onChange={(event) => {
          const next = options.find((option) => option.value === event.target.value);
          if (next) onChange(next.value);
        }}
        className={selectClass}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
