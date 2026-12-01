'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="p-6">
      <p role="alert">Rate reviews could not be loaded.</p>
      <button className="min-h-11 underline" type="button" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
