'use client';

import Link from 'next/link';
import { useState } from 'react';
import s from './admin-proto.module.css';

export type QueueItem = {
  id: string;
  kind: 'Tea revision' | 'Profile revision' | 'Verification' | 'Media';
  subject: string;
  supplier: string;
  age: string;
  priority: 'Overdue' | 'Due today' | 'Normal';
  diff: { field: string; before: string; after: string }[];
  evidence: string | null;
  audit: { when: string; who: string; what: string }[];
};

type Mode = 'ok' | 'loading' | 'empty' | 'error';

/**
 * Admin review companion (synthetic). Queue with priority, side-by-side
 * revision diff, private evidence context, a decision form and the audit
 * trail. Decisions are never sent; the form says so instead of faking success.
 */
export function AdminProto({
  items,
  mode,
}: {
  items: QueueItem[];
  mode: Mode;
}) {
  const [kind, setKind] = useState<QueueItem['kind'] | 'All'>('All');
  const [selected, setSelected] = useState(items[0]?.id ?? null);
  const shown = kind === 'All' ? items : items.filter((i) => i.kind === kind);
  const item = items.find((i) => i.id === selected) ?? null;
  const kinds = ['All', ...new Set(items.map((i) => i.kind))] as const;

  return (
    <div className={s.shell}>
      <header className={s.top}>
        <Link href="/design-lab/s76" className={s.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element -- official logo, unmodified */}
          <img
            src="/brand/assam-tea-mandi/compact-horizontal.png"
            alt="Assam Tea Mandi"
            width={362}
            height={114}
          />
          <span>Admin · review</span>
        </Link>
        <nav aria-label="Preview state" className={s.modes}>
          {(
            [
              ['ok', 'Queue'],
              ['loading', 'Loading'],
              ['empty', 'Empty'],
              ['error', 'Failure'],
            ] as [Mode, string][]
          ).map(([m, label]) => (
            <Link
              key={m}
              href={m === 'ok' ? '?' : `?state=${m}`}
              aria-current={mode === m ? 'page' : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
      </header>
      <p className={s.banner}>
        Prototype with synthetic queue items. Supplier names are fictional demo
        records; no decision is sent and no evidence file is included.
      </p>

      <div className={s.main}>
        <section className={s.queue} aria-labelledby="q-title">
          <div className={s.queueHead}>
            <h1 id="q-title">Review queue</h1>
            {mode === 'ok' && (
              <span className={s.count}>{shown.length} waiting</span>
            )}
          </div>
          {mode === 'ok' && (
            <div className={s.kinds} role="group" aria-label="Item type">
              {kinds.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => setKind(k)}
                >
                  {k}
                </button>
              ))}
            </div>
          )}
          {mode === 'loading' ? (
            <ul className={s.items} aria-busy="true" aria-label="Loading queue">
              {[0, 1, 2, 3].map((i) => (
                <li key={i} className={s.skeleton} />
              ))}
            </ul>
          ) : mode === 'error' ? (
            <div className={s.fail} role="alert">
              <p className={s.failTitle}>The queue didn’t load</p>
              <p>
                The review service didn’t answer. No items are shown, so nothing
                can be approved from a stale list.
              </p>
              <a href="?state=error">Try again</a>
            </div>
          ) : mode === 'empty' || shown.length === 0 ? (
            <div className={s.emptyBox}>
              <p className={s.failTitle}>Queue is clear</p>
              <p>New submissions appear here, oldest first.</p>
            </div>
          ) : (
            <ul className={s.items}>
              {shown.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    className={s.item}
                    aria-current={selected === i.id || undefined}
                    onClick={() => setSelected(i.id)}
                  >
                    <span className={s.priority} data-p={i.priority}>
                      {i.priority}
                    </span>
                    <span className={s.itemSubject}>{i.subject}</span>
                    <span className={s.itemMeta}>
                      {i.kind} · {i.supplier} · {i.age}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={s.review} aria-label="Selected item">
          {mode !== 'ok' || !item ? (
            <div className={s.placeholder}>
              {mode === 'loading'
                ? 'Loading the selected submission…'
                : 'Select a submission to review it.'}
            </div>
          ) : (
            <Review key={item.id} item={item} />
          )}
        </section>
      </div>
    </div>
  );
}

function Review({ item }: { item: QueueItem }) {
  const [decision, setDecision] = useState<'approve' | 'changes' | 'reject'>(
    'approve',
  );
  const [note, setNote] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className={s.reviewInner}>
      <p className={s.kind}>
        {item.kind} · {item.supplier}
      </p>
      <h2 className={s.reviewTitle}>{item.subject}</h2>

      {item.diff.length > 0 && (
        <div className={s.diff}>
          <h3>Changes in this revision</h3>
          <table>
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Published</th>
                <th scope="col">Submitted</th>
              </tr>
            </thead>
            <tbody>
              {item.diff.map((d) => (
                <tr key={d.field}>
                  <th scope="row">{d.field}</th>
                  <td className={s.before}>
                    <del>{d.before}</del>
                  </td>
                  <td className={s.after}>
                    <ins>{d.after}</ins>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {item.evidence && (
        <div className={s.evidence}>
          <h3>Evidence</h3>
          <p>{item.evidence}</p>
          <p className={s.privateNote}>
            Held in private storage. Opens only in the admin evidence viewer,
            never on public pages or in logs.
          </p>
        </div>
      )}

      <form
        className={s.decide}
        onSubmit={(e) => {
          e.preventDefault();
          setResult(null);
          if (decision !== 'approve' && note.trim().length < 10) {
            setError(
              'Write a note of at least 10 characters for the supplier.',
            );
            return;
          }
          setError(null);
          setResult(
            'Prototype only: this decision was not sent. In Admin it is recorded with your name and the time.',
          );
        }}
      >
        <fieldset>
          <legend>Decision</legend>
          {(
            [
              ['approve', 'Approve and publish'],
              ['changes', 'Request changes'],
              ['reject', 'Reject'],
            ] as const
          ).map(([v, label]) => (
            <label key={v} className={s.choice}>
              <input
                type="radio"
                name="decision"
                value={v}
                checked={decision === v}
                onChange={() => setDecision(v)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <label htmlFor="note" className={s.noteLabel}>
          Note to supplier{' '}
          {decision === 'approve' ? '(optional)' : '(required)'}
        </label>
        <textarea
          id="note"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'note-error' : undefined}
        />
        {error && (
          <p id="note-error" className={s.fieldError}>
            {error}
          </p>
        )}
        <button type="submit" className={s.submit}>
          Record decision
        </button>
        <p role="status" className={s.result}>
          {result}
        </p>
      </form>

      <div className={s.audit}>
        <h3>Audit trail</h3>
        <ol>
          {item.audit.map((a, i) => (
            <li key={i}>
              <span className={s.when}>{a.when}</span>
              <span>
                <strong>{a.who}</strong> {a.what}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
