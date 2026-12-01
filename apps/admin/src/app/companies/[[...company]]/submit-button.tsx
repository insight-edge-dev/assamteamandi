'use client';

import { useFormStatus } from 'react-dom';

export function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      className="min-h-11 bg-forest px-4 text-sm text-paper"
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? 'Saving decision…' : label}
    </button>
  );
}
