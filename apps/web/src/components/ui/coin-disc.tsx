import type { CatalogCoin, CoinSide } from '@coin-collector/shared';
import { PlaceholderCoin, type PlaceholderCoinSize } from '@/components/ui/placeholder-coin';
import { coinCountryDisplayName } from '@/lib/catalog-seo';
import { getDiscImage } from '@/lib/coin-sides';

export interface CoinDiscProps {
  coin: CatalogCoin;
  side: CoinSide;
  size?: PlaceholderCoinSize;
  missing?: boolean;
  alt?: string;
  className?: string;
}

/**
 * One side of a coin as a disc: that side's photo (or its half of a combined photo), else the
 * side's placeholder face, which is also the photo's load-failure fallback.
 */
export function CoinDisc({ coin, side, size, missing, alt, className }: CoinDiscProps) {
  return (
    <PlaceholderCoin
      side={side}
      denomination={coin.denomination}
      material={coin.material}
      year={coin.year}
      mintMark={coin.mintMark}
      country={coinCountryDisplayName(coin.country)}
      image={getDiscImage(coin, side)}
      size={size}
      missing={missing}
      alt={alt}
      className={className}
    />
  );
}
