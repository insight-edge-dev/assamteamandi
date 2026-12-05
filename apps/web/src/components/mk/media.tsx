import '@fontsource-variable/fraunces/opsz.css';
import {
  imageDetail,
  imageLabel,
  type ClassImage,
} from '../../lib/tea-imagery';
import p from './detail.module.css';

/**
 * A category photograph or generated concept image with its visible label.
 * The label always says which it is, so neither reads as the supplier's own
 * product. `figcaption` holds the longer explanation for screen readers and
 * sighted users alike.
 */
export function LeafImage({
  image,
  sizes,
  priority = false,
  caption,
  className,
  notThisTea = false,
}: {
  image: ClassImage;
  sizes: string;
  priority?: boolean;
  caption?: string;
  className?: string;
  /** Adds "not this tea" to the visible tag (tea detail hero). */
  notThisTea?: boolean;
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
          {notThisTea && ' · not a photo of this tea'}
        </span>
      </div>
      <figcaption className={p.leafCaption} title={image.credit}>
        {caption ??
          (image.generated
            ? `${imageDetail(image)}. Generated illustrative image, not a photograph of this tea.`
            : `${imageDetail(image)}. Category photograph showing the kind of leaf, not this supplier’s lot.`)}
      </figcaption>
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
