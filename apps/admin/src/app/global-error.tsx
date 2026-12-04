'use client';
import './globals.css';

// Replaces the root layout when it fails, so it brings its own document.
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-paper font-sans text-forest">
        <title>Admin error | Assam Tea Mandi</title>
        <main
          role="alert"
          aria-labelledby="ge-title"
          className="mx-auto grid min-h-dvh max-w-2xl content-center gap-4 px-5"
        >
          <p className="text-xs font-semibold uppercase tracking-[.18em]">
            Admin · site error
          </p>
          <h1 id="ge-title" className="text-3xl font-bold leading-tight">
            Admin didn’t load
          </h1>
          <p>Something failed before the console could open.</p>
          <p className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => retry()}
              className="min-h-12 rounded-[0.7rem] bg-forest px-5 font-semibold text-paper focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Try again
            </button>
          </p>
        </main>
      </body>
    </html>
  );
}
