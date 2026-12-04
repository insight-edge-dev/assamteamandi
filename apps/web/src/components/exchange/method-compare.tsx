'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import x from './exchange.module.css';
import { MethodArt } from './process-art';

type Method = {
  id: 'ctc' | 'orthodox';
  name: string;
  line: string;
  steps: string[];
  result: string;
  count?: number;
  href: string;
};

/**
 * Accessible tabs (WAI-ARIA tab pattern, arrow keys and Home/End) comparing
 * how CTC and orthodox black teas are made. Copy is limited to statements
 * checked against public references (see docs/84).
 */
export function MethodCompare({
  counts,
}: {
  counts: Partial<Record<'ctc' | 'orthodox', number>>;
}) {
  const methods: Method[] = [
    {
      id: 'ctc',
      name: 'CTC',
      line: 'Crush, tear, curl',
      steps: [
        'Withered leaf passes through cylindrical rollers set with sharp teeth.',
        'The rollers crush, tear and curl the leaf into small, hard pellets.',
        'The pellets are oxidised, dried and sorted by size into grades.',
      ],
      result:
        'Even granules that give a quick, dark brew and suit tea bags. The first CTC machine went into service in Assam in 1930.',
      count: counts.ctc,
      href: '/teas?processing=ctc',
    },
    {
      id: 'orthodox',
      name: 'Orthodox',
      line: 'Rolled leaf',
      steps: [
        'Withered leaf is rolled, by hand or by machine, into wrinkled strips.',
        'The rolled leaf is then left to oxidise.',
        'The leaf is dried and sorted into whole-leaf, broken, fannings and dust grades.',
      ],
      result:
        'Whole and broken leaf grades that look distinct from one another, from long twisted strips to smaller broken pieces.',
      count: counts.orthodox,
      href: '/teas?processing=orthodox',
    },
  ];
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (event: KeyboardEvent) => {
    const keys: Record<string, number> = {
      ArrowRight: (active + 1) % methods.length,
      ArrowLeft: (active - 1 + methods.length) % methods.length,
      Home: 0,
      End: methods.length - 1,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const next = keys[event.key]!;
    setActive(next);
    tabs.current[next]?.focus();
  };
  const method = methods[active]!;
  return (
    <div className={x.compare}>
      <div
        role="tablist"
        aria-label="Black tea processing methods"
        className={x.compareTabs}
        onKeyDown={onKey}
      >
        {methods.map((m, i) => (
          <button
            key={m.id}
            ref={(node) => {
              tabs.current[i] = node;
            }}
            role="tab"
            type="button"
            id={`method-tab-${m.id}`}
            aria-selected={i === active}
            aria-controls={`method-panel-${m.id}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
          >
            <span>{m.name}</span>
            <small>{m.line}</small>
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`method-panel-${method.id}`}
        aria-labelledby={`method-tab-${method.id}`}
        className={x.comparePanel}
        key={method.id}
        tabIndex={0}
      >
        <div className={x.compareArt} aria-hidden="true" data-play="true">
          <MethodArt method={method.id} />
        </div>
        <div className={x.compareText}>
          <ol>
            {method.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <p className={x.compareResult}>{method.result}</p>
          {method.count !== undefined && (
            <a href={method.href} className={x.textLink}>
              {method.count} catalog{' '}
              {method.count === 1 ? 'listing uses' : 'listings use'}{' '}
              {method.name}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
