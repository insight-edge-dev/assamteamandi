'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="space-y-3 p-6">
      <p role="alert">Company management could not be loaded.</p>
      <button type="button" className="min-h-11 underline" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
