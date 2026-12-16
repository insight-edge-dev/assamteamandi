import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { DatabaseService } from '../database/database.module';
import { ApiProblem } from '../common/api-problem';
import type { AuthRequest, Principal } from '../auth/auth.guards';
import { authConfig, authUnavailable } from '../auth/auth.config';
import { requireVerifiedIdentity } from '../auth/identity-policy';
import { TokenVault } from '../auth/token-vault';
import { contactDestination } from './destination-policy';
import type { CreateIntentDto } from './contact.dto';
import type { Prisma } from '../generated/prisma/client';
import { publicRateWhere } from '../rates/rate-policy';

const targetInclude = {
  organization: true,
  product: true,
  channel: true,
} as const;
type Intent = Prisma.ContactIntentGetPayload<{ include: typeof targetInclude }>;
const missing = () =>
  new ApiProblem(
    'CONTACT_INTENT_NOT_FOUND',
    'This contact selection is unavailable.',
    404,
  );
const unavailable = () =>
  new ApiProblem(
    'CONTACT_UNAVAILABLE',
    'This supplier is not available for contact.',
    409,
  );
function published(
  value: { status: string; publishedAt: Date | null },
  now = new Date(),
) {
  return (
    value.status === 'APPROVED' &&
    value.publishedAt !== null &&
    value.publishedAt <= now
  );
}
const hash = (value: string) =>
  createHash('sha256').update(value).digest('hex');

@Injectable()
export class ContactService {
  constructor(private readonly db: DatabaseService) {}
  async bindAuthenticated(req: AuthRequest, subject: string, issuer: string) {
    const flow = req.session?.flow;
    const ids = [
      ...new Set([...(flow?.intentIds ?? []), flow?.intentId ?? '']),
    ].filter(Boolean);
    if (!flow?.contactProof || !ids.length) return;
    // One atomic conditional update binds every selection made in this
    // browser (one per tab); a later account in this browser cannot take them.
    await this.db.client.contactIntent.updateMany({
      where: {
        id: { in: ids },
        ownerProofHash: hash(flow.contactProof),
        cancelledAt: null,
        expiresAt: { gt: new Date() },
        OR: [
          { ownerSubject: null },
          { ownerSubject: subject, ownerIssuer: issuer },
        ],
      },
      data: { ownerIssuer: issuer, ownerSubject: subject },
    });
    const kept = await this.db.client.contactIntent.findMany({
      where: { id: { in: ids }, ownerSubject: subject, ownerIssuer: issuer },
      select: { id: true },
    });
    const owned = new Set(kept.map((item) => item.id));
    flow.intentIds = ids.filter((id) => owned.has(id));
    if (!flow.intentId || !owned.has(flow.intentId)) delete flow.intentId;
  }
  async options(slug: string) {
    const org = await this.db.client.organization.findUnique({
      where: { slug },
      include: {
        contactChannels: {
          where: { isActive: true, status: 'APPROVED' },
          select: { kind: true },
        },
      },
    });
    if (!org || !published(org)) throw missing();
    return {
      channels: org.isDemo
        ? []
        : org.contactChannels.map((channel) => channel.kind),
    };
  }
  async create(req: AuthRequest, body: CreateIntentDto, native = false) {
    if (!native && !req.session) authUnavailable();
    const proof = native
      ? undefined
      : (req.session.flow?.contactProof ??
        randomBytes(32).toString('base64url'));
    const intent = await this.db.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE slug=${body.companySlug} FOR SHARE`;
      const org = await tx.organization.findUnique({
        where: { slug: body.companySlug },
        include: {
          contactChannels: {
            where: { kind: body.channel, isActive: true, status: 'APPROVED' },
          },
        },
      });
      const channel = org?.contactChannels[0];
      if (!org || org.isDemo || !published(org) || !channel)
        throw unavailable();
      const rate = body.rateId
        ? await tx.wholesaleRate.findFirst({
            where: {
              AND: [
                publicRateWhere(),
                { id: body.rateId, organizationId: org.id },
              ],
            },
            select: { id: true, productId: true, updatedAt: true },
          })
        : null;
      if (
        body.rateId &&
        (!rate || (body.productId && rate.productId !== body.productId))
      )
        throw unavailable();
      const productId = rate ? rate.productId : body.productId;
      const product = productId
        ? await tx.teaProduct.findUnique({
            where: {
              id_organizationId: { id: productId, organizationId: org.id },
            },
          })
        : null;
      if (productId && (!product || !published(product))) throw unavailable();
      return tx.contactIntent.create({
        data: {
          organizationId: org.id,
          productId: product?.id,
          ...(rate && {
            rateId: rate.id,
            rateUpdatedAt: rate.updatedAt,
            createdAt: new Date(),
          }),
          channelId: channel.id,
          channelUpdatedAt: channel.updatedAt,
          ownerProofHash: proof ? hash(proof) : null,
          ownerIssuer: native ? req.principal!.issuer : null,
          ownerSubject: native ? req.principal!.user.id : null,
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
        include: targetInclude,
      });
    });
    if (!native)
      req.session.flow = {
        ...req.session.flow,
        contactProof: proof,
        intentId: intent.id,
        intentIds: [
          ...(req.session.flow?.intentIds ?? []).filter(
            (id) => id !== intent.id,
          ),
          intent.id,
        ].slice(-10),
      };
    return this.summary(intent);
  }
  private owned(
    intent: Intent | null,
    req: AuthRequest,
    native: boolean,
  ): asserts intent is Intent {
    if (!intent) throw missing();
    if (native) {
      if (
        !req.principal ||
        intent.ownerIssuer !== req.principal.issuer ||
        intent.ownerSubject !== req.principal.user.id
      )
        throw missing();
    } else if (
      !req.session?.flow?.contactProof ||
      intent.ownerProofHash !== hash(req.session.flow.contactProof)
    )
      throw missing();
    if (
      req.principal &&
      intent.ownerSubject &&
      (intent.ownerSubject !== req.principal.user.id ||
        intent.ownerIssuer !== req.principal.issuer)
    )
      throw missing();
    if (intent.cancelledAt || intent.expiresAt <= new Date())
      throw new ApiProblem(
        'CONTACT_INTENT_EXPIRED',
        'This contact selection has expired.',
        410,
      );
    if (
      !published(intent.organization) ||
      intent.organization.isDemo ||
      (intent.product && !published(intent.product)) ||
      !intent.channel.isActive ||
      intent.channel.status !== 'APPROVED' ||
      intent.channel.updatedAt.getTime() !== intent.channelUpdatedAt.getTime()
    )
      throw unavailable();
  }
  private async checkRate(db: Prisma.TransactionClient, intent: Intent) {
    if (!intent.rateId) return;
    const rate =
      intent.rateUpdatedAt &&
      (await db.wholesaleRate.findFirst({
        where: {
          AND: [
            publicRateWhere(new Date(), intent.createdAt),
            {
              id: intent.rateId,
              organizationId: intent.organizationId,
              productId: intent.productId,
              updatedAt: intent.rateUpdatedAt,
            },
          ],
        },
        select: { id: true },
      }));
    if (!rate) throw unavailable();
  }

  private summary(intent: Intent) {
    return {
      id: intent.id,
      companyName: intent.organization.publicName,
      companySlug: intent.organization.slug,
      productTitle: intent.product?.title,
      productSlug: intent.product?.slug,
      rateId: intent.rateId ?? undefined,
      channel: intent.channel.kind,
      expiresAt: intent.expiresAt.toISOString(),
    };
  }
  async get(id: string, req: AuthRequest, native = false) {
    const intent = await this.db.client.contactIntent.findUnique({
      where: { id },
      include: targetInclude,
    });
    this.owned(intent, req, native);
    await this.checkRate(this.db.client, intent);
    return this.summary(intent);
  }
  async cancel(id: string, req: AuthRequest) {
    await this.get(id, req);
    await this.db.client.contactIntent.update({
      where: { id },
      data: { cancelledAt: new Date() },
    });
    const flow = req.session?.flow;
    if (flow?.intentId === id) delete flow.intentId;
    if (flow?.intentIds)
      flow.intentIds = flow.intentIds.filter((item) => item !== id);
    return { ok: true, message: 'Contact selection cancelled.' };
  }
  async claim(id: string, req: AuthRequest) {
    requireVerifiedIdentity(req.principal!.user);
    if (!req.principal!.account)
      throw new ApiProblem(
        'IDENTITY_RECONCILIATION_REQUIRED',
        'This account needs a secure identity review.',
        409,
      );
    return this.db.client.$transaction(async (tx) => {
      await this.lockIntentCompany(tx, id);
      await tx.$queryRaw`SELECT id FROM "ContactIntent" WHERE id=${id}::uuid FOR UPDATE`;
      const intent = await tx.contactIntent.findUnique({
        where: { id },
        include: targetInclude,
      });
      this.owned(intent, req, false);
      await this.checkRate(tx, intent);
      await tx.contactIntent.update({
        where: { id },
        data: {
          ownerIssuer: req.principal!.issuer,
          ownerSubject: req.principal!.user.id,
        },
      });
      return this.summary(intent);
    });
  }
  private async lockIntentCompany(tx: Prisma.TransactionClient, id: string) {
    // Match the lifecycle transaction's company-before-intents lock order.
    await tx.$queryRaw`
      SELECT o.id FROM "Organization" o JOIN "ContactIntent" i ON i."organizationId" = o.id
      WHERE i.id = ${id}::uuid FOR SHARE OF o
    `;
  }
  private ready(principal: Principal) {
    requireVerifiedIdentity(principal.user);
    if (!principal.account?.professionalProfile)
      throw new ApiProblem(
        'PROFESSIONAL_PROFILE_REQUIRED',
        'Complete your professional purpose before contacting a supplier.',
        403,
      );
    return principal.account;
  }
  async resolve(id: string, req: AuthRequest, native = false) {
    return this.db.client.$transaction(async (tx) => {
      await this.lockIntentCompany(tx, id);
      await tx.$queryRaw`SELECT id FROM "ContactIntent" WHERE id=${id}::uuid FOR UPDATE`;
      const intent = await tx.contactIntent.findUnique({
        where: { id },
        include: targetInclude,
      });
      this.owned(intent, req, native);
      if (
        intent.ownerIssuer !== req.principal!.issuer ||
        intent.ownerSubject !== req.principal!.user.id
      )
        throw missing();
      const actor = this.ready(req.principal!);
      const currentActor = await tx.appUser.findUnique({
        where: { id: actor.id },
        include: { professionalProfile: true },
      });
      if (
        !currentActor ||
        currentActor.status !== 'ACTIVE' ||
        !currentActor.professionalProfile
      )
        throw missing();
      if (intent.rateId)
        await tx.$queryRaw`SELECT id FROM "WholesaleRate" WHERE id=${intent.rateId}::uuid FOR SHARE`;
      await this.checkRate(tx, intent);
      const vault = new TokenVault(authConfig().encryptionKey);
      let raw: string;
      try {
        raw = vault.open(
          intent.channel.encryptedDestination,
          `contact:${intent.channel.id}`,
        );
      } catch {
        throw unavailable();
      }
      const selection = intent.rateId
        ? `wholesale rate${intent.product ? ` for ${intent.product.title}` : ''}`
        : (intent.product?.title ?? 'company');
      const context = `Hello ${intent.organization.publicName}, I found your ${selection} on Assam Tea Mandi and would like to discuss it.`;
      const destination = contactDestination(intent.channel.kind, raw, context);
      const event = await tx.cTAEvent.upsert({
        where: { intentId: id },
        create: { intentId: id, userId: actor.id },
        update: {},
      });
      return { destination, eventId: event.id };
    });
  }
}
