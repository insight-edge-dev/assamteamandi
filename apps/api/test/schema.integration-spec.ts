import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { createDatabaseClient } from '../src/database/client';

describe('discovery database constraints', () => {
  const db = createDatabaseClient(process.env.TEST_DATABASE_URL!);
  const sql = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  let regionId: string;
  let typeId: string;
  let firstId: string;
  let secondId: string;
  let productId: string;
  beforeAll(async () => {
    if (
      !new URL(process.env.TEST_DATABASE_URL!).pathname.includes(
        '/assam_tea_mandi_test_',
      )
    )
      throw new Error('Test database required');
    await sql.connect();
    regionId = (
      await db.region.create({
        data: { slug: 'schema-assam', name: 'Assam', countryCode: 'IN' },
      })
    ).id;
    typeId = (
      await db.teaType.create({
        data: { slug: 'schema-black', name: 'Black tea' },
      })
    ).id;
    const fields = {
      description: 'Synthetic test only',
      city: 'Test city',
      regionId,
      isDemo: true,
    };
    firstId = (
      await db.organization.create({
        data: { ...fields, slug: 'first-demo', publicName: 'First demo' },
      })
    ).id;
    secondId = (
      await db.organization.create({
        data: { ...fields, slug: 'second-demo', publicName: 'Second demo' },
      })
    ).id;
    productId = (
      await db.teaProduct.create({
        data: {
          organizationId: firstId,
          slug: 'breakfast',
          title: 'Demo breakfast tea',
          description: 'Test fixture',
          teaTypeId: typeId,
          originId: regionId,
        },
      })
    ).id;
  });
  afterAll(async () => {
    await db.$disconnect();
    await sql.end();
  });

  it('uses stable UUIDs and supplier-scoped product slugs', async () => {
    expect(firstId).toMatch(/^[0-9a-f-]{36}$/);
    await expect(
      db.teaProduct.create({
        data: {
          organizationId: secondId,
          slug: 'breakfast',
          title: 'Other supplier',
          description: 'Test',
          teaTypeId: typeId,
          originId: regionId,
        },
      }),
    ).resolves.toHaveProperty('id');
    await expect(
      db.teaProduct.create({
        data: {
          organizationId: firstId,
          slug: 'breakfast',
          title: 'Duplicate',
          description: 'Test',
          teaTypeId: typeId,
          originId: regionId,
        },
      }),
    ).rejects.toThrow();
  });
  it('retains and reserves old organization slugs', async () => {
    await db.organization.update({
      where: { id: firstId },
      data: { slug: 'first-renamed' },
    });
    expect(
      (await db.organizationSlug.findUnique({ where: { slug: 'first-demo' } }))
        ?.organizationId,
    ).toBe(firstId);
    await expect(
      db.organization.update({
        where: { id: secondId },
        data: { slug: 'first-demo' },
      }),
    ).rejects.toThrow();
  });
  it('retains old product slugs and prevents slug theft or owner reassignment', async () => {
    await db.teaProduct.update({
      where: { id: productId },
      data: { slug: 'renamed-breakfast' },
    });
    expect(
      (
        await db.teaProductSlug.findUnique({
          where: {
            organizationId_slug: { organizationId: firstId, slug: 'breakfast' },
          },
        })
      )?.productId,
    ).toBe(productId);
    await expect(
      db.teaProduct.create({
        data: {
          organizationId: firstId,
          slug: 'breakfast',
          title: 'Reused',
          description: 'Test',
          teaTypeId: typeId,
          originId: regionId,
        },
      }),
    ).rejects.toThrow();
    await expect(
      db.teaProduct.update({
        where: { id: productId },
        data: { organizationId: secondId },
      }),
    ).rejects.toThrow();
  });
  it('rejects cross-organization product media and missing owners', async () => {
    const media = await db.mediaAsset.create({
      data: {
        organizationId: secondId,
        storageKey: 'private/sentinel',
        mimeType: 'image/png',
        byteSize: 1,
        altText: 'Test private media',
      },
    });
    await expect(
      db.teaProductMedia.create({
        data: { organizationId: firstId, productId, mediaAssetId: media.id },
      }),
    ).rejects.toThrow();
    await expect(
      db.organizationMedia.create({
        data: {
          organizationId: firstId,
          mediaAssetId: media.id,
          purpose: 'LOGO',
        },
      }),
    ).rejects.toThrow();
    await expect(
      db.mediaAsset.create({
        data: {
          organizationId: randomUUID(),
          storageKey: 'missing-owner',
          mimeType: 'image/png',
          byteSize: 1,
          altText: 'Test',
        },
      }),
    ).rejects.toThrow();
  });
  it('keeps demos unverified and rejects publication without a date', async () => {
    await expect(
      db.organization.update({
        where: { id: firstId },
        data: { verificationStatus: 'VERIFIED', verifiedAt: new Date() },
      }),
    ).rejects.toThrow();
    await expect(
      db.organization.update({
        where: { id: firstId },
        data: { status: 'APPROVED' },
      }),
    ).rejects.toThrow();
  });
  it('rejects malformed slugs, invalid JSON specifications and negative media dimensions', async () => {
    await expect(
      db.organization.update({
        where: { id: firstId },
        data: { slug: '../unsafe' },
      }),
    ).rejects.toThrow();
    await expect(
      db.teaProduct.update({
        where: { id: productId },
        data: { specifications: [] },
      }),
    ).rejects.toThrow();
    await expect(
      sql.query('UPDATE "Region" SET "parentId" = id WHERE id = $1', [
        regionId,
      ]),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      db.mediaAsset.create({
        data: {
          organizationId: firstId,
          storageKey: 'invalid-size',
          mimeType: 'image/png',
          byteSize: -1,
          altText: 'Test',
        },
      }),
    ).rejects.toThrow();
  });
});
