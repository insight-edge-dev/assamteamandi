'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="space-y-3 p-6">
      <p role="alert">Reference rates could not be loaded.</p>
      <button className="min-h-11 underline" type="button" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
