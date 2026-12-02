import {
  CheckCircle,
  Circle,
  ClockCountdown,
  PencilSimpleLine,
  Prohibit,
  SealCheck,
  XCircle,
} from '@phosphor-icons/react/ssr';
import styles from './status.module.css';

/**
 * One badge vocabulary for publication, review, media, rate and verification
 * states. Publication approval and business verification are different facts
 * and are always shown as two separate badges.
 */
type Tone =
  | 'draft'
  | 'pending'
  | 'changes'
  | 'approved'
  | 'verified'
  | 'blocked'
  | 'inactive';

const map: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: 'Draft', tone: 'draft' },
  IN_REVIEW: { label: 'In review', tone: 'pending' },
  CHANGES_REQUESTED: { label: 'Changes requested', tone: 'changes' },
  APPROVED: { label: 'Approved', tone: 'approved' },
  REJECTED: { label: 'Rejected', tone: 'blocked' },
  SUSPENDED: { label: 'Suspended', tone: 'blocked' },
  ARCHIVED: { label: 'Archived', tone: 'inactive' },
  RETIRED: { label: 'Retired', tone: 'inactive' },
  EXPIRED: { label: 'Expired', tone: 'inactive' },
  VERIFIED: { label: 'Business verified', tone: 'verified' },
  UNVERIFIED: { label: 'Not verified', tone: 'inactive' },
  REVOKED: { label: 'Verification revoked', tone: 'blocked' },
};

const icons = {
  draft: Circle,
  pending: ClockCountdown,
  changes: PencilSimpleLine,
  approved: CheckCircle,
  verified: SealCheck,
  blocked: XCircle,
  inactive: Prohibit,
};

export function statusLabel(status: string) {
  return map[status]?.label ?? status.toLowerCase().replace(/_/g, ' ');
}

export function StatusBadge({
  status,
  label,
  prefix,
}: {
  status: string;
  /** Overrides the default label, for example "Publication approved". */
  label?: string;
  /** Visually hidden context such as "Publication:" for screen readers. */
  prefix?: string;
}) {
  const entry = map[status] ?? {
    label: statusLabel(status),
    tone: 'draft' as Tone,
  };
  const Icon = icons[entry.tone];
  return (
    <span className={styles.badge} data-tone={entry.tone}>
      <Icon
        size={14}
        weight={
          entry.tone === 'verified' || entry.tone === 'approved'
            ? 'fill'
            : 'bold'
        }
        aria-hidden="true"
      />
      {prefix && <span className="sr-only">{prefix} </span>}
      {label ?? entry.label}
    </span>
  );
}
