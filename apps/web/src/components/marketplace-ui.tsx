import type { ComponentProps } from 'react';

export const marketplaceContainer =
  'mx-auto w-full max-w-(--marketplace-width) px-(--marketplace-gutter)';
export const focusLight =
  'focus-visible:outline-3 focus-visible:outline-focus-light focus-visible:outline-offset-3';
export const focusDark =
  'focus-visible:outline-3 focus-visible:outline-focus-dark focus-visible:outline-offset-3';

export function MarketplaceButton({
  className = '',
  ...props
}: ComponentProps<'button'>) {
  return (
    <button
      {...props}
      className={`inline-flex min-h-13 items-center justify-center gap-3 rounded-control bg-ink px-5 py-3 text-sm leading-5 font-semibold text-surface motion-safe:transition-colors motion-safe:duration-100 enabled:hover:bg-ink/90 disabled:cursor-wait disabled:bg-muted-ink ${focusLight} ${className}`}
    />
  );
}

export function SearchField({
  id,
  label,
  ...props
}: Omit<ComponentProps<'input'>, 'id' | 'type' | 'className'> & {
  id: string;
  label: string;
}) {
  return (
    <label htmlFor={id} className="grid min-w-0 gap-2 text-sm font-semibold">
      {label}
      <span className="relative">
        <MarketplaceIcon
          name="search"
          className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted-ink"
        />
        <input
          {...props}
          id={id}
          type="search"
          className={`min-h-13 w-full min-w-0 scroll-mt-6 rounded-control border border-control-border bg-surface py-3 ps-11 pe-3 text-base leading-6 font-normal text-ink caret-ink placeholder:text-muted-ink ${focusLight}`}
        />
      </span>
    </label>
  );
}

const iconPaths = {
  search: 'm17 17 4 4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  menu: 'M4 8h16M4 16h16',
  close: 'm6 6 12 12M18 6 6 18',
  factory: 'M3 21h18V10l-6 3V9l-6 4V4H4v9H3zM7 17h2m3 0h2m3 0h2',
  leaf: 'M20 4c-8 0-14 4-14 10a5 5 0 0 0 5 5c6 0 10-6 9-15ZM4 21l9-9',
  packages: 'm3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4m-9 4v10m-4-16 9 4',
  globe:
    'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2c3 3 4 6 4 10s-1 7-4 10c-3-3-4-6-4-10s1-7 4-10Z',
};

export function MarketplaceIcon({
  name,
  className = '',
}: {
  name: keyof typeof iconPaths;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`size-4 shrink-0 ${className}`}
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}
