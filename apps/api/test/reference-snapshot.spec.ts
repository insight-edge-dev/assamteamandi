import {
  LOCAL_REFERENCE_SNAPSHOT,
  referenceSnapshotEnabled,
  snapshotPage,
} from '../src/rates/reference-rate-snapshot';
import type { ReferenceRateQueryDto } from '../src/rates/reference-rate.dto';

const query = (over: Partial<ReferenceRateQueryDto> = {}) =>
  ({
    period: 'current',
    sort: 'recent',
    page: 1,
    limit: 25,
    ...over,
  }) as ReferenceRateQueryDto;

describe('local reference snapshot', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('is enabled only in local development, never in test, staging or production', () => {
    const cases: [Record<string, string | undefined>, boolean][] = [
      [{ NODE_ENV: 'development', DEPLOYMENT_ENV: 'development' }, true],
      [{ NODE_ENV: 'development', DEPLOYMENT_ENV: undefined }, true],
      [{ NODE_ENV: 'production', DEPLOYMENT_ENV: 'production' }, false],
      [{ NODE_ENV: 'production', DEPLOYMENT_ENV: undefined }, false],
      [{ NODE_ENV: 'production', DEPLOYMENT_ENV: 'development' }, false],
      [{ NODE_ENV: 'development', DEPLOYMENT_ENV: 'production' }, false],
      [{ NODE_ENV: 'development', DEPLOYMENT_ENV: 'staging' }, false],
      [{ NODE_ENV: 'test', DEPLOYMENT_ENV: 'test' }, false],
      [{ NODE_ENV: undefined, DEPLOYMENT_ENV: 'development' }, false],
      [
        {
          NODE_ENV: 'development',
          DEPLOYMENT_ENV: 'development',
          REFERENCE_RATE_SNAPSHOT: 'disabled',
        },
        false,
      ],
    ];
    for (const [env, expected] of cases) {
      process.env = { ...saved };
      for (const [key, value] of Object.entries(env)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      if (!('REFERENCE_RATE_SNAPSHOT' in env))
        delete process.env.REFERENCE_RATE_SNAPSHOT;
      expect([env, referenceSnapshotEnabled()]).toEqual([env, expected]);
    }
  });

  it('holds exactly the ten owner-supplied prices', () => {
    expect(
      LOCAL_REFERENCE_SNAPSHOT.map((r) => [
        r.lotCode,
        r.gradeCode,
        r.priceInrPerKg,
      ]),
    ).toEqual([
      ['ATS01', 'BPS', '176.00'],
      ['ATS05', 'BOP', '370.00'],
      ['ATS22', 'BOPSM', '257.00'],
      ['ATS39', 'BOPSM1', '166.00'],
      ['ATS40', 'BP', '257.00'],
      ['ATS49', 'BP1', '159.00'],
      ['ATS50', 'PF', '308.00'],
      ['ATS54', 'PF1', '177.00'],
      ['ATS55', 'OF', '230.00'],
      ['ATS64', 'D', '227.00'],
    ]);
  });

  it('is current through 8 December inclusive and only past from 9 December', () => {
    for (const day of ['2026-12-02', '2026-12-07', '2026-12-08']) {
      const page = snapshotPage(query(), day);
      expect(page.total).toBe(10);
      expect(page.items.every((r) => r.current)).toBe(true);
      expect(page.summary).toMatchObject({
        total: 10,
        minPrice: '159.00',
        maxPrice: '370.00',
        validFrom: '2026-12-02',
        validUntil: '2026-12-08',
      });
    }
    expect(snapshotPage(query(), '2026-12-01').total).toBe(0);
    const after = snapshotPage(query(), '2026-12-09');
    expect(after.total).toBe(0);
    expect(after.summary.total).toBe(0);
    const past = snapshotPage(query({ period: 'past' }), '2026-12-09');
    expect(past.total).toBe(10);
    expect(past.items.some((r) => r.current)).toBe(false);
    expect(snapshotPage(query({ period: 'past' }), '2026-12-07').total).toBe(0);
  });

  it('filters, searches and sorts like the database path', () => {
    const day = '2026-12-07';
    const asc = snapshotPage(query({ sort: 'price-asc' }), day).items;
    expect(asc.map((r) => r.priceInrPerKg)).toEqual(
      [...asc.map((r) => r.priceInrPerKg)].sort((a, b) => +a - +b),
    );
    expect(asc[0]).toMatchObject({ lotCode: 'ATS49', priceInrPerKg: '159.00' });
    const desc = snapshotPage(query({ sort: 'price-desc' }), day).items;
    expect(desc[0]).toMatchObject({
      lotCode: 'ATS05',
      priceInrPerKg: '370.00',
    });
    expect(
      snapshotPage(query({ q: 'ats54' }), day).items.map((r) => r.lotCode),
    ).toEqual(['ATS54']);
    expect(
      snapshotPage(query({ grade: 'bopsm' }), day).items.map((r) => r.lotCode),
    ).toEqual(['ATS22']);
    expect(
      snapshotPage(query({ min: 250, max: 300 }), day).items.map(
        (r) => r.lotCode,
      ),
    ).toEqual(['ATS22', 'ATS40']);
    expect(snapshotPage(query({ type: 'green' }), day).total).toBe(0);
    expect(snapshotPage(query({ limit: 4, page: 3 }), day).items).toHaveLength(
      2,
    );
    expect(() => snapshotPage(query({ min: 300, max: 200 }), day)).toThrow();
    const ids = snapshotPage(query(), day).items.map((r) => r.id);
    expect(new Set(ids).size).toBe(10);
  });
});
