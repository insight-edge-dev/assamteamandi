import '@fontsource-variable/fraunces/opsz.css';
import { imageLabel, type ClassImage } from '../../lib/tea-imagery';
import p from './detail.module.css';

/**
 * A representative photograph or concept visual with one discreet label, so
 * neither reads as the supplier's own product. The alt text describes the
 * image; an optional short caption adds context where it helps.
 */
export function LeafImage({
  image,
  sizes,
  priority = false,
  caption,
  className,
}: {
  image: ClassImage;
  sizes: string;
  priority?: boolean;
  caption?: string;
  className?: string;
}) {
  return (
    <figure className={`${p.leaf} ${className ?? ''}`}>
      <div className={p.leafFrame}>
        {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static derivative */}
        <img
          src={image.src.small}
          srcSet={`${image.src.small} 560w, ${image.src.large} 960w`}
          sizes={sizes}
          width={960}
          height={720}
          alt={image.alt}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
        />
        <span
          className={p.leafTag}
          data-generated={image.generated || undefined}
        >
          {imageLabel(image)}
        </span>
      </div>
      {caption && <figcaption className={p.leafCaption}>{caption}</figcaption>}
    </figure>
  );
}

/** Small illustrated empty state used on detail pages. */
export function StateArt({
  name,
  title,
  children,
}: {
  name:
    | 'missing-supplier-photo'
    | 'no-current-rates'
    | 'no-published-articles'
    | 'no-matching-teas'
    | 'no-matching-suppliers'
    | 'page-not-found'
    | 'service-unavailable';
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={p.state}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static 320 px illustration */}
      <img
        src={`/images/s78/state/state-${name}-320.webp`}
        alt=""
        width={320}
        height={320}
        loading="lazy"
      />
      <div>
        <p className={p.stateTitle}>{title}</p>
        {children && <p className={p.stateText}>{children}</p>}
      </div>
    </div>
  );
}
