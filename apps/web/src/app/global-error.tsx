'use client';
import '@fontsource-variable/outfit';
import '@fontsource-variable/dm-sans';
import e from '../components/errors/global-error.module.css';

// Replaces the root layout when it fails, so it brings its own document.
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body className={e.body}>
        <title>Something went wrong | Assam Tea Mandi</title>
        <main className={e.main} role="alert" aria-labelledby="ge-title">
          {/* eslint-disable-next-line @next/next/no-img-element -- official logo, unmodified */}
          <img
            src="/brand/assam-tea-mandi/horizontal.png"
            alt="Assam Tea Mandi"
            width={1353}
            height={402}
            className={e.logo}
          />
          <p className={e.code}>Site error</p>
          <h1 id="ge-title">Assam Tea Mandi didn’t load.</h1>
          <p>
            Something failed before the page could open. Try again in a moment.
          </p>
          <p className={e.actions}>
            <button type="button" onClick={() => retry()}>
              Try again
            </button>
            {/* A full reload is deliberate: the app shell itself failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/">Go to the home page</a>
          </p>
        </main>
      </body>
    </html>
  );
}
