'use client';

import { useState, type ReactNode } from 'react';
import type { DiscImage } from '@/lib/coin-sides';

export interface CoinDiscImageProps {
  image: DiscImage;
  /** Shown instead of the photo once it fails to load (the side's drawn face). */
  fallback: ReactNode;
  className?: string;
}

const HALF_CLASSES = { left: 'object-left', right: 'object-right' } as const;

/**
 * A coin photo cropped to its disc. A half of a combined (about 2:1) photo shows under
 * object-cover with object-left or object-right, so the square circle holds exactly that half.
 * A load failure swaps in the fallback for that URL only; it never changes the shown side,
 * the swap or the caption, and a new URL is tried again.
 */
export function CoinDiscImage({ image, fallback, className = '' }: CoinDiscImageProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (failedUrl === image.url) return <>{fallback}</>;

  const classes = [
    'size-full rounded-full object-cover',
    image.half ? HALF_CLASSES[image.half] : '',
    className,
  ]
    .filter((part) => part !== '')
    .join(' ');

  return (
    <img
      data-testid="placeholder-coin-image"
      data-half={image.half ?? undefined}
      src={image.url}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailedUrl(image.url)}
      className={classes}
    />
  );
}
