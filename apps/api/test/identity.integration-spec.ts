import { randomUUID } from 'node:crypto';
import { createDatabaseClient } from '../src/database/client';

describe('additive identity and session schema', () => {
  const db = createDatabaseClient(process.env.TEST_DATABASE_URL!);
  const subject = randomUUID();
  const fields = {
    issuer: 'https://fixture.example.invalid/auth/v1',
    providerSubject: subject,
    fullName: 'Synthetic Test User',
    emailNormalized: 'identity-fixture@example.invalid',
    phoneE164: '+12025550100',
    emailVerifiedAt: new Date('2026-01-01T00:00:00Z'),
    phoneVerifiedAt: new Date('2026-01-01T00:00:00Z'),
  };
  beforeAll(() => {
    if (
      !new URL(process.env.TEST_DATABASE_URL!).pathname.startsWith(
        '/assam_tea_mandi_test_',
      )
    )
      throw new Error('Isolated test database required');
  });
  afterAll(async () => {
    await db.appUser.deleteMany({ where: { issuer: fields.issuer } });
    await db.phoneVerificationReservation.deleteMany({
      where: { issuer: fields.issuer },
    });
    await db.$disconnect();
  });
  it('maps a provider identity to a separate stable UUID', async () => {
    const user = await db.appUser.create({ data: fields });
    expect(user.id).not.toBe(subject);
    expect(user.status).toBe('ACTIVE');
    await expect(
      db.appUser.create({
        data: {
          ...fields,
          emailNormalized: 'second@example.invalid',
          phoneE164: '+12025550101',
        },
      }),
    ).rejects.toThrow();
  });
  it('rejects malformed names, unnormalized email and invalid phones', async () => {
    for (const override of [
      { fullName: ' ' },
      { emailNormalized: 'UPPER@example.invalid' },
      { phoneE164: '123' },
    ]) {
      await expect(
        db.appUser.create({
          data: {
            ...fields,
            providerSubject: randomUUID(),
            emailNormalized: `${randomUUID()}@example.invalid`,
            phoneE164: '+12025550102',
            ...override,
          },
        }),
      ).rejects.toThrow();
    }
  });
  it('deletes encrypted credentials when their server session is destroyed', async () => {
    const sid = `fixture-${randomUUID()}`;
    await db.webSession.create({
      data: {
        sid,
        sess: { cookie: {} },
        expire: new Date(Date.now() + 3600000),
        credential: {
          create: {
            providerSubject: subject,
            encryptedTokens: 'synthetic-encrypted-envelope',
            accessExpiresAt: new Date(Date.now() + 600000),
            expiresAt: new Date(Date.now() + 3600000),
          },
        },
      },
    });
    await db.webSession.delete({ where: { sid } });
    expect(
      await db.authCredential.findUnique({ where: { sessionId: sid } }),
    ).toBeNull();
  });
  it('prevents concurrent users from reserving the same phone even after local TTL', async () => {
    const data = {
      issuer: fields.issuer,
      phoneHash: 'a'.repeat(64),
      providerSubject: subject,
      createdAt: new Date('2026-01-01'),
      expiresAt: new Date('2026-01-02'),
    };
    await db.phoneVerificationReservation.create({ data });
    await expect(
      db.phoneVerificationReservation.create({
        data: { ...data, providerSubject: randomUUID() },
      }),
    ).rejects.toThrow();
    // Expiry is not evidence that the upstream pending phone_change was cleared.
    expect(
      (
        await db.phoneVerificationReservation.findMany({
          where: { phoneHash: data.phoneHash },
        })
      ).length,
    ).toBe(1);
  });
  it('requires purpose and isolates professional profiles by their user FK', async () => {
    const user = await db.appUser.findUniqueOrThrow({
      where: {
        issuer_providerSubject: {
          issuer: fields.issuer,
          providerSubject: subject,
        },
      },
    });
    const profile = await db.professionalProfile.create({
      data: { userId: user.id, purpose: 'SOURCING' },
    });
    expect(profile.companyName).toBeNull();
    await expect(
      db.professionalProfile.create({
        data: { userId: randomUUID(), purpose: 'OTHER' },
      }),
    ).rejects.toThrow();
  });
});
