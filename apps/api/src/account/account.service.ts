import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.module';
import { ApiProblem } from '../common/api-problem';

const pageSize = 20;
const unavailable = () =>
  new ApiProblem(
    'SAVE_TARGET_UNAVAILABLE',
    'This supplier or tea is not available.',
    404,
  );

/** Public visibility, the same rule the Marketplace pages use. */
const publicOrganization = (now: Date) => ({
  status: 'APPROVED' as const,
  publishedAt: { lte: now },
});
const publicProduct = (now: Date) => ({
  status: 'APPROVED' as const,
  publishedAt: { lte: now },
  organization: publicOrganization(now),
});

const page = (value: number | undefined) =>
  Number.isInteger(value) && value! > 0 && value! <= 500 ? value! : 1;

/**
 * Buyer-owned data for S82: saved suppliers and teas (discovery bookmarks, not
 * a cart) and the buyer's own contact clicks. Every query is scoped to the
 * signed-in account; anything no longer public is withheld or redacted.
 */
@Injectable()
export class AccountService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.client;
  }

  async saveSupplier(userId: string, slug: string) {
    const now = new Date();
    const org = await this.db.organization.findFirst({
      where: { slug, ...publicOrganization(now) },
      select: { id: true },
    });
    if (!org) throw unavailable();
    // Idempotent: a repeat or concurrent save leaves exactly one row.
    await this.db.savedSupplier.createMany({
      data: [{ userId, organizationId: org.id }],
      skipDuplicates: true,
    });
    return { saved: true };
  }

  async unsaveSupplier(userId: string, slug: string) {
    // Works even after the supplier stops being public.
    await this.db.savedSupplier.deleteMany({
      where: { userId, organization: { slug } },
    });
    return { saved: false };
  }

  async saveTea(userId: string, companySlug: string, teaSlug: string) {
    const now = new Date();
    const product = await this.db.teaProduct.findFirst({
      where: {
        slug: teaSlug,
        organization: { slug: companySlug, ...publicOrganization(now) },
        status: 'APPROVED',
        publishedAt: { lte: now },
      },
      select: { id: true },
    });
    if (!product) throw unavailable();
    await this.db.savedTeaProduct.createMany({
      data: [{ userId, productId: product.id }],
      skipDuplicates: true,
    });
    return { saved: true };
  }

  async unsaveTea(userId: string, companySlug: string, teaSlug: string) {
    await this.db.savedTeaProduct.deleteMany({
      where: {
        userId,
        product: { slug: teaSlug, organization: { slug: companySlug } },
      },
    });
    return { saved: false };
  }

  /** Which of the given public items this account has saved (for buttons). */
  async savedState(
    userId: string,
    suppliers: string[],
    teas: { company: string; tea: string }[],
  ) {
    const [orgs, products] = await Promise.all([
      suppliers.length
        ? this.db.savedSupplier.findMany({
            where: { userId, organization: { slug: { in: suppliers } } },
            select: { organization: { select: { slug: true } } },
          })
        : [],
      teas.length
        ? this.db.savedTeaProduct.findMany({
            where: {
              userId,
              OR: teas.map((item) => ({
                product: {
                  slug: item.tea,
                  organization: { slug: item.company },
                },
              })),
            },
            select: {
              product: {
                select: {
                  slug: true,
                  organization: { select: { slug: true } },
                },
              },
            },
          })
        : [],
    ]);
    return {
      suppliers: orgs.map((row) => row.organization.slug),
      teas: products.map((row) => ({
        company: row.product.organization.slug,
        tea: row.product.slug,
      })),
    };
  }

  async savedSuppliers(userId: string, requested?: number) {
    const current = page(requested);
    const now = new Date();
    const visible = { userId, organization: publicOrganization(now) };
    const [rows, total, hidden] = await this.db.$transaction([
      this.db.savedSupplier.findMany({
        where: visible,
        orderBy: [{ createdAt: 'desc' }, { organizationId: 'desc' }],
        skip: (current - 1) * pageSize,
        take: pageSize,
        select: {
          createdAt: true,
          organization: {
            select: {
              slug: true,
              publicName: true,
              isDemo: true,
              city: true,
              region: { select: { name: true } },
              verificationStatus: true,
              verificationExpiresAt: true,
            },
          },
        },
      }),
      this.db.savedSupplier.count({ where: visible }),
      this.db.savedSupplier.count({
        where: { userId, NOT: { organization: publicOrganization(now) } },
      }),
    ]);
    return {
      page: current,
      limit: pageSize,
      total,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      // Saved suppliers that are no longer public: a count only, no details.
      unavailable: hidden,
      items: rows.map((row) => ({
        slug: row.organization.slug,
        name: row.organization.publicName,
        demo: row.organization.isDemo,
        location:
          [row.organization.city, row.organization.region.name]
            .filter(Boolean)
            .join(', ') || null,
        verified:
          row.organization.verificationStatus === 'VERIFIED' &&
          (!row.organization.verificationExpiresAt ||
            row.organization.verificationExpiresAt > now),
        savedAt: row.createdAt.toISOString(),
      })),
    };
  }

  async savedTeas(userId: string, requested?: number) {
    const current = page(requested);
    const now = new Date();
    const visible = { userId, product: publicProduct(now) };
    const [rows, total, hidden] = await this.db.$transaction([
      this.db.savedTeaProduct.findMany({
        where: visible,
        orderBy: [{ createdAt: 'desc' }, { productId: 'desc' }],
        skip: (current - 1) * pageSize,
        take: pageSize,
        select: {
          createdAt: true,
          product: {
            select: {
              slug: true,
              title: true,
              teaType: { select: { name: true } },
              grade: { select: { name: true } },
              organization: { select: { slug: true, publicName: true } },
            },
          },
        },
      }),
      this.db.savedTeaProduct.count({ where: visible }),
      this.db.savedTeaProduct.count({
        where: { userId, NOT: { product: publicProduct(now) } },
      }),
    ]);
    return {
      page: current,
      limit: pageSize,
      total,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      unavailable: hidden,
      items: rows.map((row) => ({
        slug: row.product.slug,
        title: row.product.title,
        teaType: row.product.teaType.name,
        grade: row.product.grade?.name ?? null,
        companySlug: row.product.organization.slug,
        companyName: row.product.organization.publicName,
        savedAt: row.createdAt.toISOString(),
      })),
    };
  }

  /**
   * The buyer's own contact clicks. A click means the buyer opened a contact
   * option; it is not a message, enquiry or sale. Destinations are never
   * returned. Suppliers or teas no longer public are shown without names.
   */
  async contactActivity(userId: string, requested?: number) {
    const current = page(requested);
    const now = new Date();
    const where = { userId };
    const [rows, total, profile] = await this.db.$transaction([
      this.db.cTAEvent.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (current - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          createdAt: true,
          intent: {
            select: {
              rateId: true,
              channel: { select: { kind: true } },
              organization: {
                select: {
                  slug: true,
                  publicName: true,
                  status: true,
                  publishedAt: true,
                },
              },
              product: {
                select: {
                  slug: true,
                  title: true,
                  status: true,
                  publishedAt: true,
                },
              },
            },
          },
        },
      }),
      this.db.cTAEvent.count({ where }),
      this.db.professionalProfile.findUnique({
        where: { userId },
        select: { purpose: true },
      }),
    ]);
    const live = (value: { status: string; publishedAt: Date | null }) =>
      value.status === 'APPROVED' &&
      value.publishedAt !== null &&
      value.publishedAt <= now;
    return {
      page: current,
      limit: pageSize,
      total,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      // Purpose is collected once per account before the first contact; it is
      // not recorded per click.
      purpose: profile?.purpose ?? null,
      items: rows.map((row) => {
        const org = row.intent.organization;
        const orgLive = live(org);
        const product = row.intent.product;
        const productLive = orgLive && product !== null && live(product);
        return {
          id: row.id,
          createdAt: row.createdAt.toISOString(),
          channel: row.intent.channel.kind,
          fromRate: row.intent.rateId !== null,
          supplier: orgLive ? { slug: org.slug, name: org.publicName } : null,
          tea:
            product && productLive
              ? { slug: product.slug, title: product.title }
              : null,
          teaUnavailable: product !== null && !productLive,
        };
      }),
    };
  }

  async overview(userId: string) {
    const [suppliers, teas, activity, notifications, unread] =
      await Promise.all([
        this.savedSuppliers(userId),
        this.savedTeas(userId),
        this.contactActivity(userId),
        this.db.notification.findMany({
          where: { recipientId: userId },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 3,
          select: {
            id: true,
            type: true,
            title: true,
            createdAt: true,
            readAt: true,
          },
        }),
        this.db.notification.count({
          where: { recipientId: userId, readAt: null },
        }),
      ]);
    return {
      savedSuppliers: {
        total: suppliers.total,
        items: suppliers.items.slice(0, 3),
      },
      savedTeas: { total: teas.total, items: teas.items.slice(0, 3) },
      contactActivity: {
        total: activity.total,
        items: activity.items.slice(0, 3),
      },
      notifications: {
        unread,
        items: notifications.map((item) => ({
          ...item,
          createdAt: item.createdAt.toISOString(),
          readAt: item.readAt?.toISOString() ?? null,
        })),
      },
    };
  }
}
