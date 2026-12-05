'use client';

import { COIN_SIDES, type CatalogCoin, type CoinSide } from '@coin-collector/shared';
import { CoinDisc } from '@/components/ui/coin-disc';

export interface CoinPairProps {
  coin: CatalogCoin;
  front: CoinSide;
  size: 'card' | 'plate';
  /** Ring colour of the front disc: the owned container colour, or the neutral one. */
  owned: boolean;
  /** Fades the pair as one layer (each disc greyed, the root at half opacity). */
  missing?: boolean;
  /** Absent: no swap button. */
  onSwap?: () => void;
  /** aria-label and title of the swap button: the side the swap brings forward. */
  swapLabel?: string;
  /** Coin page: each disc becomes role="img" with its side's alt. Absent: the discs are aria-hidden. */
  discAlts?: Record<CoinSide, string>;
}

// d is the disc diameter (50cqw on a card, 62cqw on the plate). The pair is 1.2d wide and d high;
// the back disc starts 0.2d right of the front one.
const GEOMETRY = {
  card: {
    root: 'w-[60cqw] h-[50cqw]',
    disc: 'size-[50cqw]',
    back: 'left-[10cqw]',
  },
  plate: {
    root: 'w-[74.4cqw] h-[62cqw]',
    disc: 'size-[62cqw]',
    back: 'left-[12.4cqw]',
  },
} as const;

/**
 * A coin's two sides as a pair: the front disc whole, the back disc peeking 20% out on the
 * right. The discs are keyed by side, so a swap slides them past each other and keeps each
 * disc's photo state. The swap is one overlay button beside the discs (not around them, so
 * coin-page discs keep their role="img"), whose hit area is the two circles only.
 */
export function CoinPair({
  coin,
  front,
  size,
  owned,
  missing = false,
  onSwap,
  swapLabel,
  discAlts,
}: CoinPairProps) {
  const geometry = GEOMETRY[size];
  const ring = owned ? 'ring-accent-200' : 'ring-neutral-200';

  return (
    <div
      data-testid="coin-pair"
      data-front={front}
      data-missing={missing ? 'true' : 'false'}
      data-size={size}
      className={`relative flex-none ${geometry.root} ${missing ? 'opacity-50' : ''}`.trimEnd()}
    >
      {COIN_SIDES.map((side) => {
        const isFront = side === front;
        const alt = discAlts?.[side];
        const classes = [
          'pointer-events-none absolute top-0 flex rounded-full',
          'motion-safe:transition-[left,transform] motion-safe:duration-200',
          isFront ? `left-0 z-[2] ring-3 ${ring}` : `${geometry.back} z-[1]`,
          missing ? 'grayscale' : '',
        ]
          .filter((part) => part !== '')
          .join(' ');
        return (
          <span
            key={side}
            data-testid={isFront ? 'coin-pair-front' : 'coin-pair-back'}
            data-side={side}
            {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
            className={classes}
          >
            <CoinDisc coin={coin} side={side} size={size} />
          </span>
        );
      })}
      {onSwap && (
        <button
          type="button"
          data-testid="coin-pair-swap"
          aria-label={swapLabel}
          title={swapLabel}
          onClick={onSwap}
          className="group/swap pointer-events-none absolute inset-0 z-[3] cursor-pointer rounded-full focus-visible:outline-none"
        >
          <span
            className={`pointer-events-auto absolute left-0 top-0 rounded-full ${geometry.disc} group-focus-visible/swap:outline-2 group-focus-visible/swap:outline-offset-2 group-focus-visible/swap:outline-accent-700`}
          />
          <span
            className={`pointer-events-auto absolute top-0 rounded-full ${geometry.disc} ${geometry.back}`}
          />
        </button>
      )}
    </div>
  );
}
