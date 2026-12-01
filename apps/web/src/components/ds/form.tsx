'use client';

import {
  forwardRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import {
  CheckCircle,
  ClockCountdown,
  Eye,
  EyeSlash,
  Info,
  WarningCircle,
  WifiSlash,
} from '@phosphor-icons/react/ssr';
import ds from './ds.module.css';
import styles from './form.module.css';

/** Label, control and optional hint, wired with htmlFor and aria-describedby. */
export function Field({
  label,
  name,
  hint,
  optional,
  children,
}: {
  label: string;
  name: string;
  hint?: ReactNode;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={name} className={ds.label}>
        {label}
        {optional && <span className={styles.optional}>Optional</span>}
      </label>
      {children}
      {hint && (
        <p id={`${name}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  );
}

export const TextInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function TextInput({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      {...props}
      className={`${ds.input} ${styles.control} ${className ?? ''}`}
    />
  );
});

/** Password input with a pressed-state visibility toggle. */
export function PasswordField({
  newPassword = false,
}: {
  newPassword?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Field
      label={newPassword ? 'Password · at least 12 characters' : 'Password'}
      name="password"
    >
      <div className={styles.password}>
        <TextInput
          id="password"
          name="password"
          type={visible ? 'text' : 'password'}
          required
          minLength={newPassword ? 12 : 1}
          maxLength={128}
          autoComplete={newPassword ? 'new-password' : 'current-password'}
          spellCheck={false}
        />
        <button
          type="button"
          aria-controls="password"
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
          className={styles.reveal}
        >
          {visible ? (
            <EyeSlash size={18} aria-hidden="true" />
          ) : (
            <Eye size={18} aria-hidden="true" />
          )}
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
    </Field>
  );
}

/**
 * One-time code input. A single field keeps platform autofill
 * (autocomplete="one-time-code") and paste reliable.
 */
export function CodeField({ hint }: { hint: string }) {
  return (
    <Field label="Six-digit confirmation code" name="code" hint={hint}>
      <TextInput
        id="code"
        name="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        pattern="[0-9]{6}"
        minLength={6}
        maxLength={6}
        aria-describedby="code-hint"
        className={styles.code}
        placeholder="••••••"
      />
    </Field>
  );
}

export type Tone = 'error' | 'warning' | 'info' | 'success' | 'offline';

const icons = {
  error: WarningCircle,
  warning: ClockCountdown,
  info: Info,
  success: CheckCircle,
  offline: WifiSlash,
};

/** Inline feedback. Errors use role="alert"; everything else is a polite status. */
export const Alert = forwardRef<
  HTMLDivElement,
  {
    tone: Tone;
    title: string;
    children?: ReactNode;
    actions?: ReactNode;
  }
>(function Alert({ tone, title, children, actions }, ref) {
  const Icon = icons[tone];
  const urgent = tone === 'error' || tone === 'warning' || tone === 'offline';
  return (
    <div
      ref={ref}
      role={urgent ? 'alert' : 'status'}
      tabIndex={urgent ? -1 : undefined}
      className={styles.alert}
      data-tone={tone}
    >
      <Icon
        size={20}
        weight={tone === 'success' ? 'fill' : 'regular'}
        aria-hidden="true"
      />
      <div>
        <p className={styles.alertTitle}>{title}</p>
        {children && <div className={styles.alertBody}>{children}</div>}
        {actions && <div className={styles.alertActions}>{actions}</div>}
      </div>
    </div>
  );
});

export function Spinner() {
  return <span className={styles.spinner} aria-hidden="true" />;
}
