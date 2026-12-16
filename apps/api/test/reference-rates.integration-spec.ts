import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { AdminAuthService } from '../src/admin/admin-auth.service';
import { createSelfHostedAuth } from '../src/auth/self-hosted/self-hosted-auth';
import type { SelfHostedDelivery } from '../src/auth/self-hosted/live-delivery';
import { DatabaseService } from '../src/database/database.module';
import { rateCalendarDay } from '../src/rates/rate-policy';

/*
 * External wholesale reference prices: administrator-only management,
 * validation, audit, expiry and idempotent CSV import. All data is synthetic
 * and lives in an isolated, disposable database.
 */
describe('External wholesale reference rates', () => {
  const environment = { ...process.env };
  const origin = 'http://localhost:3001';
  const bridge = randomBytes(32).toString('base64');
  const headers = { origin, 'x-admin-api-key': bridge };
  const root = '/v1/admin/reference-rates';
  const source = 'https://prices.fixture.example/weekly';
  let app: INestApplication;
  let db: DatabaseService['client'];
  let editor: string;
  let editorId: string;
  let revoked: string;
  let revokedId: string;
  let blackSlug: string;
  let supplierRates: number;

  const day = (offset: number) => {
    const base = new Date(`${rateCalendarDay()}T00:00:00.000Z`);
    base.setUTCDate(base.getUTCDate() + offset);
    return base.toISOString().slice(0, 10);
  };

  beforeAll(async () => {
    const url = new URL(process.env.TEST_DATABASE_URL ?? '');
    if (
      process.env.NODE_ENV !== 'test' ||
      process.env.DEPLOYMENT_ENV !== 'test' ||
      url.href !== process.env.DATABASE_URL ||
      url.port !== '5433' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      !/^\/assam_tea_mandi_test_[a-f0-9]{12}$/.test(url.pathname)
    )
      throw new Error('Isolated database required.');
    Object.assign(process.env, {
      ADMIN_BASE_URL: origin,
      ADMIN_API_SHARED_KEY: bridge,
      ADMIN_AUTH_SECRET: randomBytes(32).toString('hex'),
      MARKETPLACE_AUTH_PROVIDER: 'better-auth',
      AUTH_SESSION_SECRET: randomBytes(32).toString('hex'),
      AUTH_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      WEB_BASE_URL: 'http://localhost:3000',
    });
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
    db = app.get(DatabaseService).client;
    let confirmation = '';
    const delivery: SelfHostedDelivery = {
      baseURL: 'http://localhost:4000',
      secret: randomBytes(32).toString('hex'),
      otpKey: randomBytes(32),
      email: {
        async sendLink({ link }) {
          confirmation = link;
        },
      },
      sms: {
        async sendVerificationCode() {
          throw new Error('Unexpected SMS delivery.');
        },
      },
    };
    Reflect.set(app.get(AdminAuthService), 'delivery', delivery);
    const identity = await createSelfHostedAuth(db, delivery.email, delivery);
    const password = 'Synthetic reference-rate credential';
    for (const [index, role] of ['Editor', 'Revoked'].entries()) {
      const email = `reference-${role.toLowerCase()}@fixture.example`;
      const phoneE164 = index === 0 ? '+919876000190' : '+919876000191';
      const account = await db.appUser.create({
        data: {
          issuer: 'https://reference.fixture.example/auth/v1',
          providerSubject: randomUUID(),
          fullName: `Reference ${role}`,
          emailNormalized: email,
          phoneE164,
          emailVerifiedAt: new Date(),
          phoneVerifiedAt: new Date(),
          adminAccess: {
            create: {
              grantedBy: 'fixture',
              reason: 'Isolated rate integration',
            },
          },
        },
      });
      const signed = await identity.api.signUpEmail({
        body: { name: account.fullName, email, password },
      });
      await identity.api.verifyEmail({
        query: { token: new URL(confirmation).searchParams.get('token')! },
      });
      await db.selfHostedUser.update({
        where: { id: signed.user.id },
        data: { appUserId: account.id, phoneE164, phoneVerifiedAt: new Date() },
      });
      const response = await api()
        .post('/v1/admin/auth/login')
        .set(headers)
        .send({ email, password })
        .expect(200);
      if (index === 0) {
        editor = response.body.accessToken;
        editorId = account.id;
      } else {
        revoked = response.body.accessToken;
        revokedId = account.id;
      }
    }
    blackSlug =
      (await db.teaType.findFirst({ where: { isActive: true } }))?.slug ?? '';
    supplierRates = await db.wholesaleRate.count();
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    process.env = environment;
  });

  const api = () => request(app.getHttpServer());
  const auth = (token = editor) => ({
    ...headers,
    authorization: `Bearer ${token}`,
  });
  const get = (path: string, token?: string) =>
    api().get(`${root}${path}`).set(auth(token));
  const post = (path: string, input: object, token?: string) =>
    api().post(`${root}${path}`).set(auth(token)).send(input);
  const rate = (over: Record<string, unknown> = {}) => ({
    sourceName: 'Fixture Price Bulletin',
    sourceUrl: source,
    lotCode: 'FX01',
    teaType: blackSlug || null,
    gradeCode: 'BOP',
    gradeName: 'Broken Orange Pekoe',
    priceInrPerKg: '245.50',
    quantityKg: '480',
    qualityNote: 'Medium',
    observedOn: day(-1),
    validFrom: day(-1),
    validUntil: day(5),
    editorialNote: null,
    ...over,
  });
  const lock = async (id: string) =>
    (await get(`/${id}`).expect(200)).body.lockVersion as number;
  const publicList = (query = '') =>
    api().get(`/v1/reference-rates${query}`).expect(200);

  it('serves an empty public board and rejects every non-administrator', async () => {
    await publicList()
      .expect('Cache-Control', 'no-store')
      .expect(({ body }) =>
        expect(body).toMatchObject({
          items: [],
          total: 0,
          period: 'current',
          summary: { total: 0, minPrice: null, maxPrice: null },
        }),
      );
    await api().get(root).set(headers).expect(401);
    await api().post(root).set(headers).send(rate()).expect(401);
    await api()
      .get(root)
      .set({ ...headers, authorization: 'Bearer not-a-session' })
      .expect(401);
    await api()
      .get(root)
      .set({ origin, authorization: `Bearer ${editor}` })
      .expect((res) => expect([401, 403]).toContain(res.status));
    await get('').expect(200);
  });

  it('rejects invalid prices, dates, addresses, text and tea types', async () => {
    const invalid: [Record<string, unknown>, string][] = [
      [{ priceInrPerKg: '0' }, 'REFERENCE_RATE_PRICE'],
      [{ priceInrPerKg: '600000' }, 'REFERENCE_RATE_PRICE'],
      [{ quantityKg: '0' }, 'REFERENCE_RATE_QUANTITY'],
      [{ sourceUrl: 'javascript:alert(1)' }, 'REFERENCE_RATE_SOURCE_URL'],
      [
        { sourceUrl: 'https://user:pw@prices.fixture.example/' },
        'REFERENCE_RATE_SOURCE_URL',
      ],
      [{ validFrom: day(3), validUntil: day(1) }, 'REFERENCE_RATE_DATES'],
      [{ validUntil: day(200) }, 'REFERENCE_RATE_DATES'],
      [{ observedOn: day(2) }, 'REFERENCE_RATE_DATES'],
      [{ validUntil: '2026-02-30' }, 'REFERENCE_RATE_DATES'],
      [{ editorialNote: '<script>alert(1)</script>' }, 'REFERENCE_RATE_TEXT'],
      [{ qualityNote: '=HYPERLINK("x")' }, 'REFERENCE_RATE_TEXT'],
      [{ gradeCode: '<b>' }, 'REFERENCE_RATE_GRADE'],
      [{ teaType: 'not-a-tea-type' }, 'REFERENCE_RATE_TEA_TYPE'],
    ];
    for (const [over, code] of invalid)
      await post('', rate(over))
        .expect(422)
        .expect(({ body }) => expect(body.error_code).toBe(code));
    // Shape errors are rejected by the global validation pipe (422).
    await post('', { ...rate(), priceInrPerKg: '12.345' }).expect(422);
    await post('', { ...rate(), status: 'PUBLISHED' }).expect(422);
    expect(await db.referenceRate.count()).toBe(0);
  });

  it('creates, previews, publishes, edits, archives and restores with a full audit trail', async () => {
    const { body: created } = await post('', rate()).expect(201);
    const id = created.id as string;
    await get(`/${id}`)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          status: 'DRAFT',
          state: 'DRAFT',
          priceInrPerKg: '245.50',
          quantityKg: '480',
          createdBy: { id: editorId },
        }),
      );
    await publicList().expect(({ body }) => expect(body.total).toBe(0));

    await post(`/${id}/publish`, { lockVersion: await lock(id) }).expect(200);
    await publicList().expect(({ body }) => {
      expect(body.total).toBe(1);
      expect(body.items[0]).toMatchObject({
        id,
        sourceName: 'Fixture Price Bulletin',
        sourceUrl: source,
        priceInrPerKg: '245.50',
        currency: 'INR',
        current: true,
      });
      expect(body.items[0]).not.toHaveProperty('createdBy');
      expect(body.summary).toMatchObject({
        total: 1,
        minPrice: '245.50',
        maxPrice: '245.50',
        sources: [{ name: 'Fixture Price Bulletin', url: source, count: 1 }],
        grades: [{ code: 'BOP', name: 'Broken Orange Pekoe', count: 1 }],
      });
    });

    const stale = await lock(id);
    await post(`/${id}/edit`, {
      ...rate({ priceInrPerKg: '250' }),
      lockVersion: stale,
    }).expect(200);
    await post(`/${id}/edit`, {
      ...rate({ priceInrPerKg: '260' }),
      lockVersion: stale,
    })
      .expect(409)
      .expect(({ body }) =>
        expect(body.error_code).toBe('REFERENCE_RATE_CONFLICT'),
      );
    await publicList().expect(({ body }) =>
      expect(body.items[0].priceInrPerKg).toBe('250.00'),
    );
    await post(`/${id}/edit`, {
      ...rate({ validFrom: day(-9), validUntil: day(-2), observedOn: day(-9) }),
      lockVersion: await lock(id),
    })
      .expect(422)
      .expect(({ body }) =>
        expect(body.error_code).toBe('REFERENCE_RATE_EXPIRED'),
      );

    await post(`/${id}/archive`, { lockVersion: await lock(id) }).expect(200);
    await publicList().expect(({ body }) => expect(body.total).toBe(0));
    await post(`/${id}/edit`, { ...rate(), lockVersion: await lock(id) })
      .expect(409)
      .expect(({ body }) =>
        expect(body.error_code).toBe('REFERENCE_RATE_ARCHIVED'),
      );
    await post(`/${id}/publish`, { lockVersion: await lock(id) }).expect(409);
    await post(`/${id}/restore`, { lockVersion: await lock(id) }).expect(200);

    const { body: detail } = await get(`/${id}`).expect(200);
    expect(detail.status).toBe('DRAFT');
    expect(detail.history.map((e: { action: string }) => e.action)).toEqual([
      'RESTORED',
      'ARCHIVED',
      'UPDATED',
      'PUBLISHED',
      'CREATED',
    ]);
    const update = detail.history.find(
      (e: { action: string }) => e.action === 'UPDATED',
    );
    expect(update.changes).toEqual({ priceInrPerKg: ['245.5', '250'] });
    expect(update.actor).toEqual({
      id: editorId,
      fullName: 'Reference Editor',
    });
    await expect(
      db.referenceRateEvent.updateMany({ data: { action: 'UPDATED' } }),
    ).rejects.toThrow();
    await expect(db.referenceRateEvent.deleteMany()).rejects.toThrow();
  });

  it('never presents expired entries as current and filters and sorts the board', async () => {
    const { body: late } = await post(
      '',
      rate({
        lotCode: 'FX02',
        validFrom: day(-10),
        validUntil: day(-3),
        observedOn: day(-10),
      }),
    ).expect(201);
    await post(`/${late.id}/publish`, { lockVersion: 0 })
      .expect(422)
      .expect(({ body }) =>
        expect(body.error_code).toBe('REFERENCE_RATE_EXPIRED'),
      );
    // A rate published while valid whose validity has since ended.
    await db.referenceRate.update({
      where: { id: late.id },
      data: { status: 'PUBLISHED', publishedAt: new Date() },
    });
    for (const [lotCode, gradeCode, priceInrPerKg] of [
      ['FX03', 'PD', '310'],
      ['FX04', 'BP', '180'],
      ['FX05', 'BOP', '205'],
    ]) {
      const { body } = await post(
        '',
        rate({ lotCode, gradeCode, gradeName: null, priceInrPerKg }),
      ).expect(201);
      await post(`/${body.id}/publish`, { lockVersion: 0 }).expect(200);
    }
    await publicList().expect(({ body }) => {
      expect(body.total).toBe(3);
      expect(body.items.every((i: { current: boolean }) => i.current)).toBe(
        true,
      );
      expect(
        body.items.map((i: { lotCode: string }) => i.lotCode),
      ).not.toContain('FX02');
      expect(body.summary).toMatchObject({
        minPrice: '180.00',
        maxPrice: '310.00',
      });
    });
    await publicList('?period=past').expect(({ body }) => {
      expect(body.items).toHaveLength(1);
      expect(body.items[0]).toMatchObject({ lotCode: 'FX02', current: false });
    });
    await publicList('?sort=price-asc').expect(({ body }) =>
      expect(
        body.items.map((i: { priceInrPerKg: string }) => i.priceInrPerKg),
      ).toEqual(['180.00', '205.00', '310.00']),
    );
    await publicList('?grade=bop').expect(({ body }) =>
      expect(body.items.map((i: { lotCode: string }) => i.lotCode)).toEqual([
        'FX05',
      ]),
    );
    await publicList('?min=200&max=300').expect(({ body }) =>
      expect(body.items.map((i: { lotCode: string }) => i.lotCode)).toEqual([
        'FX05',
      ]),
    );
    await publicList('?q=fx04').expect(({ body }) =>
      expect(body.total).toBe(1),
    );
    await publicList('?limit=2').expect(({ body }) => {
      expect(body.items).toHaveLength(2);
      expect(body.pages).toBe(2);
    });
    await api().get('/v1/reference-rates?min=300&max=100').expect(422);
    await api().get('/v1/reference-rates?sort=cheapest').expect(422);
    await get('?state=EXPIRED').expect(({ body }) =>
      expect(body.items.map((i: { lotCode: string }) => i.lotCode)).toEqual([
        'FX02',
      ]),
    );
  });

  it('accepts CSV imports up to exactly 300,000 characters without a body-size error', async () => {
    const header =
      'source_name,source_url,lot_code,tea_type,grade_code,grade_name,price_inr_per_kg,quantity_kg,quality_note,observed_on,valid_from,valid_until';
    // Multi-byte text (Assamese) makes the JSON body far larger than the
    // character count; the limit is characters, enforced by the DTO.
    const sized = (chars: number) => {
      const filler = `\n# ${'অসম চাহ '.repeat(40)}`;
      let csv = header;
      while (csv.length + filler.length <= chars) csv += filler;
      return csv + 'x'.repeat(chars - csv.length);
    };
    for (const chars of [300_000, 299_999]) {
      const csv = sized(chars);
      expect(csv).toHaveLength(chars);
      expect(Buffer.byteLength(JSON.stringify({ csv }))).toBeGreaterThan(
        100 * 1024,
      );
      const response = await post('/imports', { csv, dryRun: true });
      // Reaches the import service: a CSV verdict, never 413.
      expect(response.status).not.toBe(413);
      expect([200, 422]).toContain(response.status);
      expect(response.body.error_code).not.toBe('PAYLOAD_TOO_LARGE');
    }
    const over = await post('/imports', {
      csv: sized(300_001),
      dryRun: true,
    });
    expect(over.status).toBe(422);
    expect(over.body).toHaveProperty('error_code');
    // Other routes keep the default 100 KB JSON limit.
    const large = await post('', rate({ qualityNote: 'x'.repeat(150 * 1024) }));
    expect(large.status).toBe(413);
    expect(large.body.error_code).toBe('PAYLOAD_TOO_LARGE');
    // Parser failures are structured client errors, never 500s.
    const malformed = await api()
      .post(root)
      .set(auth())
      .set('Content-Type', 'application/json')
      .send('{"sourceName":');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error_code).toBe('BAD_REQUEST');
  });
  it('validates CSV imports, skips duplicates and publishes a batch', async () => {
    const header =
      'source_name,source_url,lot_code,tea_type,grade_code,grade_name,price_inr_per_kg,quantity_kg,quality_note,observed_on,valid_from,valid_until';
    const line = (lot: string, grade: string, price: string, qty = '') =>
      `"Fixture Price Bulletin",${source},${lot},${blackSlug},${grade},,${price},"${qty}",Medium,${day(-1)},${day(-1)},${day(5)}`;
    const bad = [
      header,
      line('CSV1', 'BOP', '0'),
      line('CSV2', 'BP', '210', '1,129'),
      line('CSV2', 'BP', '211'),
      `x,javascript:alert(1),CSV3,,PD,,200,,,${day(-1)},${day(-1)},${day(5)}`,
    ].join('\n');
    const { body: report } = await post('/imports', {
      csv: bad,
      dryRun: true,
    }).expect(200);
    expect(report.committed).toBe(false);
    expect(
      report.errors.map((e: { line: number; code: string }) => [
        e.line,
        e.code,
      ]),
    ).toEqual(
      expect.arrayContaining([
        [2, 'REFERENCE_RATE_PRICE'],
        [4, 'REFERENCE_IMPORT_REPEATED'],
        [5, 'REFERENCE_RATE_SOURCE_URL'],
      ]),
    );
    const before = await db.referenceRate.count();
    await post('/imports', { csv: bad, dryRun: false })
      .expect(200)
      .expect(({ body }) => expect(body.committed).toBe(false));
    expect(await db.referenceRate.count()).toBe(before);
    await post('/imports', { csv: 'name,price\nx,1', dryRun: true })
      .expect(422)
      .expect(({ body }) =>
        expect(body.error_code).toBe('REFERENCE_IMPORT_HEADER'),
      );

    const good = [
      header,
      line('CSV1', 'BOP', '230'),
      line('CSV2', 'BP', '210', '1,129'),
    ].join('\r\n');
    const { body: preview } = await post('/imports', {
      csv: good,
      dryRun: true,
    }).expect(200);
    expect(preview).toMatchObject({
      committed: false,
      newCount: 2,
      duplicateCount: 0,
      errors: [],
    });
    const { body: committed } = await post('/imports', {
      csv: good,
      dryRun: false,
    }).expect(200);
    expect(committed).toMatchObject({
      committed: true,
      newCount: 2,
      duplicateCount: 0,
    });
    await post('/imports', { csv: good, dryRun: false })
      .expect(409)
      .expect(({ body }) =>
        expect(body.error_code).toBe('REFERENCE_IMPORT_DUPLICATE'),
      );
    const overlap = [
      header,
      line('CSV2', 'BP', '215'),
      line('CSV6', 'D', '226'),
    ].join('\n');
    const { body: second } = await post('/imports', {
      csv: overlap,
      dryRun: false,
    }).expect(200);
    expect(second).toMatchObject({
      committed: true,
      newCount: 1,
      duplicateCount: 1,
    });
    expect(second.rows.map((r: { outcome: string }) => r.outcome)).toEqual([
      'duplicate',
      'new',
    ]);
    const imported = await db.referenceRate.findMany({
      where: { importId: committed.importId },
      orderBy: { lotCode: 'asc' },
    });
    expect(
      imported.map((r) => [r.lotCode, r.status, r.quantityKg?.toString()]),
    ).toEqual([
      ['CSV1', 'DRAFT', undefined],
      ['CSV2', 'DRAFT', '1129'],
    ]);
    await publicList('?q=CSV').expect(({ body }) => expect(body.total).toBe(0));
    await post(`/imports/${committed.importId}/publish`, {}).expect(422);
    await post(`/imports/${committed.importId}/publish`, { confirm: true })
      .expect(200)
      .expect(({ body }) =>
        expect(body).toEqual({ published: 2, skippedExpired: 0 }),
      );
    await publicList('?q=CSV').expect(({ body }) => expect(body.total).toBe(2));
    const events = await db.referenceRateEvent.findMany({
      where: { rateId: imported[0]!.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(events.map((e) => e.action)).toEqual(['IMPORTED', 'PUBLISHED']);
  });

  it('leaves supplier quotations untouched and stops a revoked administrator', async () => {
    expect(await db.wholesaleRate.count()).toBe(supplierRates);
    await get('', revoked).expect(200);
    await db.adminAccess.update({
      where: { userId: revokedId },
      data: { revokedAt: new Date() },
    });
    await get('', revoked).expect(403);
    await post('', rate({ lotCode: 'FX99' }), revoked).expect(403);
  });

  it('serves only published records in every environment, with no built-in data', async () => {
    await db.referenceRate.updateMany({
      where: { status: 'PUBLISHED' },
      data: { status: 'ARCHIVED', publishedAt: null },
    });
    const saved = {
      NODE_ENV: process.env.NODE_ENV,
      DEPLOYMENT_ENV: process.env.DEPLOYMENT_ENV,
    };
    try {
      for (const environment of ['test', 'development'])
        for (const period of ['', '&period=past']) {
          process.env.NODE_ENV = environment;
          process.env.DEPLOYMENT_ENV = environment;
          await publicList(`?limit=100${period}`).expect(({ body }) => {
            expect(body).not.toHaveProperty('snapshot');
            expect(body.total).toBe(0);
            expect(body.items).toEqual([]);
            expect(body.summary.sources).toEqual([]);
          });
        }
      const { body } = await post('', rate({ lotCode: 'FX77' })).expect(201);
      await post(`/${body.id}/publish`, {
        lockVersion: await lock(body.id),
      }).expect(200);
      await publicList('?limit=100').expect(({ body: page }) => {
        expect(page.items.map((r: { lotCode: string }) => r.lotCode)).toEqual([
          'FX77',
        ]);
      });
    } finally {
      process.env.NODE_ENV = saved.NODE_ENV;
      process.env.DEPLOYMENT_ENV = saved.DEPLOYMENT_ENV;
    }
  });
});
