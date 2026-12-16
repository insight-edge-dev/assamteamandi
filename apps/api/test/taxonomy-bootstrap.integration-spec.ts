import 'reflect-metadata';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { createDatabaseClient } from '../src/database/client';
import { withDisposableDatabase } from '../scripts/disposable-database';
import {
  bootstrapTaxonomy,
  businessRoles,
  grades,
  processingMethods,
  regions,
  teaTypes,
} from '../prisma/taxonomy';
import { seedDemo } from '../prisma/demo';

type Db = ReturnType<typeof createDatabaseClient>;

const expected = {
  businessRole: businessRoles.length,
  teaType: teaTypes.length,
  processingMethod: processingMethods.length,
  grade: grades.length,
  region: regions.length,
};

async function counts(db: Db) {
  return {
    businessRole: await db.businessRole.count(),
    teaType: await db.teaType.count(),
    processingMethod: await db.processingMethod.count(),
    grade: await db.grade.count(),
    region: await db.region.count(),
  };
}

async function clear(db: Db) {
  await db.region.deleteMany({ where: { parentId: { not: null } } });
  await db.region.deleteMany({ where: { parentId: { not: null } } });
  await db.region.deleteMany();
  await db.grade.deleteMany();
  await db.processingMethod.deleteMany();
  await db.teaType.deleteMany();
  await db.businessRole.deleteMany();
}

function cli(databaseUrl: string, ...args: string[]) {
  return spawnSync(
    process.execPath,
    [
      resolve(__dirname, '../node_modules/tsx/dist/cli.mjs'),
      resolve(__dirname, '../scripts/bootstrap-taxonomy.ts'),
      ...args,
    ],
    {
      env: { ...process.env, DATABASE_URL: databaseUrl },
      encoding: 'utf8',
    },
  );
}

/*
 * Each case needs a database with no taxonomy, so this suite creates its own
 * migrated database instead of sharing the suite-wide one (which other suites
 * seed with demo data). Migrating a fresh database is the slow step.
 */
describe('production taxonomy bootstrap', () => {
  jest.setTimeout(180_000);

  it('initialises, repeats, recovers, preserves and rolls back safely', async () => {
    const shared = new URL(process.env.TEST_DATABASE_URL ?? '');
    if (!shared.pathname.startsWith('/assam_tea_mandi_test_'))
      throw new Error('Isolated database required.');

    await withDisposableDatabase(shared, process.env, async (url) => {
      const db = createDatabaseClient(url);
      try {
        // 1. Empty database: the CLI refuses to write without confirmation,
        // previews with --dry-run, then creates the full reference set.
        expect(await counts(db)).toEqual({
          businessRole: 0,
          teaType: 0,
          processingMethod: 0,
          grade: 0,
          region: 0,
        });
        const refused = cli(url);
        expect(refused.status).toBe(1);
        expect(refused.stderr).toContain('--confirm=BOOTSTRAP_TAXONOMY');
        expect(refused.stderr).not.toMatch(/postgres(ql)?:\/\//);
        const preview = cli(url, '--dry-run');
        expect(preview.status).toBe(0);
        expect(preview.stdout).toContain('would create 8');
        expect(await counts(db)).toMatchObject({ region: 0, grade: 0 });
        const first = cli(url, '--confirm=BOOTSTRAP_TAXONOMY');
        expect(first.status).toBe(0);
        expect(first.stdout).not.toMatch(/postgres(ql)?:\/\//);
        expect(await counts(db)).toEqual(expected);

        // Nothing but classifications was created.
        expect(await db.organization.count()).toBe(0);
        expect(await db.teaProduct.count()).toBe(0);
        expect(await db.appUser.count()).toBe(0);
        expect(await db.selfHostedUser.count()).toBe(0);
        expect(await db.adminAccess.count()).toBe(0);
        expect(await db.wholesaleRate.count()).toBe(0);
        expect(await db.referenceRate.count()).toBe(0);
        expect(await db.businessVerification.count()).toBe(0);

        // 2. Foreign keys: Assam under India, districts under Assam, and no
        // demonstration wording in production descriptions.
        const all = await db.region.findMany({
          include: { parent: { select: { slug: true } } },
        });
        const parentOf = Object.fromEntries(
          all.map((r) => [r.slug, r.parent?.slug ?? null]),
        );
        expect(parentOf.india).toBeNull();
        expect(parentOf.assam).toBe('india');
        for (const r of regions.filter((x) => x.parent === 'assam'))
          expect(parentOf[r.slug]).toBe('assam');
        expect(
          all.some((r) => /demonstration|fictional/i.test(r.description)),
        ).toBe(false);

        // 3. Repeated execution is a no-op.
        const again = cli(url, '--confirm=BOOTSTRAP_TAXONOMY');
        expect(again.status).toBe(0);
        expect(again.stdout).toContain('created 0');
        expect(await counts(db)).toEqual(expected);

        // 4. Owner-managed changes survive: renamed and deactivated terms are
        // neither overwritten nor reactivated.
        await db.grade.update({
          where: { slug: 'bop' },
          data: { name: 'Broken Orange Pekoe', isActive: false },
        });
        await db.$transaction((tx) => bootstrapTaxonomy(tx));
        const bop = await db.grade.findUniqueOrThrow({
          where: { slug: 'bop' },
        });
        expect(bop).toMatchObject({
          name: 'Broken Orange Pekoe',
          isActive: false,
        });

        // 5. Partial taxonomy recovery: only the missing rows are created and
        // existing IDs are kept.
        const keptIndia = await db.region.findUniqueOrThrow({
          where: { slug: 'india' },
        });
        await db.region.deleteMany({
          where: { slug: { in: ['jorhat', 'tezpur'] } },
        });
        await db.processingMethod.delete({ where: { slug: 'ctc' } });
        const recovered = await db.$transaction((tx) => bootstrapTaxonomy(tx));
        expect(recovered.created.region.sort()).toEqual(['jorhat', 'tezpur']);
        expect(recovered.created.processingMethod).toEqual(['ctc']);
        expect(await counts(db)).toEqual(expected);
        expect(
          (await db.region.findUniqueOrThrow({ where: { slug: 'india' } })).id,
        ).toBe(keptIndia.id);

        // 6. A mismatched existing parent is reported, never rewritten.
        const tezpur = await db.region.findUniqueOrThrow({
          where: { slug: 'tezpur' },
        });
        await db.region.update({
          where: { id: tezpur.id },
          data: { parentId: keptIndia.id },
        });
        const warned = await db.$transaction((tx) => bootstrapTaxonomy(tx));
        expect(warned.warnings.join(' ')).toContain('Region "tezpur"');
        expect(
          (await db.region.findUniqueOrThrow({ where: { slug: 'tezpur' } }))
            .parentId,
        ).toBe(keptIndia.id);

        // 7. Failure recovery: an error part-way through rolls back all of it.
        await clear(db);
        let regionWrites = 0;
        await expect(
          db.$transaction(async (tx) => {
            const failing = new Proxy(tx, {
              get(target, key, receiver) {
                const value = Reflect.get(target, key, receiver);
                if (key !== 'region') return value;
                return new Proxy(value as object, {
                  get(region, method, inner) {
                    const fn = Reflect.get(region, method, inner);
                    if (method !== 'create') return fn;
                    return (...input: unknown[]) => {
                      if (++regionWrites === 3)
                        throw new Error('Simulated failure');
                      return (fn as (...a: unknown[]) => unknown).apply(
                        region,
                        input,
                      );
                    };
                  },
                });
              },
            });
            await bootstrapTaxonomy(failing);
          }),
        ).rejects.toThrow('Simulated failure');
        expect(await counts(db)).toEqual({
          businessRole: 0,
          teaType: 0,
          processingMethod: 0,
          grade: 0,
          region: 0,
        });
        // ...and a clean retry then succeeds.
        await db.$transaction((tx) => bootstrapTaxonomy(tx));
        expect(await counts(db)).toEqual(expected);

        // 8. Existing (demo-seeded) database: the demo seed reuses the same
        // taxonomy, and a later bootstrap creates nothing.
        await db.$transaction((tx) => seedDemo(tx), { timeout: 60_000 });
        const afterDemo = await db.$transaction((tx) => bootstrapTaxonomy(tx));
        expect(
          Object.values(afterDemo.created).every((list) => list.length === 0),
        ).toBe(true);
      } finally {
        await db.$disconnect();
      }
    });
  });

  it('serves Marketplace taxonomy and an empty directory from a bootstrapped database', async () => {
    const shared = new URL(process.env.TEST_DATABASE_URL ?? '');
    await withDisposableDatabase(shared, process.env, async (url) => {
      const db = createDatabaseClient(url);
      const previous = process.env.DATABASE_URL;
      let app: INestApplication | undefined;
      try {
        await db.$transaction((tx) => bootstrapTaxonomy(tx));
        process.env.DATABASE_URL = url;
        app = await NestFactory.create(AppModule, { logger: false });
        configureApp(app, 'http://localhost:3000');
        await app.init();
        const taxonomy = await request(app.getHttpServer()).get('/v1/taxonomy');
        expect(taxonomy.status).toBe(200);
        const body = JSON.stringify(taxonomy.body);
        for (const slug of ['assam', 'dibrugarh', 'black', 'ctc', 'bop'])
          expect(body).toContain(`"${slug}"`);
        const companies = await request(app.getHttpServer()).get(
          '/v1/companies',
        );
        expect(companies.status).toBe(200);
        expect(companies.body.total).toBe(0);
        const regionList = await request(app.getHttpServer()).get(
          '/v1/taxonomy/regions',
        );
        expect(regionList.status).toBe(200);
        expect(JSON.stringify(regionList.body)).toContain('"tezpur"');
      } finally {
        await app?.close();
        process.env.DATABASE_URL = previous;
        await db.$disconnect();
      }
    });
  });
});
