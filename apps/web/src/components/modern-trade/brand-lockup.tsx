import Image from 'next/image';
import styles from './modern-trade.module.css';

const directory = '/brand/assam-tea-mandi';
const name = 'Assam Tea Mandi';

export function OfficialNavigationLogo() {
  return (
    <picture className={styles.navigationLogo}>
      <source
        media="(min-width: 48rem)"
        srcSet={`${directory}/horizontal.png`}
        width={1353}
        height={402}
      />
      <Image
        src={`${directory}/compact-horizontal.png`}
        width={362}
        height={114}
        alt={name}
        unoptimized
        loading="eager"
      />
    </picture>
  );
}

const dimensions = {
  stacked: [288, 235],
  emblem: [272, 237],
  reverse: [404, 214],
} as const;

export function OfficialBrandLogo({
  variant,
  className,
  decorative = false,
}: {
  variant: keyof typeof dimensions;
  className?: string | undefined;
  decorative?: boolean;
}) {
  const [width, height] = dimensions[variant];
  return (
    <Image
      src={`${directory}/${variant}.png`}
      width={width}
      height={height}
      alt={decorative ? '' : name}
      className={className}
      unoptimized
    />
  );
}
