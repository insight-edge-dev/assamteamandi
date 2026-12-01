import { Injectable } from '@nestjs/common';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import { Prisma, type KnowledgeRevision } from '../generated/prisma/client';
import {
  KnowledgeTermKind,
  type KnowledgeCreateDto,
  type KnowledgeDecisionDto,
  type KnowledgeDraftDto,
  type KnowledgeEditDto,
  type KnowledgeQueryDto,
  type KnowledgeTermEditDto,
  type KnowledgeTermInputDto,
  type KnowledgeVersionDto,
} from './knowledge.dto';

const pageSize = 20;
const revisionInclude = {
  category: true,
  tags: { include: { tag: true }, orderBy: { tag: { name: 'asc' } } },
} as const;
const articleInclude = {
  current: { include: revisionInclude },
  published: { include: revisionInclude },
} as const;
type Revision = Prisma.KnowledgeRevisionGetPayload<{
  include: typeof revisionInclude;
}>;
type Article = Prisma.KnowledgeArticleGetPayload<{
  include: typeof articleInclude;
}>;
const notFound = () =>
  new ApiProblem(
    'KNOWLEDGE_NOT_FOUND',
    'The editorial record was not found.',
    404,
  );
const conflict = () =>
  new ApiProblem(
    'KNOWLEDGE_CONFLICT',
    'This article changed. Reload it before trying again.',
    409,
  );
const unavailableTerm = () =>
  new ApiProblem(
    'KNOWLEDGE_TAXONOMY_INACTIVE',
    'Choose an active category and active tags.',
    422,
  );

function plain(text: string) {
  if (text.includes('\0') || /<\s*[!?/a-z]/i.test(text)) {
    throw new ApiProblem(
      'KNOWLEDGE_UNSAFE_CONTENT',
      'Use plain text in editorial content.',
      422,
    );
  }
  return text;
}

function sourceUrl(value: string) {
  try {
    if (
      !/^https?:\/\//i.test(value) ||
      value.includes('\\') ||
      value.includes('\0')
    )
      throw new Error();
    const url = new URL(value);
    if (url.username || url.password || url.href.length > 1000)
      throw new Error();
    return url.href;
  } catch {
    throw new ApiProblem(
      'KNOWLEDGE_SOURCE_URL',
      'Use a valid HTTP or HTTPS source URL without credentials.',
      422,
    );
  }
}

function term(row: {
  id: string;
  slug: string;
  name: string;
  active: boolean;
}) {
  const { id, slug, name, active } = row;
  return { id, slug, name, active };
}

function event(row: KnowledgeRevision) {
  return {
    version: row.version,
    status: row.status,
    authorId: row.authorId,
    submittedById: row.submittedById,
    reviewerId: row.reviewerId,
    submittedAt: row.submittedAt,
    reviewedAt: row.reviewedAt,
    reason: row.reason,
  };
}

function revision(row: Revision) {
  return {
    ...event(row),
    title: row.title,
    summary: row.summary,
    category: term(row.category),
    tags: row.tags.map(({ tag }) => term(tag)),
    coverId: row.coverId,
    blocks: row.blocks,
    sources: row.sources,
  };
}

function item(article: Article) {
  const current = article.current!;
  return {
    id: article.id,
    slug: article.slug,
    title: current.title,
    category: term(current.category),
    status: article.archivedAt
      ? 'ARCHIVED'
      : current.status === 'APPROVED'
        ? 'PUBLISHED'
        : current.status,
    publishedVersion: article.publishedVersion,
    publishedAt: article.publishedAt,
    lastReviewedAt: article.lastReviewedAt,
    createdAt: article.createdAt,
    updatedAt: article.updatedAt,
  };
}

// S5 can project only the approved relation of records matching this predicate.
export const publicKnowledgeWhere = {
  archivedAt: null,
  publishedAt: { not: null },
  published: { is: { status: 'APPROVED' } },
} satisfies Prisma.KnowledgeArticleWhereInput;

@Injectable()
export class KnowledgeService {
  constructor(private readonly db: DatabaseService) {}

  private async write<T>(
    actor: string,
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    try {
      return await this.db.client.$transaction(
        async (tx) => {
          const grants = await tx.$queryRaw<{ userId: string }[]>`
          SELECT a."userId" FROM "AdminAccess" a JOIN "AppUser" u ON u.id = a."userId"
          WHERE a."userId" = ${actor}::uuid AND a."revokedAt" IS NULL AND u.status = 'ACTIVE'
          FOR SHARE OF a, u
        `;
          if (!grants.length)
            throw new ApiProblem(
              'ADMIN_ACCESS_DENIED',
              'Administrator access is required.',
              403,
            );
          return operation(tx);
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002' && error.message.includes('slug')) {
          throw new ApiProblem(
            'KNOWLEDGE_DUPLICATE_SLUG',
            'That slug is already in use.',
            409,
          );
        }
        if (error.code === 'P2025') throw notFound();
        if (['P2002', 'P2034'].includes(error.code)) throw conflict();
      }
      throw error;
    }
  }

  terms(kind: KnowledgeTermKind) {
    const orderBy = [{ name: 'asc' }, { slug: 'asc' }] as const;
    const db = this.db.client;
    return (
      kind === KnowledgeTermKind.Categories
        ? db.knowledgeCategory.findMany({ orderBy: [...orderBy] })
        : db.knowledgeTag.findMany({ orderBy: [...orderBy] })
    ).then((rows) => rows.map(term));
  }

  createTerm(
    actor: string,
    kind: KnowledgeTermKind,
    input: KnowledgeTermInputDto,
  ) {
    const data = { slug: input.slug, name: plain(input.name) };
    return this.write(actor, async (tx) =>
      term(
        kind === KnowledgeTermKind.Categories
          ? await tx.knowledgeCategory.create({ data })
          : await tx.knowledgeTag.create({ data }),
      ),
    );
  }

  editTerm(
    actor: string,
    kind: KnowledgeTermKind,
    id: string,
    input: KnowledgeTermEditDto,
  ) {
    const data = { name: plain(input.name), active: input.active };
    return this.write(actor, async (tx) =>
      term(
        kind === KnowledgeTermKind.Categories
          ? await tx.knowledgeCategory.update({ where: { id }, data })
          : await tx.knowledgeTag.update({ where: { id }, data }),
      ),
    );
  }

  list({ q, page, categoryId, status }: KnowledgeQueryDto) {
    const where: Prisma.KnowledgeArticleWhereInput = {
      ...(status === 'ARCHIVED'
        ? { archivedAt: { not: null } }
        : status
          ? { archivedAt: null }
          : {}),
      current: {
        is: {
          ...(categoryId && { categoryId }),
          ...(status &&
            status !== 'ARCHIVED' && {
              status: status === 'PUBLISHED' ? 'APPROVED' : status,
            }),
          ...(q && {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { article: { slug: { contains: q, mode: 'insensitive' } } },
            ],
          }),
        },
      },
    };
    return this.db.client.$transaction(
      async (tx) => {
        const [rows, total] = await Promise.all([
          tx.knowledgeArticle.findMany({
            where,
            include: articleInclude,
            orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          tx.knowledgeArticle.count({ where }),
        ]);
        return { items: rows.map(item), total, page };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  private async find(tx: Prisma.TransactionClient, id: string) {
    const article = await tx.knowledgeArticle.findUnique({
      where: { id },
      include: articleInclude,
    });
    if (!article?.current) throw notFound();
    return { ...article, current: article.current };
  }

  detail(id: string, actor: string, version?: number) {
    return this.db.client.$transaction(
      async (tx) => {
        const article = await this.find(tx, id);
        const history = await tx.knowledgeRevision.findMany({
          where: { articleId: id },
          orderBy: { version: 'desc' },
        });
        const selected =
          version === undefined
            ? article.current
            : await tx.knowledgeRevision.findUnique({
                where: { articleId_version: { articleId: id, version } },
                include: revisionInclude,
              });
        if (!selected) throw notFound();
        return {
          ...item(article),
          lockVersion: article.lockVersion,
          current: revision(selected),
          published: article.published ? revision(article.published) : null,
          history: history.map(event),
          archivedAt: article.archivedAt,
          archivedById: article.archivedById,
          canApprove:
            !article.archivedAt &&
            selected.version === article.currentVersion &&
            selected.status === 'IN_REVIEW' &&
            selected.submittedById !== actor &&
            !selected.contributorIds.includes(actor),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  private async choices(
    tx: Prisma.TransactionClient,
    categoryId: string,
    tagIds: string[],
    coverId: string | null,
  ) {
    const category = await tx.knowledgeCategory.count({
      where: { id: categoryId, active: true },
    });
    const tags = await tx.knowledgeTag.count({
      where: { id: { in: tagIds }, active: true },
    });
    if (!category || tags !== tagIds.length) throw unavailableTerm();
    if (
      coverId &&
      !(await tx.mediaAsset.count({
        where: {
          id: coverId,
          status: 'APPROVED',
          visibility: 'PUBLIC',
          mimeType: {
            in: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
          },
          organization: {
            isDemo: false,
            status: 'APPROVED',
            publishedAt: { lte: new Date() },
          },
        },
      }))
    )
      throw new ApiProblem(
        'KNOWLEDGE_COVER_UNAVAILABLE',
        'Use an eligible approved public image as the cover.',
        422,
      );
  }

  private async draft(tx: Prisma.TransactionClient, input: KnowledgeDraftDto) {
    const coverId = input.coverId ?? null;
    await this.choices(tx, input.categoryId, input.tagIds, coverId);
    return {
      title: plain(input.title),
      summary: plain(input.summary),
      categoryId: input.categoryId,
      coverId,
      blocks: input.blocks.map(({ kind, text }) => ({
        kind,
        text: plain(text),
      })),
      sources: input.sources.map(({ label, url }) => ({
        label: plain(label),
        url: sourceUrl(url),
      })),
      tags: { create: input.tagIds.map((tagId) => ({ tagId })) },
    };
  }

  create(actor: string, input: KnowledgeCreateDto) {
    return this.write(actor, async (tx) => {
      const { id } = await tx.knowledgeArticle.create({
        data: { slug: input.slug },
      });
      await tx.knowledgeRevision.create({
        data: {
          ...(await this.draft(tx, input)),
          articleId: id,
          version: 1,
          authorId: actor,
          contributorIds: [actor],
        },
      });
      await tx.knowledgeArticle.update({
        where: { id },
        data: { currentVersion: 1 },
      });
      return { id };
    });
  }

  edit(id: string, actor: string, input: KnowledgeEditDto) {
    return this.write(actor, async (tx) => {
      const article = await this.find(tx, id);
      const { current } = article;
      if (
        article.archivedAt ||
        article.lockVersion !== input.lockVersion ||
        current.status === 'IN_REVIEW'
      )
        throw conflict();
      const draft = await this.draft(tx, input);
      const where = {
        articleId_version: { articleId: id, version: current.version },
      };
      const keepDraft = current.status === 'DRAFT';
      const version = keepDraft ? current.version : current.version + 1;
      if (keepDraft) {
        await tx.knowledgeRevisionTag.deleteMany({
          where: { articleId: id, version },
        });
        await tx.knowledgeRevision.update({
          where,
          data: {
            ...draft,
            contributorIds: [...new Set([...current.contributorIds, actor])],
          },
        });
      } else {
        await tx.knowledgeRevision.create({
          data: {
            ...draft,
            articleId: id,
            version,
            authorId: actor,
            contributorIds: [actor],
          },
        });
      }
      await tx.knowledgeArticle.update({
        where: { id, lockVersion: input.lockVersion },
        data: { currentVersion: version, lockVersion: { increment: 1 } },
      });
      return { id };
    });
  }

  transition(
    id: string,
    actor: string,
    input: KnowledgeVersionDto,
    action: 'submit' | 'archive' | KnowledgeDecisionDto['decision'],
    reason?: string,
  ) {
    return this.write(actor, async (tx) => {
      const article = await this.find(tx, id);
      const { current } = article;
      if (
        article.archivedAt ||
        article.lockVersion !== input.lockVersion ||
        current.version !== input.version
      )
        throw conflict();
      const where = {
        articleId_version: { articleId: id, version: current.version },
      };
      const now = new Date();
      await tx.knowledgeArticle.update({
        where: { id, lockVersion: input.lockVersion },
        data: { lockVersion: { increment: 1 } },
      });
      if (action === 'archive') {
        if (article.publishedVersion === null) throw conflict();
        if (current.status === 'IN_REVIEW' || current.status === 'DRAFT') {
          await tx.knowledgeRevision.update({
            where,
            data: { status: 'WITHDRAWN' },
          });
        }
        await tx.knowledgeArticle.update({
          where: { id },
          data: { archivedAt: now, archivedById: actor },
        });
      } else if (action === 'submit') {
        if (current.status !== 'DRAFT') throw conflict();
        if (
          !Array.isArray(current.blocks) ||
          !current.blocks.length ||
          !Array.isArray(current.sources) ||
          !current.sources.length
        ) {
          throw new ApiProblem(
            'KNOWLEDGE_INCOMPLETE',
            'Add article content and at least one source before submitting.',
            422,
          );
        }
        await this.choices(
          tx,
          current.categoryId,
          current.tags.map(({ tagId }) => tagId),
          current.coverId,
        );
        await tx.knowledgeRevision.update({
          where,
          data: { status: 'IN_REVIEW', submittedAt: now, submittedById: actor },
        });
      } else {
        if (current.status !== 'IN_REVIEW') throw conflict();
        if (action !== 'APPROVED' && !reason) {
          throw new ApiProblem(
            'KNOWLEDGE_REASON_REQUIRED',
            'Enter a reason for corrections or rejection.',
            422,
          );
        }
        if (action === 'APPROVED') {
          if (
            current.submittedById === actor ||
            current.contributorIds.includes(actor)
          ) {
            throw new ApiProblem(
              'KNOWLEDGE_SELF_APPROVAL',
              'An independent reviewer must approve this submission.',
              403,
            );
          }
          await this.choices(
            tx,
            current.categoryId,
            current.tags.map(({ tagId }) => tagId),
            current.coverId,
          );
        }
        await tx.knowledgeRevision.update({
          where,
          data: {
            status: action,
            reviewedAt: now,
            reviewerId: actor,
            reason: reason ? plain(reason) : null,
          },
        });
        if (action === 'APPROVED') {
          await tx.knowledgeArticle.update({
            where: { id },
            data: {
              publishedVersion: current.version,
              publishedAt: article.publishedAt ?? now,
              lastReviewedAt: now,
            },
          });
        }
      }
      return { id };
    });
  }
}
