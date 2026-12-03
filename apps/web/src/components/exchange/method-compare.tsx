'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import x from './exchange.module.css';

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
        <div className={x.compareArt} aria-hidden="true">
          {method.id === 'ctc' ? <RollerArt /> : <RollingTableArt />}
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

/** Two counter-rotating toothed rollers; leaf enters above, granules fall below. */
function RollerArt() {
  return (
    <svg viewBox="0 0 360 260">
      <g className={x.rollerA}>
        <circle cx="130" cy="110" r="58" fill="#183f35" />
        {Array.from({ length: 24 }, (_, i) => (
          <rect
            key={i}
            x="127"
            y="46"
            width="6"
            height="12"
            fill="#f0bd62"
            transform={`rotate(${i * 15} 130 110)`}
          />
        ))}
      </g>
      <g className={x.rollerB}>
        <circle cx="246" cy="110" r="58" fill="#183f35" />
        {Array.from({ length: 24 }, (_, i) => (
          <rect
            key={i}
            x="243"
            y="46"
            width="6"
            height="12"
            fill="#f0bd62"
            transform={`rotate(${i * 15 + 7.5} 246 110)`}
          />
        ))}
      </g>
      <path
        d="M150 18c14 10 30 14 38 30M176 10c10 14 20 22 12 36"
        stroke="#77a17a"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <g fill="#3a2416" className={x.granules}>
        {Array.from({ length: 22 }, (_, i) => (
          <circle
            key={i}
            cx={170 + ((i * 37) % 44)}
            cy={190 + ((i * 13) % 56)}
            r={3 + (i % 3)}
          />
        ))}
      </g>
    </svg>
  );
}

/** A rolling table pressing a leaf into a twisted strip. */
function RollingTableArt() {
  return (
    <svg viewBox="0 0 360 260">
      <ellipse
        cx="180"
        cy="196"
        rx="150"
        ry="34"
        fill="#e1ebdd"
        stroke="#183f35"
        strokeWidth="2"
      />
      <path
        d="M90 164a90 22 0 1 0 180 0"
        stroke="#f0bd62"
        strokeWidth="2"
        strokeDasharray="6 6"
        fill="none"
      />
      <path
        d="M262 152l9 11-13 3"
        stroke="#f0bd62"
        strokeWidth="2"
        fill="none"
      />
      <g className={x.rollingPress}>
        <ellipse cx="180" cy="120" rx="80" ry="22" fill="#183f35" />
        <rect x="100" y="84" width="160" height="36" fill="#183f35" />
        <ellipse cx="180" cy="84" rx="80" ry="22" fill="#2b5a4c" />
      </g>
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={i}
          d={`M${76 + i * 24} ${194 + (i % 2) * 8}q12 -16 22 -2t20 -4`}
          stroke={i % 4 === 0 ? '#c08a1e' : '#3a2416'}
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />
      ))}
    </svg>
  );
}
