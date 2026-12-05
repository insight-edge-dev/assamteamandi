'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, Plus, X } from '@phosphor-icons/react';
import m from './market.module.css';

// S78 quick compare for the tea catalog. A progressive enhancement: the
// toggles and tray render only after hydration, so the server-rendered
// catalog is complete without JavaScript. The selection is kept in
// sessionStorage so it survives filtering and paging in the same tab.
// Nothing is sent anywhere; there are no prices to compare (none are
// published on catalog cards).

export type CompareTea = {
  id: string;
  title: string;
  href: string;
  supplier: string;
  type: string;
  process: string | null;
  grade: string | null;
  origin: string;
};

const KEY = 'atm.compare.v1';
const MAX = 3;
const listeners = new Set<() => void>();
let cache: CompareTea[] | null = null;
const EMPTY: CompareTea[] = [];

function read(): CompareTea[] {
  if (cache) return cache;
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as unknown;
    cache = Array.isArray(raw) ? (raw as CompareTea[]).slice(0, MAX) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: CompareTea[]) {
  cache = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage can be unavailable (private mode); the selection still works in memory.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function useSelection() {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

function useMounted() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

export function CompareToggle({ tea }: { tea: CompareTea }) {
  const mounted = useMounted();
  const selection = useSelection();
  if (!mounted) return <span className={m.compareSlot} />;
  const on = selection.some((t) => t.id === tea.id);
  const full = !on && selection.length >= MAX;
  return (
    <button
      type="button"
      className={m.compareToggle}
      aria-pressed={on}
      disabled={full}
      title={full ? `Compare up to ${MAX} teas` : undefined}
      onClick={() =>
        write(
          on ? selection.filter((t) => t.id !== tea.id) : [...selection, tea],
        )
      }
    >
      {on ? (
        <Check size={14} aria-hidden="true" />
      ) : (
        <Plus size={14} aria-hidden="true" />
      )}
      Compare
      <span className="sr-only"> {tea.title}</span>
    </button>
  );
}

const rows: { label: string; get: (t: CompareTea) => string | null }[] = [
  { label: 'Tea type', get: (t) => t.type },
  { label: 'Processing', get: (t) => t.process },
  { label: 'Grade', get: (t) => t.grade },
  { label: 'Origin', get: (t) => t.origin },
  { label: 'Supplier', get: (t) => t.supplier },
];

export function CompareTray() {
  const mounted = useMounted();
  const selection = useSelection();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  // The dialog closes itself when the selection is cleared.
  const showing = open && selection.length > 0;

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (showing && !d.open) d.showModal();
    if (!showing && d.open) d.close();
  }, [showing]);

  if (!mounted || selection.length === 0) return null;
  return (
    <>
      <div className={m.tray} role="region" aria-label="Compare teas">
        <p className={m.trayText}>
          <strong>{selection.length}</strong> of {MAX} selected
          <span className={m.trayNames}>
            {selection.map((t) => t.title).join(' · ')}
          </span>
        </p>
        <div className={m.trayActions}>
          <button
            type="button"
            className={m.btnQuietDark}
            onClick={() => write([])}
          >
            Clear
          </button>
          <button
            type="button"
            className={m.btnBrass}
            disabled={selection.length < 2}
            onClick={() => setOpen(true)}
          >
            {selection.length < 2 ? 'Pick one more' : 'Compare'}
          </button>
        </div>
      </div>
      <dialog
        ref={dialog}
        className={m.compareDialog}
        aria-labelledby="compare-title"
        onClose={() => setOpen(false)}
      >
        <div className={m.compareHead}>
          <h2 id="compare-title">Compare teas</h2>
          <button
            type="button"
            className={m.iconBtn}
            onClick={() => setOpen(false)}
            aria-label="Close comparison"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <p className={m.compareNote}>
          From each supplier&apos;s published listing. Prices are not shown on
          the catalog; ask suppliers directly.
        </p>
        <div className={m.compareScroll}>
          <table className={m.compareTable}>
            <thead>
              <tr>
                <td />
                {selection.map((t) => (
                  <th key={t.id} scope="col">
                    <Link href={t.href}>{t.title}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const values = selection.map((t) => row.get(t) ?? 'Not stated');
                const same = values.every((v) => v === values[0]);
                return (
                  <tr key={row.label} data-same={same ? '' : undefined}>
                    <th scope="row">{row.label}</th>
                    {values.map((v, i) => (
                      <td key={selection[i]!.id}>{v}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={m.compareLegend}>Rows that differ are highlighted.</p>
      </dialog>
    </>
  );
}
