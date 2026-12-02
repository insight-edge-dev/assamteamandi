'use client';

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { ImageBroken, Warning } from '@phosphor-icons/react';
import styles from './queue.module.css';

type Destructive = Record<
  string,
  { title: string; body: string; confirm: string }
>;

/**
 * A server-action form that asks for explicit confirmation in a modal dialog
 * before destructive decisions (reject, revoke, archive). Non-destructive
 * decisions submit directly. The native <dialog> traps focus, closes on
 * Escape, and focus returns to the button that opened it.
 */
export function DecisionForm({
  action,
  destructive,
  className,
  children,
}: {
  action: (formData: FormData) => void | Promise<void>;
  destructive: Destructive;
  className?: string;
  children: ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmed = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  const submitter = useRef<HTMLButtonElement | null>(null);
  const [pending, setPending] = useState<keyof Destructive | null>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (confirmed.current) {
      confirmed.current = false;
      return;
    }
    const native = event.nativeEvent as SubmitEvent;
    const button =
      native.submitter instanceof HTMLButtonElement ? native.submitter : null;
    const select = event.currentTarget.elements.namedItem('decision');
    const decision =
      button?.name === 'decision'
        ? button.value
        : select instanceof HTMLSelectElement
          ? select.value
          : '';
    if (!Object.hasOwn(destructive, decision)) return;
    event.preventDefault();
    submitter.current = button;
    opener.current = (button ?? document.activeElement) as HTMLElement | null;
    setPending(decision);
    dialogRef.current?.showModal();
  }

  function close() {
    dialogRef.current?.close();
  }

  function confirm() {
    confirmed.current = true;
    dialogRef.current?.close();
    formRef.current?.requestSubmit(submitter.current ?? undefined);
  }

  const copy = pending ? destructive[pending] : null;
  return (
    <form
      ref={formRef}
      action={action}
      onSubmit={onSubmit}
      className={className}
    >
      {children}
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby="decision-dialog-title"
        aria-describedby="decision-dialog-body"
        onClose={() => {
          setPending(null);
          if (!confirmed.current) opener.current?.focus();
        }}
      >
        <div className={styles.dialogIcon} aria-hidden="true">
          <Warning size={22} />
        </div>
        <h2 id="decision-dialog-title" className={styles.dialogTitle}>
          {copy?.title}
        </h2>
        <p id="decision-dialog-body" className={styles.dialogBody}>
          {copy?.body}
        </p>
        <div className={styles.dialogActions}>
          <button
            type="button"
            className={styles.secondaryAction}
            onClick={close}
            autoFocus
          >
            Cancel
          </button>
          <button
            type="button"
            className={styles.dangerSolid}
            onClick={confirm}
          >
            {copy?.confirm}
          </button>
        </div>
      </dialog>
    </form>
  );
}

/**
 * Owner-route preview through the Admin's authenticated proxy. If the proxy
 * cannot safely serve the file (storage or scanner unavailable), a clear
 * unavailable state replaces the image; nothing falls back to a public URL.
 */
export function ProtectedPreview({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // The request may fail before hydration attaches onError.
    const node = image.current;
    if (node?.complete && node.naturalWidth === 0) setFailed(true);
  }, []);
  if (failed)
    return (
      <div className={styles.previewUnavailable} role="note">
        <ImageBroken size={22} aria-hidden="true" />
        <span>
          Preview unavailable. The file could not be retrieved and checked
          safely right now.
        </span>
      </div>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- authenticated private proxy route
    <img
      ref={image}
      src={src}
      alt={alt}
      className={styles.previewImage}
      onError={() => setFailed(true)}
    />
  );
}
