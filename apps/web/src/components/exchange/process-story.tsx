'use client';

import { useEffect, useRef, useState } from 'react';
import x from './exchange.module.css';

export type StoryStep = {
  id: string;
  title: string;
  text: string;
  photo?: {
    src: string;
    alt: string;
    credit: string;
    place: string;
    href: string;
  };
  /** Shown when no licensed photograph of the step exists. */
  art?: 'oxidise';
};

/**
 * Bush-to-bag scroll story. On wide screens the media column is sticky and
 * crossfades (opacity only) to the step being read; on phones every step
 * carries its own image inline. With reduced motion the crossfade is instant.
 */
export function ProcessStory({ steps }: { steps: StoryStep[] }) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLLIElement | null)[]>([]);
  useEffect(() => {
    // Without IntersectionObserver the first step stays active and every
    // step still shows its own inline image on narrow screens.
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting)
            setActive(Number((entry.target as HTMLElement).dataset.index));
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    refs.current.forEach((node) => node && io.observe(node));
    return () => io.disconnect();
  }, []);
  return (
    <div className={x.story}>
      <div className={x.storyStage} aria-hidden="true">
        {steps.map((step, i) => (
          <div
            key={step.id}
            className={x.storyFrame}
            data-on={i === active ? 'true' : undefined}
          >
            <StepMedia step={step} />
          </div>
        ))}
        <ol className={x.storyTicks}>
          {steps.map((step, i) => (
            <li key={step.id} data-on={i <= active ? 'true' : undefined} />
          ))}
        </ol>
      </div>
      <p className={x.storyHint} id="story-hint">
        Swipe or scroll sideways through the six steps.
      </p>
      <ol
        className={x.storySteps}
        tabIndex={0}
        aria-label="How black tea is made, in six steps"
        aria-describedby="story-hint"
      >
        {steps.map((step, i) => (
          <li
            key={step.id}
            ref={(node) => {
              refs.current[i] = node;
            }}
            data-index={i}
            data-on={i === active ? 'true' : undefined}
            className={x.storyStep}
          >
            <div className={x.storyInline}>
              <StepMedia step={step} />
            </div>
            <span className={x.storyNumber} aria-hidden="true">
              {String(i + 1).padStart(2, '0')}
            </span>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
            {step.photo && (
              <p className={x.credit}>
                Photo: <a href={step.photo.href}>{step.photo.credit}</a> ·{' '}
                {step.photo.place}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function StepMedia({ step }: { step: StoryStep }) {
  if (step.photo)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- local, pre-sized WebP; lazy by default
      <img
        src={step.photo.src}
        alt={step.photo.alt}
        loading="lazy"
        decoding="async"
      />
    );
  return <OxidiseArt />;
}

/** Original illustration: leaf colour shifting from green to copper over time. */
function OxidiseArt() {
  const stops = [
    '#6f8f4e',
    '#7f8a45',
    '#93803c',
    '#a06d34',
    '#9a5a2c',
    '#7c4322',
  ];
  return (
    <svg
      viewBox="0 0 480 360"
      role="img"
      aria-label="Illustration: rolled leaf darkening as it oxidises"
    >
      <rect width="480" height="360" fill="#efe9d8" />
      {stops.map((c, i) => (
        <g
          key={c}
          transform={`translate(${44 + i * 70} ${150 + (i % 2) * 22})`}
        >
          <path d="M0 40C6 6 40 -6 52 10 40 34 20 52 0 40Z" fill={c} />
          <path
            d="M2 38C18 28 34 16 48 10"
            stroke="#efe9d8"
            strokeOpacity="0.6"
            fill="none"
          />
        </g>
      ))}
      <path d="M44 268H436" stroke="#1d2421" strokeOpacity="0.5" />
      <path
        d="M426 262l10 6-10 6"
        stroke="#1d2421"
        strokeOpacity="0.5"
        fill="none"
      />
      <text x="44" y="292" fontSize="13" fill="#1d2421" fontFamily="system-ui">
        Time on the oxidation floor
      </text>
      <text
        x="44"
        y="330"
        fontSize="11"
        letterSpacing="1.4"
        fill="#1d2421"
        opacity="0.75"
        fontFamily="system-ui"
      >
        ILLUSTRATION
      </text>
    </svg>
  );
}
