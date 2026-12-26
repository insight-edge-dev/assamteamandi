import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.module';
import { ApiProblem } from '../common/api-problem';
import type {
  NotificationCategory,
  NotificationType,
  Prisma,
} from '../generated/prisma/client';

/*
 * S82 notification foundation. Database-backed and written inside the
 * transaction that causes it, so a rolled-back change never leaves a notice.
 * Text comes from the fixed templates below (plain text, no HTML) and never
 * carries passwords, codes, evidence or contact destinations.
 */

type Db = Prisma.TransactionClient | DatabaseService['client'];

/** Internal paths only: no scheme, host, query, fragment, `..` or `//`. */
const destinationPattern =
  /^\/(?:account|studio|companies|teas|learn|rates)(?:\/[A-Za-z0-9][A-Za-z0-9._~-]{0,119})*$/;

export function safeDestination(path: string | null | undefined) {
  if (!path) return null;
  return destinationPattern.test(path) && !path.includes('..') ? path : null;
}

/** Plain text, single line, bounded: template parameters only. */
const clean = (value: string, max = 120) =>
  value
    // eslint-disable-next-line no-control-regex -- strip control characters
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

type Params = {
  company?: string;
  product?: string;
  reason?: string;
  outcome?: 'approved' | 'rejected' | 'cancelled';
};
/**
 * Which email, if any, accompanies the in-app notice (S82 groundwork):
 * - 'security-notice': a fixed SecurityNotice sent after commit (live now);
 * - 'studio-decision': a review decision for business owners; the email is
 *   wired in S83 and delivered live from S86, so today it is in-app only;
 * - 'in-app-only': never emailed.
 * There is no promotional email: optional categories stay in-app.
 */
export type EmailPolicy = 'security-notice' | 'studio-decision' | 'in-app-only';
type Template = {
  category: NotificationCategory;
  email: EmailPolicy;
  title: (p: Params) => string;
  message: (p: Params) => string;
};

const companyName = (p: Params) => clean(p.company ?? 'your company');

export const notificationTemplates: Record<NotificationType, Template> = {
  ACCOUNT_VERIFIED: {
    category: 'ACCOUNT',
    email: 'in-app-only',
    title: () => 'Your account is verified',
    message: () =>
      'Your email and phone are confirmed. You can save suppliers and contact them directly.',
  },
  PASSWORD_CHANGED: {
    category: 'SECURITY',
    email: 'security-notice',
    title: () => 'Your password was changed',
    message: () =>
      'If you did not make this change, reset your password now and sign out other sessions.',
  },
  PHONE_CHANGED: {
    category: 'SECURITY',
    email: 'security-notice',
    title: () => 'Your phone number was changed',
    message: () =>
      'Your account now uses a newly verified phone number. If this was not you, reset your password.',
  },
  SESSIONS_REVOKED: {
    category: 'SECURITY',
    email: 'in-app-only',
    title: () => 'Sessions were signed out',
    message: () =>
      'One or more sessions on your account were signed out from your security settings.',
  },
  ACCOUNT_DELETION_REQUESTED: {
    category: 'SECURITY',
    email: 'security-notice',
    title: () => 'Account deletion requested',
    message: () =>
      'Your request to delete this account was recorded and access has ended.',
  },
  SUBMISSION_RECEIVED: {
    category: 'ACCOUNT',
    email: 'in-app-only',
    title: (p) => `${companyName(p)} was submitted for review`,
    message: () =>
      'An administrator will review it. Nothing is public until it is approved.',
  },
  PUBLICATION_APPROVED: {
    category: 'ACCOUNT',
    email: 'studio-decision',
    title: (p) => `${companyName(p)} was approved`,
    message: (p) =>
      p.product
        ? `${clean(p.product)} is now published on the Marketplace.`
        : 'The approved version is now published on the Marketplace.',
  },
  PUBLICATION_REJECTED: {
    category: 'ACCOUNT',
    email: 'studio-decision',
    title: (p) => `${companyName(p)}: submission not approved`,
    message: (p) =>
      p.reason
        ? `Reason given: ${clean(p.reason, 300)}`
        : 'Open Manufacturer Studio for the review outcome.',
  },
  CORRECTION_REQUESTED: {
    category: 'ACCOUNT',
    email: 'studio-decision',
    title: (p) => `${companyName(p)}: corrections requested`,
    message: (p) =>
      p.reason
        ? `Requested changes: ${clean(p.reason, 300)}`
        : 'Open Manufacturer Studio to see what needs to change.',
  },
  BUSINESS_VERIFICATION_UPDATED: {
    category: 'ACCOUNT',
    email: 'studio-decision',
    title: (p) => `${companyName(p)}: business verification updated`,
    message: () =>
      'Open Manufacturer Studio to see the current verification status.',
  },
  SUPPLIER_QUOTE_UNPUBLISHED: {
    category: 'ACCOUNT',
    email: 'studio-decision',
    title: (p) => `${companyName(p)}: a wholesale quote was taken down`,
    message: () =>
      'An administrator removed the quote from the public rate board. Open Manufacturer Studio to submit a corrected quote.',
  },
  EMAIL_CHANGED: {
    category: 'SECURITY',
    email: 'security-notice',
    title: () => 'Your sign-in email was changed',
    message: () =>
      'Your account now signs in with a newly confirmed email address. Other sessions were signed out.',
  },
  ACCOUNT_DELETION_UPDATED: {
    category: 'SECURITY',
    email: 'security-notice',
    title: (p) =>
      p.outcome === 'approved'
        ? 'Account deletion approved'
        : p.outcome === 'rejected'
          ? 'Account deletion not approved'
          : 'Account deletion cancelled',
    message: (p) =>
      p.outcome === 'approved'
        ? 'Your deletion request was approved and is waiting for processing.'
        : 'Your deletion request was closed and your account is open again.',
  },
  ORGANIZATION_STATUS_CHANGED: {
    category: 'ACCOUNT',
    email: 'studio-decision',
    title: (p) => `${companyName(p)}: listing status changed`,
    message: (p) =>
      p.reason
        ? `Reason given: ${clean(p.reason, 300)}`
        : 'Open Manufacturer Studio to see the current listing status.',
  },
};

export type NotifyInput = {
  recipientId: string;
  type: NotificationType;
  params?: Params;
  destination?: string;
  entity?: { type: string; id: string };
  /** Same key for the same recipient never creates a second notice. */
  dedupeKey?: string;
};

/**
 * Writes one notice. Optional categories honour the recipient's preferences;
 * security and account notices are always written. Returns whether a row was
 * created (false for a disabled category or a repeated dedupe key).
 */
export async function notify(db: Db, input: NotifyInput): Promise<boolean> {
  const template = notificationTemplates[input.type];
  const params = input.params ?? {};
  if (
    template.category === 'PRODUCT_UPDATES' ||
    template.category === 'EDUCATIONAL'
  ) {
    const preference = await db.notificationPreference.findUnique({
      where: { userId: input.recipientId },
    });
    const allowed =
      template.category === 'PRODUCT_UPDATES'
        ? preference?.productUpdates
        : preference?.educationalUpdates;
    if (!allowed) return false;
  }
  const created = await db.notification.createMany({
    data: [
      {
        recipientId: input.recipientId,
        type: input.type,
        category: template.category,
        title: clean(template.title(params), 140),
        message: clean(template.message(params), 600),
        destination: safeDestination(input.destination),
        entityType: input.entity?.type ?? null,
        entityId: input.entity?.id ?? null,
        dedupeKey: input.dedupeKey ?? null,
      },
    ],
    skipDuplicates: true,
  });
  return created.count === 1;
}

/** Notifies every current owner of an organization (manufacturer events). */
export async function notifyOrganizationOwners(
  db: Db,
  organizationId: string,
  input: Omit<NotifyInput, 'recipientId'>,
) {
  const owners = await db.organizationMembership.findMany({
    where: { organizationId, role: 'OWNER', user: { status: 'ACTIVE' } },
    select: { userId: true },
  });
  for (const { userId } of owners)
    await notify(db, { ...input, recipientId: userId });
}

const pageSize = 20;

@Injectable()
export class NotificationService {
  constructor(private readonly database: DatabaseService) {}

  async list(userId: string, page = 1, unreadOnly = false) {
    const where = {
      recipientId: userId,
      ...(unreadOnly ? { readAt: null } : {}),
    };
    const [items, total, unread] = await this.database.client.$transaction([
      this.database.client.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          type: true,
          category: true,
          title: true,
          message: true,
          destination: true,
          createdAt: true,
          readAt: true,
        },
      }),
      this.database.client.notification.count({ where }),
      this.database.client.notification.count({
        where: { recipientId: userId, readAt: null },
      }),
    ]);
    return {
      page,
      limit: pageSize,
      total,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      unread,
      items: items.map((item) => ({
        ...item,
        // Re-checked on the way out as well as on the way in.
        destination: safeDestination(item.destination),
        createdAt: item.createdAt.toISOString(),
        readAt: item.readAt?.toISOString() ?? null,
      })),
    };
  }

  async unreadCount(userId: string) {
    return {
      unread: await this.database.client.notification.count({
        where: { recipientId: userId, readAt: null },
      }),
    };
  }

  async markRead(userId: string, id: string) {
    // Scoped to the recipient: another account's id is indistinguishable
    // from a missing one.
    const owned = await this.database.client.notification.findFirst({
      where: { id, recipientId: userId },
      select: { id: true },
    });
    if (!owned) {
      throw new ApiProblem(
        'NOTIFICATION_NOT_FOUND',
        'This notification is unavailable.',
        404,
      );
    }
    // Idempotent: a notice already read keeps its first read time.
    await this.database.client.notification.updateMany({
      where: { id, recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    return this.unreadCount(userId);
  }

  async markAllRead(userId: string) {
    await this.database.client.notification.updateMany({
      where: { recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    return this.unreadCount(userId);
  }

  async preferences(userId: string) {
    const row = await this.database.client.notificationPreference.findUnique({
      where: { userId },
    });
    return {
      security: true as const,
      account: true as const,
      productUpdates: row?.productUpdates ?? false,
      educationalUpdates: row?.educationalUpdates ?? false,
    };
  }

  async savePreferences(
    userId: string,
    input: { productUpdates: boolean; educationalUpdates: boolean },
  ) {
    await this.database.client.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...input },
      update: input,
    });
    return this.preferences(userId);
  }
}
