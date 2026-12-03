import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowLeft,
  Check,
  EyeSlash,
  EnvelopeSimple,
  HandTap,
  Key,
  ShieldCheck,
} from '@phosphor-icons/react/ssr';
import { photoCredits } from '../lib/photo-credits';
import ds from './ds/ds.module.css';
import styles from './ds/auth.module.css';

const setup = ['Your details', 'Email', 'Phone', 'Purpose'];
const photo = photoCredits.pluckers;

/** Side-panel copy: contact rules by default, recovery rules on recovery pages. */
const panels = {
  contact: {
    label: 'How contact works',
    title: 'Browse freely. Connect deliberately.',
    points: [
      [
        EyeSlash,
        'Your email and phone are never sent to suppliers automatically.',
      ],
      [
        HandTap,
        'Contact happens only when you choose a method and confirm it.',
      ],
      [
        ShieldCheck,
        'Confirmed email and phone keep supplier contact accountable.',
      ],
    ],
    note: 'Your email and phone stay private. Choosing a contact method never shares your account details automatically.',
  },
  recovery: {
    label: 'How recovery works',
    title: 'Recovery stays private.',
    points: [
      [
        EnvelopeSimple,
        'The same response is shown whether or not an account uses the email.',
      ],
      [
        Key,
        'Open the link from the recovery email you requested, then choose a new password.',
      ],
      [
        ShieldCheck,
        'Your buyer profile and confirmed details stay as they are.',
      ],
    ],
    note: 'The same response is shown whether or not an account uses the email you enter.',
  },
} as const;

/**
 * Shared layout for sign-in, registration, verification, recovery and the
 * contact continuation. Desktop pairs the form with one licensed photograph;
 * phones get the form alone.
 */
export function AccountShell({
  title,
  intro,
  step,
  panel = 'contact',
  children,
}: {
  title: string;
  intro: string;
  step?: number;
  panel?: keyof typeof panels;
  children: ReactNode;
}) {
  const side = panels[panel];
  return (
    <div className={ds.root}>
      <div className={`${ds.container} ${styles.page}`}>
        <Link href="/companies" className={styles.back}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to the marketplace
        </Link>
        <div className={styles.card}>
          <div className={styles.formSide}>
            {step && (
              <ol aria-label="Account setup" className={styles.steps}>
                {setup.map((label, index) => {
                  const position = index + 1;
                  const state =
                    position < step
                      ? 'done'
                      : position === step
                        ? 'current'
                        : 'todo';
                  return (
                    <li
                      key={label}
                      data-state={state}
                      aria-current={state === 'current' ? 'step' : undefined}
                    >
                      <span aria-hidden="true">
                        {state === 'done' ? (
                          <Check size={12} weight="bold" />
                        ) : (
                          position
                        )}
                      </span>
                      {label}
                      {state === 'done' && (
                        <span className="sr-only"> (complete)</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.intro}>{intro}</p>
            <div className={styles.body}>{children}</div>
          </div>
          <aside className={styles.photoSide} aria-label={side.label}>
            <Image
              src={photo.srcTall}
              alt=""
              fill
              sizes="(min-width: 64rem) 26rem, 0px"
              className={styles.photo}
              priority={false}
            />
            <div className={styles.photoCopy}>
              <p className={styles.photoTitle}>{side.title}</p>
              <ul>
                {side.points.map(([Icon, text]) => (
                  <li key={text}>
                    <Icon size={18} aria-hidden="true" />
                    {text}
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
        <p className={styles.mobileNote}>
          <EyeSlash size={16} aria-hidden="true" />
          {side.note}
        </p>
      </div>
    </div>
  );
}
