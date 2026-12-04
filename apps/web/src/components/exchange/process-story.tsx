'use client';

import { useState, type KeyboardEvent } from 'react';
import x from './exchange.module.css';
import { ProcessArt, type ArtKey } from './process-art';

export type StoryStep = {
  id: string;
  title: string;
  text: string;
  art: ArtKey;
  /** A documented photograph of the same step, where a licensed one exists. */
  photo?: {
    src: string;
    alt: string;
    credit: string;
    place: string;
    href: string;
  };
};

/**
 * Bush-to-bag process (S75.1). Replaces the S75 sticky scroll story, whose
 * 52vh steps left long blank columns and could show one step's image beside
 * another step's text.
 *
 * - Every step's text is always in the page (works without JavaScript).
 * - Wide screens: the step list sits beside one large figure. Choosing a step
 *   (click, or arrow keys within the list) swaps the figure; the figure's
 *   illustration and optional photograph always belong to the chosen step.
 * - Narrow screens: each step carries its own illustration inline, so a
 *   step can never be read beside the wrong picture and nothing scrolls
 *   sideways.
 */
export function ProcessStory({ steps }: { steps: StoryStep[] }) {
  const [active, setActive] = useState(0);
  const step = steps[active]!;
  const choose = (i: number) => {
    setActive(i);
    document.getElementById(`story-step-${steps[i]!.id}`)?.focus();
  };
  const onKey = (event: KeyboardEvent) => {
    const keys: Record<string, number> = {
      ArrowDown: Math.min(active + 1, steps.length - 1),
      ArrowRight: Math.min(active + 1, steps.length - 1),
      ArrowUp: Math.max(active - 1, 0),
      ArrowLeft: Math.max(active - 1, 0),
      Home: 0,
      End: steps.length - 1,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    choose(keys[event.key]!);
  };
  return (
    <div className={x.story}>
      {/* Phones show the stepper from the first paint (no layout change at
          hydration). Without JavaScript the stepper cannot work, so this
          restores the full illustrated list instead. */}
      <noscript>
        <style>
          {
            '@media (max-width: 63.99rem){[data-story-stepper],[data-story-figure]{display:none!important}[data-story-list]{display:grid!important}}'
          }
        </style>
      </noscript>
      <figure className={x.storyFigure} aria-live="polite" data-story-figure="">
        <div className={x.storyCanvas}>
          {steps.map((s, i) => (
            <div
              key={s.id}
              className={x.storyFrame}
              data-on={i === active ? 'true' : undefined}
              data-play={i === active ? 'true' : undefined}
              aria-hidden={i === active ? undefined : true}
            >
              <ProcessArt art={s.art} decorative={i !== active} />
            </div>
          ))}
          {step.photo && (
            <a
              className={x.storyPhoto}
              href={step.photo.href}
              key={step.id}
              aria-label={`Photograph: ${step.photo.alt}. ${step.photo.place}. Source and licence on Wikimedia Commons`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local, pre-sized WebP, lazy */}
              <img
                src={step.photo.src}
                alt=""
                loading="lazy"
                decoding="async"
              />
              <span>Photograph</span>
            </a>
          )}
        </div>
        <figcaption className={x.storyCaption}>
          <span>
            Step {active + 1} of {steps.length}: {step.title}. Illustration.
          </span>
          {step.photo && (
            <span>
              Photograph: {step.photo.credit} · {step.photo.place}
            </span>
          )}
        </figcaption>
      </figure>
      <div className={x.storyStepper} data-story-stepper="">
        <div className={x.storyPicker} role="group" aria-label="Choose a step">
          {steps.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={i === active}
              aria-label={`Step ${i + 1}: ${s.title}`}
              onClick={() => setActive(i)}
            >
              {String(i + 1).padStart(2, '0')}
            </button>
          ))}
        </div>
        <p className={x.storyCount}>
          Step {active + 1} of {steps.length}
        </p>
        <h3 className={x.storyTitle}>{step.title}</h3>
        <p className={x.storyText}>{step.text}</p>
        {/* Always present, so keyboard focus is never lost when the last
            step is reached; there it returns to the first step. */}
        <button
          type="button"
          className={x.storyNext}
          onClick={() => setActive((active + 1) % steps.length)}
        >
          {active < steps.length - 1
            ? `Next: ${steps[active + 1]!.title}`
            : `Back to step 1: ${steps[0]!.title}`}
          <span aria-hidden="true"> →</span>
        </button>
      </div>
      <ol
        className={x.storySteps}
        data-story-list=""
        aria-label="How black tea is made, in six steps"
        onKeyDown={onKey}
      >
        {steps.map((s, i) => (
          <li
            key={s.id}
            className={x.storyStep}
            data-on={i === active ? 'true' : undefined}
          >
            <div className={x.storyInline} aria-hidden="true">
              <ProcessArt art={s.art} decorative />
            </div>
            <div className={x.storyBody}>
              <button
                type="button"
                id={`story-step-${s.id}`}
                className={x.storyButton}
                onClick={() => setActive(i)}
                tabIndex={i === active ? 0 : -1}
                aria-pressed={i === active}
              >
                <span className={x.storyNumber} aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className={x.storyTitle}>{s.title}</span>
              </button>
              <p>{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
