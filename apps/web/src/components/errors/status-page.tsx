import type { ReactNode } from 'react';
import { photoCredits } from '../../lib/photo-credits';
import e from './status-page.module.css';

/**
 * Designed status page for 404, failure and access states. "marketplace"
 * pairs the message with a licensed estate photograph and a catalog search;
 * "studio" is quiet and operational, inside the Studio shell.
 */
export function StatusPage({
  area,
  code,
  title,
  children,
  actions,
  alert = false,
  search = false,
  reference,
}: {
  area: 'marketplace' | 'studio';
  code: string;
  title: string;
  children: ReactNode;
  actions: ReactNode;
  alert?: boolean;
  search?: boolean;
  reference?: string;
}) {
  const photo = photoCredits.lakhimpur;
  return (
    <section
      className={e.page}
      data-area={area}
      role={alert ? 'alert' : undefined}
      aria-labelledby="status-title"
    >
      <div className={e.copy}>
        <p className={e.code}>{code}</p>
        <h1 id="status-title" className={e.title}>
          {title}
        </h1>
        <div className={e.body}>{children}</div>
        <div className={e.actions}>{actions}</div>
        {search && (
          <form action="/teas" role="search" className={e.search}>
            <label htmlFor="status-q">Or search the catalog</label>
            <div>
              <input
                id="status-q"
                name="q"
                type="search"
                placeholder="Grade, tea or supplier"
                autoComplete="off"
              />
              <button type="submit">Search</button>
            </div>
          </form>
        )}
        {reference && (
          <p className={e.reference}>
            Reference <code>{reference}</code>
          </p>
        )}
      </div>
      {area === 'marketplace' && (
        <figure className={e.photo}>
          {/* eslint-disable-next-line @next/next/no-img-element -- licensed photograph */}
          <img
            src={photo.src}
            alt={photo.alt}
            width={1600}
            height={1067}
            loading="lazy"
            decoding="async"
          />
          <figcaption>
            {photo.title} · {photo.author} · {photo.license}
          </figcaption>
        </figure>
      )}
    </section>
  );
}
