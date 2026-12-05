import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import { Prisma } from '../generated/prisma/client';
import type {
  AdminReferenceQueryDto,
  ReferenceImportDto,
  ReferenceImportIssueDto,
  ReferenceImportResultDto,
  ReferenceImportRowDto,
  ReferenceRateInputDto,
  ReferenceRateQueryDto,
  ReferenceState,
} from './reference-rate.dto';
import {
  dateOnly,
  rateCalendarDay,
  referenceRatesEnabled,
} from './rate-policy';
import {
  referenceSnapshotEnabled,
  snapshotPage,
} from './reference-rate-snapshot';

/*
 * External wholesale reference prices. Administrators record dated,
 * attributed observations of a named source. Nothing here touches
 * WholesaleRate (supplier quotations) or implies Assam Tea Mandi stock.
 */

const MAX_PRICE = new Prisma.Decimal(500000);
const MAX_VALIDITY_DAYS = 92;
const MAX_IMPORT_ROWS = 500;
const DAY_MS = 86_400_000;

const include = {
  teaType: true,
  createdBy: { select: { id: true, fullName: true } },
  updatedBy: { select: { id: true, fullName: true } },
} as const;
type Row = Prisma.ReferenceRateGetPayload<{ include: typeof include }>;

type Issue = { field: string | null; code: string; message: string };
type Normalized = {
  sourceName: string;
  sourceUrl: string;
  lotCode: string | null;
  teaTypeId: string | null;
  gradeCode: string;
  gradeName: string | null;
  priceInrPerKg: Prisma.Decimal;
  quantityKg: Prisma.Decimal | null;
  qualityNote: string | null;
  observedOn: Date;
  validFrom: Date;
  validUntil: Date;
  editorialNote: string | null;
};
const tracked = [
  'sourceName',
  'sourceUrl',
  'lotCode',
  'teaTypeId',
  'gradeCode',
  'gradeName',
  'priceInrPerKg',
  'quantityKg',
  'qualityNote',
  'observedOn',
  'validFrom',
  'validUntil',
  'editorialNote',
] as const;

const notFound = () =>
  new ApiProblem(
    'REFERENCE_RATE_NOT_FOUND',
    'The reference rate was not found.',
    404,
  );
const conflict = () =>
  new ApiProblem(
    'REFERENCE_RATE_CONFLICT',
    'This rate changed. Reload it before trying again.',
    409,
  );

const asDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
const money = (value: Prisma.Decimal) => value.toFixed(2);
const kg = (value: Prisma.Decimal | null) =>
  value === null ? null : value.toDecimalPlaces(3).toString();
const blank = (value: string | null | undefined) => {
  const text = value?.trim() ?? '';
  return text ? text : null;
};

/** Plain text only: no markup, control characters or spreadsheet formulas. */
function unsafeText(text: string) {
  return (
    // eslint-disable-next-line no-control-regex
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text) ||
    /<\s*[!?/a-z]/i.test(text) ||
    /^[=+\-@\t\r]/.test(text)
  );
}

function decimal(raw: string, places: number) {
  const text = raw.trim().replace(/,(?=\d{3}(\D|$))/g, '');
  if (!new RegExp(`^\\d{1,9}(\\.\\d{1,${places}})?$`).test(text)) return null;
  return new Prisma.Decimal(text);
}

function validDate(text: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const date = asDate(text);
  return Number.isNaN(date.getTime()) || dateOnly(date) !== text ? null : date;
}

export function safeSourceUrl(value: string) {
  try {
    const text = value.trim();
    if (!/^https?:\/\//i.test(text) || /[\\\s\0]/.test(text)) return null;
    const url = new URL(text);
    if (
      url.username ||
      url.password ||
      !url.hostname.includes('.') ||
      url.href.length > 1000
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}

export function stateOf(
  row: { status: string; validFrom: Date; validUntil: Date },
  today: string,
): ReferenceState {
  if (row.status === 'ARCHIVED') return 'ARCHIVED';
  if (row.status === 'DRAFT') return 'DRAFT';
  if (dateOnly(row.validUntil) < today) return 'EXPIRED';
  if (dateOnly(row.validFrom) > today) return 'SCHEDULED';
  return 'CURRENT';
}

/** Minimal RFC 4180 parser: quoted fields, escaped quotes, CRLF, BOM. */
export function parseCsv(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i]!;
    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += char;
    } else if (char === '"' && field === '') quoted = true;
    else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (quoted)
    throw new ApiProblem(
      'REFERENCE_IMPORT_FORMAT',
      'The CSV has an unclosed quoted value.',
      422,
    );
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

const csvColumns = {
  source_name: 'sourceName',
  source_url: 'sourceUrl',
  lot_code: 'lotCode',
  tea_type: 'teaType',
  grade_code: 'gradeCode',
  grade_name: 'gradeName',
  price_inr_per_kg: 'priceInrPerKg',
  quantity_kg: 'quantityKg',
  quality_note: 'qualityNote',
  observed_on: 'observedOn',
  valid_from: 'validFrom',
  valid_until: 'validUntil',
  editorial_note: 'editorialNote',
} as const;
const requiredColumns = [
  'source_name',
  'source_url',
  'grade_code',
  'price_inr_per_kg',
  'observed_on',
  'valid_from',
  'valid_until',
];

@Injectable()
export class ReferenceRateService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.client;
  }

  private today() {
    return rateCalendarDay();
  }

  /* ---------- validation ---------- */

  private async validate(
    input: ReferenceRateInputDto,
    teaTypes?: Map<string, string>,
  ): Promise<{ data?: Normalized; issues: Issue[] }> {
    const issues: Issue[] = [];
    const issue = (field: string, code: string, message: string) =>
      issues.push({ field, code, message });
    const text = (
      field: string,
      value: string | null | undefined,
      max: number,
    ) => {
      const clean = blank(value);
      if (clean && (clean.length > max || unsafeText(clean)))
        issue(
          field,
          'REFERENCE_RATE_TEXT',
          'Use plain text without markup or formulas.',
        );
      return clean;
    };

    const sourceName = text('sourceName', input.sourceName, 160);
    if (!sourceName || sourceName.length < 2)
      issue('sourceName', 'REFERENCE_RATE_SOURCE', 'Enter the source name.');
    const sourceUrl = safeSourceUrl(input.sourceUrl ?? '');
    if (!sourceUrl)
      issue(
        'sourceUrl',
        'REFERENCE_RATE_SOURCE_URL',
        'Use a valid HTTP or HTTPS address without credentials.',
      );
    const lotCode = blank(input.lotCode);
    if (lotCode && !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,59}$/.test(lotCode))
      issue(
        'lotCode',
        'REFERENCE_RATE_LOT',
        'Use letters, numbers, dots, slashes or dashes.',
      );
    const gradeCode = blank(input.gradeCode)?.toUpperCase() ?? '';
    if (!/^[A-Z0-9][A-Z0-9 .+/-]{0,29}$/.test(gradeCode))
      issue(
        'gradeCode',
        'REFERENCE_RATE_GRADE',
        'Enter a grade code such as BOP or PD.',
      );
    const gradeName = text('gradeName', input.gradeName, 80);
    const qualityNote = text('qualityNote', input.qualityNote, 80);
    const editorialNote = text('editorialNote', input.editorialNote, 1000);

    const price = decimal(input.priceInrPerKg ?? '', 2);
    if (!price || price.lte(0) || price.gt(MAX_PRICE))
      issue(
        'priceInrPerKg',
        'REFERENCE_RATE_PRICE',
        'Enter a price per kg above ₹0 and up to ₹5,00,000, with at most two decimals.',
      );
    let quantity: Prisma.Decimal | null = null;
    if (blank(input.quantityKg)) {
      quantity = decimal(input.quantityKg!, 3);
      if (!quantity || quantity.lte(0))
        issue(
          'quantityKg',
          'REFERENCE_RATE_QUANTITY',
          'Enter a positive quantity in kg, or leave it empty.',
        );
    }

    const observedOn = validDate(input.observedOn ?? '');
    const validFrom = validDate(input.validFrom ?? '');
    const validUntil = validDate(input.validUntil ?? '');
    if (!observedOn || !validFrom || !validUntil)
      issue(
        'validUntil',
        'REFERENCE_RATE_DATES',
        'Enter real calendar dates as YYYY-MM-DD.',
      );
    else {
      const today = this.today();
      if (validFrom > validUntil)
        issue(
          'validUntil',
          'REFERENCE_RATE_DATES',
          'Valid until must be on or after valid from.',
        );
      else if (
        (validUntil.getTime() - validFrom.getTime()) / DAY_MS >
        MAX_VALIDITY_DAYS
      )
        issue(
          'validUntil',
          'REFERENCE_RATE_DATES',
          `Validity cannot exceed ${MAX_VALIDITY_DAYS} days.`,
        );
      if (dateOnly(observedOn) > today)
        issue(
          'observedOn',
          'REFERENCE_RATE_DATES',
          'The observed date cannot be in the future.',
        );
      if (observedOn > validUntil)
        issue(
          'observedOn',
          'REFERENCE_RATE_DATES',
          'The observed date must fall on or before valid until.',
        );
    }

    let teaTypeId: string | null = null;
    const teaSlug = blank(input.teaType);
    if (teaSlug) {
      const map =
        teaTypes ??
        new Map(
          (await this.db.teaType.findMany({ where: { isActive: true } })).map(
            (t) => [t.slug, t.id],
          ),
        );
      teaTypeId = map.get(teaSlug.toLowerCase()) ?? null;
      if (!teaTypeId)
        issue(
          'teaType',
          'REFERENCE_RATE_TEA_TYPE',
          'Choose an active tea type.',
        );
    }

    if (issues.length) return { issues };
    return {
      issues,
      data: {
        sourceName: sourceName!,
        sourceUrl: sourceUrl!,
        lotCode,
        teaTypeId,
        gradeCode,
        gradeName,
        priceInrPerKg: price!,
        quantityKg: quantity,
        qualityNote,
        observedOn: observedOn!,
        validFrom: validFrom!,
        validUntil: validUntil!,
        editorialNote,
      },
    };
  }

  private async valid(input: ReferenceRateInputDto) {
    const { data, issues } = await this.validate(input);
    if (!data) {
      const first = issues[0]!;
      throw new ApiProblem(first.code, first.message, 422);
    }
    return data;
  }

  /* ---------- serialisation ---------- */

  private item(row: Row, today = this.today()) {
    return {
      id: row.id,
      sourceName: row.sourceName,
      sourceUrl: row.sourceUrl,
      lotCode: row.lotCode,
      teaType: row.teaType
        ? { id: row.teaType.id, slug: row.teaType.slug, name: row.teaType.name }
        : null,
      gradeCode: row.gradeCode,
      gradeName: row.gradeName,
      priceInrPerKg: money(row.priceInrPerKg),
      quantityKg: kg(row.quantityKg),
      qualityNote: row.qualityNote,
      editorialNote: row.editorialNote,
      observedOn: dateOnly(row.observedOn),
      validFrom: dateOnly(row.validFrom),
      validUntil: dateOnly(row.validUntil),
      status: row.status,
      state: stateOf(row, today),
      lockVersion: row.lockVersion,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      importId: row.importId,
      createdBy: row.createdBy,
      updatedBy: row.updatedBy,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private publicItem(row: Row, today: string) {
    return {
      id: row.id,
      sourceName: row.sourceName,
      sourceUrl: row.sourceUrl,
      lotCode: row.lotCode,
      teaType: row.teaType
        ? { id: row.teaType.id, slug: row.teaType.slug, name: row.teaType.name }
        : null,
      gradeCode: row.gradeCode,
      gradeName: row.gradeName,
      priceInrPerKg: money(row.priceInrPerKg),
      currency: 'INR' as const,
      quantityKg: kg(row.quantityKg),
      qualityNote: row.qualityNote,
      editorialNote: row.editorialNote,
      observedOn: dateOnly(row.observedOn),
      validFrom: dateOnly(row.validFrom),
      validUntil: dateOnly(row.validUntil),
      current: stateOf(row, today) === 'CURRENT',
    };
  }

  private changes(before: Record<string, unknown>, after: Normalized) {
    const out: Record<string, [unknown, unknown]> = {};
    const plain = (v: unknown) =>
      v instanceof Date
        ? dateOnly(v)
        : v instanceof Prisma.Decimal
          ? v.toString()
          : (v ?? null);
    for (const key of tracked) {
      const a = plain(before[key]);
      const b = plain(after[key]);
      if (String(a) !== String(b)) out[key] = [a, b];
    }
    return out;
  }

  /* ---------- public ---------- */

  async publicList(query: ReferenceRateQueryDto) {
    const today = this.today();
    const day = asDate(today);
    const empty = {
      page: query.page,
      limit: query.limit,
      total: 0,
      pages: 0,
      period: query.period,
      today,
      snapshot: false,
      items: [],
      summary: {
        total: 0,
        minPrice: null,
        maxPrice: null,
        latestObservedOn: null,
        validFrom: null,
        validUntil: null,
        sources: [],
        grades: [],
        teaTypes: [],
      },
    };
    if (!referenceRatesEnabled()) return empty;
    // Local development only: until any record has been published, serve the
    // presentation snapshot through the same filters (see the module notes).
    if (
      referenceSnapshotEnabled() &&
      (await this.db.referenceRate.count({
        where: { status: 'PUBLISHED' },
      })) === 0
    )
      return snapshotPage(query, today);
    const period: Prisma.ReferenceRateWhereInput =
      query.period === 'past'
        ? { status: 'PUBLISHED', validUntil: { lt: day } }
        : {
            status: 'PUBLISHED',
            validFrom: { lte: day },
            validUntil: { gte: day },
          };
    const filters: Prisma.ReferenceRateWhereInput[] = [period];
    const q = query.q?.trim();
    if (q)
      filters.push({
        OR: [
          { gradeCode: { contains: q, mode: 'insensitive' } },
          { gradeName: { contains: q, mode: 'insensitive' } },
          { lotCode: { contains: q, mode: 'insensitive' } },
          { sourceName: { contains: q, mode: 'insensitive' } },
        ],
      });
    if (query.grade)
      filters.push({
        gradeCode: { equals: query.grade.trim(), mode: 'insensitive' },
      });
    if (query.type) filters.push({ teaType: { slug: query.type.trim() } });
    if (query.source) filters.push({ sourceName: query.source.trim() });
    if (query.min !== undefined || query.max !== undefined) {
      if (
        query.min !== undefined &&
        query.max !== undefined &&
        query.min > query.max
      )
        throw new ApiProblem(
          'REFERENCE_RATE_RANGE',
          'The minimum price must not exceed the maximum.',
          422,
        );
      filters.push({
        priceInrPerKg: {
          ...(query.min !== undefined && { gte: query.min }),
          ...(query.max !== undefined && { lte: query.max }),
        },
      });
    }
    const where: Prisma.ReferenceRateWhereInput = { AND: filters };
    const orderBy: Prisma.ReferenceRateOrderByWithRelationInput[] =
      query.sort === 'price-asc'
        ? [{ priceInrPerKg: 'asc' }, { gradeCode: 'asc' }, { id: 'asc' }]
        : query.sort === 'price-desc'
          ? [{ priceInrPerKg: 'desc' }, { gradeCode: 'asc' }, { id: 'asc' }]
          : query.sort === 'grade'
            ? [{ gradeCode: 'asc' }, { priceInrPerKg: 'desc' }, { id: 'asc' }]
            : [
                { publishedAt: 'desc' },
                { observedOn: 'desc' },
                { gradeCode: 'asc' },
                { priceInrPerKg: 'desc' },
                { id: 'asc' },
              ];
    const [total, rows, aggregate, sources, grades, types] =
      await this.db.$transaction([
        this.db.referenceRate.count({ where }),
        this.db.referenceRate.findMany({
          where,
          include,
          orderBy,
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        }),
        this.db.referenceRate.aggregate({
          where: period,
          _count: { _all: true },
          _min: { priceInrPerKg: true, validFrom: true },
          _max: { priceInrPerKg: true, validUntil: true, observedOn: true },
        }),
        this.db.referenceRate.groupBy({
          by: ['sourceName', 'sourceUrl'],
          where: period,
          _count: { _all: true },
          orderBy: { sourceName: 'asc' },
        }),
        this.db.referenceRate.groupBy({
          by: ['gradeCode'],
          where: period,
          _count: { _all: true },
          _max: { gradeName: true },
          orderBy: { gradeCode: 'asc' },
        }),
        this.db.teaType.findMany({
          where: { referenceRates: { some: period } },
          orderBy: { sortOrder: 'asc' },
        }),
      ]);
    return {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
      period: query.period,
      today,
      snapshot: false,
      items: rows.map((row) => this.publicItem(row, today)),
      summary: {
        total: aggregate._count._all,
        minPrice: aggregate._min.priceInrPerKg
          ? money(aggregate._min.priceInrPerKg)
          : null,
        maxPrice: aggregate._max.priceInrPerKg
          ? money(aggregate._max.priceInrPerKg)
          : null,
        latestObservedOn: aggregate._max.observedOn
          ? dateOnly(aggregate._max.observedOn)
          : null,
        validFrom: aggregate._min.validFrom
          ? dateOnly(aggregate._min.validFrom)
          : null,
        validUntil: aggregate._max.validUntil
          ? dateOnly(aggregate._max.validUntil)
          : null,
        sources: sources.map((s) => ({
          name: s.sourceName,
          url: s.sourceUrl,
          count: (s._count as { _all: number })._all,
        })),
        grades: grades.map((g) => ({
          code: g.gradeCode,
          name: g._max?.gradeName ?? null,
          count: (g._count as { _all: number })._all,
        })),
        teaTypes: types.map((t) => ({ id: t.id, slug: t.slug, name: t.name })),
      },
    };
  }

  /* ---------- administration ---------- */

  async list(query: AdminReferenceQueryDto) {
    const today = this.today();
    const day = asDate(today);
    const filters: Prisma.ReferenceRateWhereInput[] = [];
    const state: Record<ReferenceState, Prisma.ReferenceRateWhereInput> = {
      DRAFT: { status: 'DRAFT' },
      ARCHIVED: { status: 'ARCHIVED' },
      EXPIRED: { status: 'PUBLISHED', validUntil: { lt: day } },
      SCHEDULED: { status: 'PUBLISHED', validFrom: { gt: day } },
      CURRENT: {
        status: 'PUBLISHED',
        validFrom: { lte: day },
        validUntil: { gte: day },
      },
    };
    if (query.state) filters.push(state[query.state]);
    const q = query.q?.trim();
    if (q)
      filters.push({
        OR: [
          { gradeCode: { contains: q, mode: 'insensitive' } },
          { gradeName: { contains: q, mode: 'insensitive' } },
          { lotCode: { contains: q, mode: 'insensitive' } },
          { sourceName: { contains: q, mode: 'insensitive' } },
        ],
      });
    if (query.grade)
      filters.push({
        gradeCode: { equals: query.grade.trim(), mode: 'insensitive' },
      });
    if (query.importId) filters.push({ importId: query.importId });
    const where: Prisma.ReferenceRateWhereInput = { AND: filters };
    const orderBy: Prisma.ReferenceRateOrderByWithRelationInput[] =
      query.sort === 'price-asc'
        ? [{ priceInrPerKg: 'asc' }, { id: 'asc' }]
        : query.sort === 'price-desc'
          ? [{ priceInrPerKg: 'desc' }, { id: 'asc' }]
          : query.sort === 'valid-until'
            ? [{ validUntil: 'asc' }, { id: 'asc' }]
            : [{ updatedAt: 'desc' }, { id: 'asc' }];
    const [total, rows] = await this.db.$transaction([
      this.db.referenceRate.count({ where }),
      this.db.referenceRate.findMany({
        where,
        include,
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    return {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
      today,
      items: rows.map((row) => this.item(row, today)),
    };
  }

  /** Choices for the editor: active tea types and sources used before. */
  async options() {
    const [teaTypes, sources] = await this.db.$transaction([
      this.db.teaType.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.db.referenceRate.groupBy({
        by: ['sourceName', 'sourceUrl'],
        orderBy: { sourceName: 'asc' },
        take: 20,
      }),
    ]);
    return {
      teaTypes: teaTypes.map((t) => ({ id: t.id, slug: t.slug, name: t.name })),
      sources: sources.map((s) => ({ name: s.sourceName, url: s.sourceUrl })),
    };
  }

  async detail(id: string) {
    const row = await this.db.referenceRate.findUnique({
      where: { id },
      include: {
        ...include,
        events: {
          include: { actor: { select: { id: true, fullName: true } } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 100,
        },
      },
    });
    if (!row) throw notFound();
    return {
      ...this.item(row),
      history: row.events.map((event) => ({
        id: event.id,
        action: event.action,
        actor: event.actor,
        changes: (event.changes as Record<string, unknown> | null) ?? null,
        createdAt: event.createdAt.toISOString(),
      })),
    };
  }

  async create(actorId: string, input: ReferenceRateInputDto) {
    const data = await this.valid(input);
    return this.db.$transaction(async (tx) => {
      const row = await tx.referenceRate.create({
        data: { ...data, createdById: actorId, updatedById: actorId },
      });
      await tx.referenceRateEvent.create({
        data: {
          rateId: row.id,
          action: 'CREATED',
          actorId,
          changes: this.changes({}, data) as Prisma.InputJsonValue,
        },
      });
      return { id: row.id, lockVersion: row.lockVersion };
    });
  }

  async edit(
    id: string,
    actorId: string,
    input: ReferenceRateInputDto & { lockVersion: number },
  ) {
    const data = await this.valid(input);
    return this.db.$transaction(async (tx) => {
      const current = await tx.referenceRate.findUnique({ where: { id } });
      if (!current) throw notFound();
      if (current.lockVersion !== input.lockVersion) throw conflict();
      if (current.status === 'ARCHIVED')
        throw new ApiProblem(
          'REFERENCE_RATE_ARCHIVED',
          'Restore this rate before editing it.',
          409,
        );
      if (
        current.status === 'PUBLISHED' &&
        dateOnly(data.validUntil) < this.today()
      )
        throw new ApiProblem(
          'REFERENCE_RATE_EXPIRED',
          'A published rate must stay valid today. Unpublish it to record an expired entry.',
          422,
        );
      const diff = this.changes(current, data);
      if (!Object.keys(diff).length)
        return { id, lockVersion: current.lockVersion };
      const updated = await tx.referenceRate.updateMany({
        where: { id, lockVersion: input.lockVersion },
        data: {
          ...data,
          updatedById: actorId,
          lockVersion: { increment: 1 },
        },
      });
      if (updated.count !== 1) throw conflict();
      await tx.referenceRateEvent.create({
        data: {
          rateId: id,
          action: 'UPDATED',
          actorId,
          changes: diff as Prisma.InputJsonValue,
        },
      });
      return { id, lockVersion: current.lockVersion + 1 };
    });
  }

  async transition(
    id: string,
    actorId: string,
    lockVersion: number,
    action: 'publish' | 'unpublish' | 'archive' | 'restore',
  ) {
    return this.db.$transaction(async (tx) => {
      const current = await tx.referenceRate.findUnique({ where: { id } });
      if (!current) throw notFound();
      if (current.lockVersion !== lockVersion) throw conflict();
      const allowed = {
        publish: ['DRAFT'],
        unpublish: ['PUBLISHED'],
        archive: ['DRAFT', 'PUBLISHED'],
        restore: ['ARCHIVED'],
      }[action];
      if (!allowed.includes(current.status))
        throw new ApiProblem(
          'REFERENCE_RATE_STATE',
          'That action is not available for this rate now.',
          409,
        );
      if (action === 'publish' && dateOnly(current.validUntil) < this.today())
        throw new ApiProblem(
          'REFERENCE_RATE_EXPIRED',
          'This rate has expired and cannot be published as current.',
          422,
        );
      const next = {
        publish: 'PUBLISHED',
        unpublish: 'DRAFT',
        archive: 'ARCHIVED',
        restore: 'DRAFT',
      }[action] as 'PUBLISHED' | 'DRAFT' | 'ARCHIVED';
      const updated = await tx.referenceRate.updateMany({
        where: { id, lockVersion },
        data: {
          status: next,
          ...(action === 'publish' && { publishedAt: new Date() }),
          ...((action === 'unpublish' || action === 'restore') && {
            publishedAt: null,
          }),
          updatedById: actorId,
          lockVersion: { increment: 1 },
        },
      });
      if (updated.count !== 1) throw conflict();
      await tx.referenceRateEvent.create({
        data: {
          rateId: id,
          action: {
            publish: 'PUBLISHED',
            unpublish: 'UNPUBLISHED',
            archive: 'ARCHIVED',
            restore: 'RESTORED',
          }[action] as 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED' | 'RESTORED',
          actorId,
          changes: { status: [current.status, next] },
        },
      });
      return { id, lockVersion: lockVersion + 1 };
    });
  }

  /* ---------- CSV import ---------- */

  async import(
    actorId: string,
    input: ReferenceImportDto,
  ): Promise<ReferenceImportResultDto> {
    const normalized = input.csv
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n')
      .trim();
    const checksum = createHash('sha256').update(normalized).digest('hex');
    const table = parseCsv(normalized);
    if (table.length < 2)
      throw new ApiProblem(
        'REFERENCE_IMPORT_EMPTY',
        'Add a header row and at least one rate.',
        422,
      );
    if (table.length - 1 > MAX_IMPORT_ROWS)
      throw new ApiProblem(
        'REFERENCE_IMPORT_TOO_LARGE',
        `Import at most ${MAX_IMPORT_ROWS} rows at a time.`,
        422,
      );
    const header = table[0]!.map((h) => h.trim().toLowerCase());
    const unknown = header.filter((h) => !Object.hasOwn(csvColumns, h));
    const missing = requiredColumns.filter((h) => !header.includes(h));
    if (
      unknown.length ||
      missing.length ||
      new Set(header).size !== header.length
    )
      throw new ApiProblem(
        'REFERENCE_IMPORT_HEADER',
        `Check the header row.${missing.length ? ` Missing: ${missing.join(', ')}.` : ''}${unknown.length ? ` Unknown: ${unknown.slice(0, 5).join(', ')}.` : ''}`,
        422,
      );
    const previous = await this.db.referenceRateImport.findUnique({
      where: { checksum },
    });
    if (previous && !input.dryRun)
      throw new ApiProblem(
        'REFERENCE_IMPORT_DUPLICATE',
        'This exact file was already imported.',
        409,
      );

    const teaTypes = new Map(
      (await this.db.teaType.findMany({ where: { isActive: true } })).map(
        (t) => [t.slug, t.id],
      ),
    );
    const errors: ReferenceImportIssueDto[] = [];
    const prepared: { line: number; key: string; data: Normalized }[] = [];
    const seen = new Map<string, number>();
    for (const [index, cells] of table.slice(1).entries()) {
      const line = index + 2;
      if (cells.length !== header.length) {
        errors.push({
          line,
          field: null,
          code: 'REFERENCE_IMPORT_COLUMNS',
          message: `Expected ${header.length} values, found ${cells.length}.`,
        });
        continue;
      }
      const record: Record<string, string> = {};
      header.forEach((h, i) => {
        record[csvColumns[h as keyof typeof csvColumns]] = cells[i] ?? '';
      });
      const { data, issues } = await this.validate(
        record as unknown as ReferenceRateInputDto,
        teaTypes,
      );
      for (const issue of issues) errors.push({ line, ...issue });
      if (!data) continue;
      const key = this.importKey(data);
      const first = seen.get(key);
      if (first) {
        errors.push({
          line,
          field: 'lotCode',
          code: 'REFERENCE_IMPORT_REPEATED',
          message: `Repeats line ${first} of this file.`,
        });
        continue;
      }
      seen.set(key, line);
      prepared.push({ line, key, data });
    }
    const existing = new Set(
      (
        await this.db.referenceRate.findMany({
          where: { importKey: { in: prepared.map((p) => p.key) } },
          select: { importKey: true },
        })
      ).map((r) => r.importKey),
    );
    const rows: ReferenceImportRowDto[] = prepared.map((p) => ({
      line: p.line,
      outcome: existing.has(p.key) ? 'duplicate' : 'new',
      lotCode: p.data.lotCode,
      gradeCode: p.data.gradeCode,
      priceInrPerKg: money(p.data.priceInrPerKg),
      validUntil: dateOnly(p.data.validUntil),
    }));
    const fresh = prepared.filter((p) => !existing.has(p.key));
    const result: ReferenceImportResultDto = {
      dryRun: input.dryRun,
      committed: false,
      importId: null,
      rowCount: table.length - 1,
      newCount: fresh.length,
      duplicateCount: prepared.length - fresh.length,
      errors: errors.slice(0, 200),
      rows,
    };
    if (previous)
      result.errors.unshift({
        line: 1,
        field: null,
        code: 'REFERENCE_IMPORT_DUPLICATE',
        message: 'This exact file was already imported.',
      });
    if (input.dryRun || errors.length) return result;

    const importId = await this.db.$transaction(async (tx) => {
      const batch = await tx.referenceRateImport.create({
        data: {
          checksum,
          actorId,
          rowCount: prepared.length,
          createdCount: fresh.length,
          skippedCount: prepared.length - fresh.length,
        },
      });
      for (const p of fresh) {
        const row = await tx.referenceRate.create({
          data: {
            ...p.data,
            importKey: p.key,
            importId: batch.id,
            createdById: actorId,
            updatedById: actorId,
          },
        });
        await tx.referenceRateEvent.create({
          data: {
            rateId: row.id,
            action: 'IMPORTED',
            actorId,
            changes: {
              importId: batch.id,
              line: p.line,
              ...this.changes({}, p.data),
            } as Prisma.InputJsonValue,
          },
        });
      }
      return batch.id;
    });
    return { ...result, committed: true, importId };
  }

  /** Stable identity of a source row, so re-running an import is idempotent. */
  private importKey(data: Normalized) {
    const host = new URL(data.sourceUrl).hostname.replace(/^www\./, '');
    const parts = data.lotCode
      ? [host, data.lotCode.toUpperCase(), dateOnly(data.observedOn)]
      : [
          host,
          data.gradeCode,
          money(data.priceInrPerKg),
          dateOnly(data.observedOn),
          dateOnly(data.validFrom),
          dateOnly(data.validUntil),
        ];
    return createHash('sha256').update(parts.join('|')).digest('hex');
  }

  async publishImport(importId: string, actorId: string) {
    const batch = await this.db.referenceRateImport.findUnique({
      where: { id: importId },
    });
    if (!batch)
      throw new ApiProblem(
        'REFERENCE_IMPORT_NOT_FOUND',
        'Import not found.',
        404,
      );
    const today = asDate(this.today());
    return this.db.$transaction(async (tx) => {
      const drafts = await tx.referenceRate.findMany({
        where: { importId, status: 'DRAFT' },
        select: { id: true, validUntil: true, lockVersion: true },
      });
      let published = 0;
      let skippedExpired = 0;
      const now = new Date();
      for (const draft of drafts) {
        if (draft.validUntil < today) {
          skippedExpired += 1;
          continue;
        }
        const updated = await tx.referenceRate.updateMany({
          where: {
            id: draft.id,
            lockVersion: draft.lockVersion,
            status: 'DRAFT',
          },
          data: {
            status: 'PUBLISHED',
            publishedAt: now,
            updatedById: actorId,
            lockVersion: { increment: 1 },
          },
        });
        if (updated.count !== 1) continue;
        published += 1;
        await tx.referenceRateEvent.create({
          data: {
            rateId: draft.id,
            action: 'PUBLISHED',
            actorId,
            changes: { status: ['DRAFT', 'PUBLISHED'], importId },
          },
        });
      }
      return { published, skippedExpired };
    });
  }
}
