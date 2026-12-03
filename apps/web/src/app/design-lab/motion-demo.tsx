'use client';

import { useState } from 'react';
import { ArrowRight } from '@phosphor-icons/react/ssr';
import x from '../../components/exchange/exchange.module.css';
import lab from './lab.module.css';

/** Replays the hero headline stagger and the mask reveal on demand. */
export function MotionDemo({ photo, alt }: { photo: string; alt: string }) {
  const [run, setRun] = useState(0);
  return (
    <div className={lab.motion}>
      <div className={lab.motionStage} key={run}>
        <p
          className={x.heroTitle}
          style={{ fontSize: 'clamp(2.25rem, 5vw, 4rem)' }}
        >
          <span className={x.line}>
            <span>Rooted in</span>
          </span>{' '}
          <span className={x.line}>
            <span>
              <em className={x.accent}>Assam.</em>
            </span>
          </span>{' '}
          <span className={x.line}>
            <span>Built for trade.</span>
          </span>
        </p>
        <div className={lab.maskDemo}>
          {/* eslint-disable-next-line @next/next/no-img-element -- local credited WebP */}
          <img src={photo} alt={alt} />
        </div>
      </div>
      <div className={lab.motionControls}>
        <button
          type="button"
          className={x.cta}
          onClick={() => setRun((n) => n + 1)}
        >
          <span>Replay entrance</span>
          <span className={x.ctaIcon} aria-hidden="true">
            <ArrowRight size={16} />
          </span>
        </button>
        <p>
          With reduced motion enabled in the operating system, everything
          appears at once and nothing moves.
        </p>
      </div>
    </div>
  );
}
