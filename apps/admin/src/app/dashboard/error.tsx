'use client';
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-4xl px-5 py-12">
      <h1 className="font-display text-3xl">
        Operations are temporarily unavailable
      </h1>
      <p className="mt-3">
        Your access could not be checked. Please try again.
      </p>
      <button
        onClick={reset}
        className="mt-6 min-h-11 bg-forest px-5 text-paper focus-visible:outline-2 focus-visible:outline-clay"
      >
        Try again
      </button>
    </main>
  );
}
