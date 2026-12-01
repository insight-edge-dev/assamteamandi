import Image from 'next/image';
import type { PublicMedia } from '../lib/api';

export function PublicMediaGallery({ media }: { media: PublicMedia[] }) {
  const images = media.filter((asset) => asset.mimeType.startsWith('image/'));
  if (!images.length)
    return (
      <p className="rounded-sm border border-forest/20 bg-sage px-5 py-6 text-sm">
        Photography has not been supplied for this listing.
      </p>
    );
  return (
    <div className="grid max-w-4xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {images.map((asset) => (
        <figure
          key={asset.id}
          className="flex flex-col items-start gap-4 rounded-sm border border-forest/20 p-4"
        >
          <Image
            src={asset.url}
            alt={asset.altText}
            width={asset.width ?? 240}
            height={asset.height ?? 240}
            unoptimized
            className="size-32 max-w-full rounded-sm bg-sage object-contain"
          />
          <figcaption className="text-sm leading-relaxed">
            {asset.altText}
            {asset.credit && (
              <span className="mt-2 block text-xs">{asset.credit}</span>
            )}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
