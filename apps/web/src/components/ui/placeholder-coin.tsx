import { useId, type ReactNode } from 'react';
import { getDenominationNumeral, type CoinSide } from '@coin-collector/shared';
import { CoinDiscImage } from '@/components/ui/coin-disc-image';
import type { DiscImage } from '@/lib/coin-sides';

export type PlaceholderCoinSize = 28 | 40 | 72 | 96 | 180 | 260 | 'fluid' | 'card' | 'plate' | 'lightbox';
export type PlaceholderCoinTone = 'gold' | 'silver' | 'copper' | 'unknown';

export interface PlaceholderCoinProps {
  denomination: string;
  material: string | null;
  /** The face to draw. Default 'reverse' (the numeral), so decorative uses stay as they were. */
  side?: CoinSide;
  /** Obverse face: the year, the mint mark (omitted when empty) and the country on the rim. */
  year?: number;
  mintMark?: string;
  country?: string;
  size?: PlaceholderCoinSize;
  missing?: boolean;
  /** A photo (or one half of a combined photo) in the circle; the face is its load-failure fallback. */
  image?: DiscImage | null;
  /** Makes the disc an image with this name; without it the disc is aria-hidden. */
  alt?: string;
  className?: string;
}

// First matching group wins, so plated and alloy names beat their base metal
// ("Brass-plated steel" is gold, "Copper-plated steel" is copper, "Aluminium bronze" is gold).
const TONE_GROUPS: Array<[PlaceholderCoinTone, string[]]> = [
  ['gold', ['brass-plated', 'brass', 'aluminium bronze', 'aluminum bronze', 'nordic gold']],
  ['copper', ['copper-plated']],
  ['silver', ['cupronickel', 'nickel', 'steel', 'aluminium', 'aluminum', 'silver']],
  ['copper', ['copper', 'bronze']],
];

/** The metal colour of a coin's placeholder, from its catalog material. */
export function getCoinTone(material: string | null): PlaceholderCoinTone {
  if (material === null) return 'unknown';
  const text = material.toLowerCase();
  for (const [tone, words] of TONE_GROUPS) {
    if (words.some((word) => text.includes(word))) return tone;
  }
  return 'unknown';
}

const UNIT_MAX_LENGTH = 9;

/** The unit word under the numeral: "10 Hryvnias" -> "Hryvnias", cut to 9 characters. */
export function getDenominationUnit(denomination: string): string {
  const numeral = getDenominationNumeral(denomination);
  const index = denomination.indexOf(numeral);
  const withoutNumeral =
    index === -1 ? denomination : denomination.slice(0, index) + denomination.slice(index + numeral.length);
  return withoutNumeral.replace(/\s+/g, ' ').trim().slice(0, UNIT_MAX_LENGTH);
}

const TONE_CLASSES: Record<PlaceholderCoinTone, string> = {
  gold: 'bg-gold-1 border-gold-2',
  silver: 'bg-silver-1 border-silver-2',
  copper: 'bg-copper-1 border-copper-2',
  unknown: 'bg-neutral-200 border-neutral-400',
};

const SIZE_CLASSES: Record<PlaceholderCoinSize, string> = {
  28: 'size-[28px] text-[28px]',
  40: 'size-[40px] text-[40px]',
  72: 'size-[72px] text-[72px]',
  96: 'size-[96px] text-[96px]',
  180: 'size-[180px] text-[180px]',
  260: 'size-[260px] text-[260px]',
  // The parent must be a @container (e.g. CoinCard's well).
  fluid: 'size-[54cqw] text-[54cqw]',
  // One disc of a CoinPair: card wells and the coin page plate. The parent must be a @container.
  card: 'size-[50cqw] text-[50cqw]',
  plate: 'size-[62cqw] text-[62cqw]',
  // The lightbox stage: the parent must be a @container box.
  lightbox: 'size-[100cqw] text-[100cqw]',
};

// Sizes whose obverse carries the country on the upper rim.
const RIM_SIZES: ReadonlySet<PlaceholderCoinSize> = new Set<PlaceholderCoinSize>([180, 260, 'plate', 'lightbox']);

const DISC_CLASSES =
  'relative flex flex-none flex-col items-center justify-center rounded-full border-[0.045em] leading-none text-neutral-900 ' +
  'shadow-[inset_0_-0.035em_0_color-mix(in_srgb,var(--color-bar)_10%,transparent),inset_0_0.03em_0_color-mix(in_srgb,var(--color-on-bar)_45%,transparent)] ' +
  'motion-safe:transition motion-safe:duration-200';

/**
 * A drawn coin side: a metal-toned disc. The reverse shows the denomination's numeral (and unit
 * from 72px up); the obverse shows the year, the mint mark in a box (from 72px up) and the
 * country on the upper rim (from 180px up). With an image, the photo fills the same circle and the
 * drawn face is its fallback. Decorative unless it gets an alt.
 */
export function PlaceholderCoin({
  denomination,
  material,
  side = 'reverse',
  year,
  mintMark = '',
  country = '',
  size = 96,
  missing = false,
  image = null,
  alt,
  className = '',
}: PlaceholderCoinProps) {
  const rimId = useId();
  const tone = getCoinTone(material);
  const small = size === 28 || size === 40;
  const showUnit = !small;
  const showRing = size !== 28;

  const classes = [DISC_CLASSES, TONE_CLASSES[tone], SIZE_CLASSES[size], missing ? 'grayscale opacity-50' : '', className]
    .filter((part) => part !== '')
    .join(' ');

  let face: ReactNode;
  if (side === 'obverse') {
    const mark = mintMark.trim();
    const showMintMark = !small && mark !== '';
    const showRim = RIM_SIZES.has(size) && country.trim() !== '';
    const yearSize = size === 28 ? 'text-[max(9px,0.25em)]' : size === 40 ? 'text-[0.28em]' : 'text-[0.25em]';
    face = (
      <>
        {showRing && (
          <span
            className={`pointer-events-none absolute inset-[0.075em] rounded-full border-dotted border-neutral-900/30 ${size === 40 ? 'border' : 'border-2'}`}
          />
        )}
        {showRim && (
          <svg
            data-testid="placeholder-coin-rim"
            viewBox="0 0 100 100"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 size-full"
          >
            <path id={rimId} d="M 15,50 A 35,35 0 0 1 85,50" fill="none" />
            <text textAnchor="middle" className="fill-neutral-900/80 font-body text-[8px] font-semibold uppercase tracking-[0.14em]">
              <textPath href={`#${rimId}`} startOffset="50%">
                {country}
              </textPath>
            </text>
          </svg>
        )}
        <span
          data-testid="placeholder-coin-year"
          className={`relative font-mono font-medium tabular-nums tracking-[-0.01em] ${yearSize}`}
        >
          {year}
        </span>
        {showMintMark && (
          <span
            data-testid="placeholder-coin-mint-mark"
            className="relative mt-[0.06em] rounded-[2px] border border-neutral-900/50 px-[0.04em] py-[0.01em] font-mono text-[max(9px,0.09em)] font-medium leading-none text-neutral-900/80"
          >
            {mark}
          </span>
        )}
      </>
    );
  } else {
    face = (
      <>
        {showRing && (
          <span className="pointer-events-none absolute inset-[0.075em] rounded-full border border-neutral-900/20" />
        )}
        <span
          data-testid="placeholder-coin-numeral"
          className={`relative font-body font-semibold tracking-[-0.01em] ${small ? 'text-[0.4em]' : 'text-[0.34em]'}`}
        >
          {getDenominationNumeral(denomination)}
        </span>
        {showUnit && (
          <span
            data-testid="placeholder-coin-unit"
            className="relative mt-[0.14em] text-[max(9px,0.085em)] font-semibold uppercase tracking-[0.12em] text-neutral-900/80"
          >
            {getDenominationUnit(denomination)}
          </span>
        )}
      </>
    );
  }

  return (
    <span
      data-testid="placeholder-coin"
      {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
      data-side={side}
      data-tone={tone}
      data-size={String(size)}
      data-missing={missing ? 'true' : 'false'}
      className={classes}
    >
      {image ? <CoinDiscImage image={image} fallback={face} /> : face}
    </span>
  );
}
