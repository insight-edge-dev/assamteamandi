/**
 * S70 local demo content enrichment (opt-in, idempotent, reversible).
 *
 *   pnpm --filter @assam/api demo:enrich --confirm=ENRICH_LOCAL_DEMO_CONTENT
 *   pnpm --filter @assam/api demo:enrich --rollback --confirm=ROLLBACK_LOCAL_DEMO_CONTENT
 *
 * Writes only description/capability text on the eight fictional `isDemo`
 * organizations and description/specification text on their 24 teas, in the
 * separate S61B local demo database. It never touches the main project
 * database, accounts, grants, publication, review or verification state,
 * media, slugs or taxonomy. Original values are journaled in the private
 * fixture folder so rollback restores exactly what this script changed.
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parse } from 'dotenv';
import { Client } from 'pg';

const workspace = resolve(__dirname, '../../..');
const fixtures = join(workspace, 'tmp', 'local-ui-demo');
const statePath = join(fixtures, 'session.json');
const journalPath = join(fixtures, 'enrichment-journal.json');
const databaseName = /^assam_tea_mandi_s61b_[a-f0-9]{16}$/;

type OrgPlan = {
  id: string;
  slug: string;
  description: string;
  capabilities: string[];
};
type Journal = {
  version: 1;
  database: string;
  organizations: Record<
    string,
    { description: string; capabilities: string[] }
  >;
  products: Record<
    string,
    {
      description: string;
      specifications: Record<string, unknown>;
      title?: string;
    }
  >;
};

const disclaimer =
  'This is a fictional demonstration business on Assam Tea Mandi: it does not exist, holds no registrations or certifications, and cannot be contacted.';

const organizations: OrgPlan[] = [
  {
    id: '5f83d1b0-14a7-4d1c-96cd-119405b4d40f',
    slug: 'borpathar-leaf-works',
    description: `Borpathar Leaf Works is presented as a CTC tea factory near Dibrugarh, showing how a manufacturer can list its broken and dust grades for blenders and packers. The demonstration catalog covers BP, BOP and dust grades of Assam black tea. ${disclaimer}`,
    capabilities: [
      'CTC processing',
      'BP, BOP and dust grades',
      'Blending-grade supply',
      'Demonstration profile',
    ],
  },
  {
    id: '9f64b21e-3b62-41cb-b5a0-8d5ec2ad8ddd',
    slug: 'brahmaputra-tea-house',
    description: `Brahmaputra Tea House is presented as a Guwahati tea brand that also sells wholesale, illustrating how a brand describes a small range of orthodox green teas for retailers and cafés. ${disclaimer}`,
    capabilities: [
      'Orthodox green tea range',
      'Brand and wholesale',
      'Retail and café supply',
      'Demonstration profile',
    ],
  },
  {
    id: 'd7a9f236-8766-430c-878c-9a98f8290a5d',
    slug: 'jorhat-tea-traders',
    description: `Jorhat Tea Traders is presented as a distributor and wholesaler in Jorhat, showing how a trading business lists the CTC grades it moves to shops and regional resellers. ${disclaimer}`,
    capabilities: [
      'CTC grade distribution',
      'Wholesale lots',
      'Regional reseller supply',
      'Demonstration profile',
    ],
  },
  {
    id: 'dd27c888-01df-4919-be07-68f85311dbdb',
    slug: 'namrup-tea-collective',
    description: `Namrup Tea Collective is presented as an estate group near Namrup in Dibrugarh district, illustrating how growers offer orthodox whole-leaf black tea in bulk. ${disclaimer}`,
    capabilities: [
      'Orthodox whole leaf',
      'Estate-grown black tea',
      'Bulk lots',
      'Demonstration profile',
    ],
  },
  {
    id: 'dc1cbb07-4967-4795-a90f-20e13b9f1211',
    slug: 'sivasagar-leaf-company',
    description: `Sivasagar Leaf Company is presented as an estate with its own processing, showing how a grower-manufacturer lists orthodox green teas from Sivasagar. ${disclaimer}`,
    capabilities: [
      'Orthodox green tea',
      'Estate and processing',
      'Whole-leaf grades',
      'Demonstration profile',
    ],
  },
  {
    id: 'c017f923-7477-43bb-9ff4-d5d57778058b',
    slug: 'tezpur-tea-supply',
    description: `Tezpur Tea Supply is presented as a bulk supplier and distributor in Tezpur, illustrating how a supply business lists dependable CTC grades for blending and repacking. ${disclaimer}`,
    capabilities: [
      'Bulk CTC supply',
      'Distribution',
      'Repacking grades',
      'Demonstration profile',
    ],
  },
  {
    id: '88e64649-0992-4adb-99a9-d442feade568',
    slug: 'tinsukia-tea-exchange',
    description: `Tinsukia Tea Exchange is presented as a bulk supplier with an export focus, showing how a trading house describes CTC grades for overseas buyers. No export licences or credentials are claimed. ${disclaimer}`,
    capabilities: [
      'Bulk CTC grades',
      'Export-oriented trade',
      'Large lot sizes',
      'Demonstration profile',
    ],
  },
  {
    id: 'f5324789-7657-46f0-a700-00f2a49b8179',
    slug: 'upper-assam-tea-studio',
    description: `Upper Assam Tea Studio is presented as a small Jorhat brand and manufacturer, illustrating how an editorial tea label describes orthodox whole-leaf black teas. ${disclaimer}`,
    capabilities: [
      'Orthodox whole leaf',
      'Small-batch brand',
      'Brand and manufacturing',
      'Demonstration profile',
    ],
  },
];

type ProductRow = {
  id: string;
  slug: string;
  organizationId: string;
  title: string;
  description: string;
  specifications: Record<string, unknown>;
  teaType: string;
  grade: string | null;
  processing: string | null;
  origin: string;
};

/** Text derived only from the record's own type, grade, processing and origin. */
const prefixes: Record<string, string> = {
  '5f83d1b0-14a7-4d1c-96cd-119405b4d40f': 'Borpathar',
  '9f64b21e-3b62-41cb-b5a0-8d5ec2ad8ddd': 'Brahmaputra',
  'd7a9f236-8766-430c-878c-9a98f8290a5d': 'Jorhat',
  'dd27c888-01df-4919-be07-68f85311dbdb': 'Namrup',
  'dc1cbb07-4967-4795-a90f-20e13b9f1211': 'Sivasagar',
  'c017f923-7477-43bb-9ff4-d5d57778058b': 'Tezpur',
  '88e64649-0992-4adb-99a9-d442feade568': 'Tinsukia',
  'f5324789-7657-46f0-a700-00f2a49b8179': 'Upper Assam',
};

/** Distinct demo title from the stable slug, grade and processing, never the current title. */
function titleFor(row: ProductRow) {
  const prefix = prefixes[row.organizationId] ?? 'Demo';
  const tier = row.slug.startsWith('breakfast')
    ? 'breakfast'
    : row.slug.startsWith('everyday')
      ? 'everyday'
      : 'select';
  if (row.processing === 'ctc') {
    if (row.grade === 'Dust') return `${prefix} Quick-Brew CTC Dust`;
    if (row.grade === 'BOP') return `${prefix} Everyday CTC BOP`;
    return `${prefix} Breakfast CTC BP`;
  }
  if (row.teaType === 'green')
    return {
      breakfast: `${prefix} Morning Green`,
      everyday: `${prefix} Daily Green Leaf`,
      select: `${prefix} Select Green Whole Leaf`,
    }[tier];
  return {
    breakfast: `${prefix} Morning Orthodox`,
    everyday: `${prefix} Classic Orthodox Leaf`,
    select: `${prefix} Select Orthodox Whole Leaf`,
  }[tier];
}

function productPlan(row: ProductRow, supplier: string) {
  const title = titleFor(row);
  const ctc = row.processing === 'ctc';
  const green = row.teaType === 'green';
  const grade = row.grade ?? 'ungraded';
  const leaf = ctc
    ? grade === 'Dust'
      ? 'fine CTC dust particles'
      : grade === 'BOP'
        ? 'small, even CTC granules (broken orange pekoe)'
        : 'medium CTC granules (broken pekoe)'
    : green
      ? 'flat, unoxidised orthodox green leaf'
      : 'long, twisted orthodox whole leaf';
  const use = ctc
    ? grade === 'Dust'
      ? 'quick-brewing blends and tea bags'
      : 'strong milk tea and breakfast blends'
    : green
      ? 'light green tea served without milk'
      : 'full-leaf black tea brewed by the pot';
  const description = `${title} from ${supplier}, shown as ${leaf} from ${row.origin}, suited in principle to ${use}. Demonstration listing: no tasting results, laboratory data, prices or stock are claimed.`;
  const specifications = {
    ...row.specifications,
    Format: ctc
      ? grade === 'Dust'
        ? 'CTC dust (illustrative)'
        : 'CTC granules (illustrative)'
      : 'Loose whole leaf (illustrative)',
    'Leaf style': ctc
      ? `CTC ${grade}`
      : green
        ? 'Orthodox green, whole leaf'
        : 'Orthodox black, whole leaf',
    Packaging: 'Illustrative only; confirm directly with a real supplier',
    Availability: 'Demonstration only',
    Storage: 'Cool, dry and away from strong odours',
  };
  return { title, description, specifications };
}

async function target() {
  if (
    process.env.NODE_ENV !== 'development' ||
    process.env.DEPLOYMENT_ENV !== 'development' ||
    process.env.ASSAM_LOCAL_DEMO !== 'enabled'
  )
    throw new Error(
      'Run only in local development with ASSAM_LOCAL_DEMO=enabled.',
    );
  const config = parse(await readFile(join(workspace, '.env')));
  const project = new URL(config.DATABASE_URL ?? '');
  if (
    config.DEPLOYMENT_ENV !== 'development' ||
    !['localhost', '127.0.0.1'].includes(project.hostname) ||
    project.port !== '5433' ||
    project.pathname !== '/assam_tea_mandi'
  )
    throw new Error(
      'Expected the local project database configuration on port 5433.',
    );
  if (!existsSync(statePath))
    throw new Error('Provision the local demo first.');
  const state = JSON.parse(await readFile(statePath, 'utf8')) as {
    name?: string;
  };
  if (!state.name || !databaseName.test(state.name))
    throw new Error('Unexpected demo database name.');
  const demo = new URL(project.href);
  demo.hostname = '127.0.0.1';
  demo.pathname = '/' + state.name;
  if (demo.pathname === project.pathname)
    throw new Error('Refusing the main project database.');
  const maintenance = new URL(demo.href);
  maintenance.pathname = '/postgres';
  const admin = new Client({
    connectionString: maintenance.href,
    connectionTimeoutMillis: 5000,
  });
  await admin.connect();
  try {
    const marker = await admin.query(
      "SELECT shobj_description(oid, 'pg_database') AS marker FROM pg_database WHERE datname = $1",
      [state.name],
    );
    if (marker.rows[0]?.marker !== 'Assam Tea Mandi local demo ' + state.name)
      throw new Error('Demo database ownership marker does not match.');
  } finally {
    await admin.end();
  }
  return { url: demo.href, name: state.name };
}

async function products(db: Client) {
  const result = await db.query<ProductRow>(
    `SELECT p.id, p.slug, p."organizationId", p.title, p.description, p.specifications,
            t.slug AS "teaType", g.name AS grade, m.slug AS processing, r.name AS origin
       FROM "TeaProduct" p
       JOIN "TeaType" t ON t.id = p."teaTypeId"
       LEFT JOIN "Grade" g ON g.id = p."gradeId"
       LEFT JOIN "ProcessingMethod" m ON m.id = p."processingMethodId"
       JOIN "Region" r ON r.id = p."originId"
      WHERE p."organizationId" = ANY($1::uuid[])
      ORDER BY p."organizationId", p.slug`,
    [organizations.map((org) => org.id)],
  );
  return result.rows;
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

async function enrich(db: Client, name: string, dryRun = false) {
  const journal: Journal = existsSync(journalPath)
    ? (JSON.parse(await readFile(journalPath, 'utf8')) as Journal)
    : { version: 1, database: name, organizations: {}, products: {} };
  if (journal.database !== name)
    throw new Error('The journal belongs to a different demo database.');
  const changes: string[] = [];
  await db.query('BEGIN');
  try {
    for (const plan of organizations) {
      const found = await db.query<{
        slug: string;
        isDemo: boolean;
        publicName: string;
        description: string;
        capabilities: string[];
      }>(
        'SELECT slug, "isDemo", "publicName", description, capabilities FROM "Organization" WHERE id = $1 FOR UPDATE',
        [plan.id],
      );
      const org = found.rows[0];
      if (!org || org.slug !== plan.slug || !org.isDemo)
        throw new Error(
          `Demo organization ${plan.slug} is missing or not a demo record.`,
        );
      if (
        org.description === plan.description &&
        same(org.capabilities, plan.capabilities)
      )
        continue;
      journal.organizations[plan.id] ??= {
        description: org.description,
        capabilities: org.capabilities,
      };
      await db.query(
        'UPDATE "Organization" SET description = $2, capabilities = $3 WHERE id = $1',
        [plan.id, plan.description, plan.capabilities],
      );
      changes.push(`organization ${plan.slug}: description, capabilities`);
    }
    const names = new Map<string, string>();
    for (const row of (
      await db.query<{ id: string; publicName: string }>(
        'SELECT id, "publicName" FROM "Organization" WHERE id = ANY($1::uuid[])',
        [organizations.map((o) => o.id)],
      )
    ).rows)
      names.set(row.id, row.publicName);
    const rows = await products(db);
    if (rows.length !== 24)
      throw new Error(`Expected 24 demo teas, found ${rows.length}.`);
    for (const row of rows) {
      const plan = productPlan(row, names.get(row.organizationId)!);
      if (
        row.title === plan.title &&
        row.description === plan.description &&
        same(row.specifications, plan.specifications)
      )
        continue;
      journal.products[row.id] ??= {
        description: row.description,
        specifications: row.specifications,
      };
      // Entries journaled before titles were enriched still need the original title.
      journal.products[row.id]!.title ??= row.title;
      await db.query(
        'UPDATE "TeaProduct" SET title = $2, description = $3, specifications = $4 WHERE id = $1',
        [
          row.id,
          plan.title,
          plan.description,
          JSON.stringify(plan.specifications),
        ],
      );
      changes.push(
        `tea ${row.id} (${row.slug}): title, description, specifications`,
      );
    }
    if (dryRun) {
      // Preview only: discard every planned change and write no journal.
      await db.query('ROLLBACK');
      return changes.map((change) => `would change ${change}`);
    }
    // Journal first, then commit: a failed write leaves the database untouched.
    await writeFile(journalPath, JSON.stringify(journal, null, 2), {
      mode: 0o600,
    });
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
  return changes;
}

async function rollback(db: Client, name: string) {
  if (!existsSync(journalPath)) return ['nothing to roll back'];
  const journal = JSON.parse(await readFile(journalPath, 'utf8')) as Journal;
  if (journal.database !== name)
    throw new Error('The journal belongs to a different demo database.');
  const notes: string[] = [];
  await db.query('BEGIN');
  try {
    for (const [id, original] of Object.entries(journal.organizations)) {
      const plan = organizations.find((org) => org.id === id)!;
      const now = (
        await db.query<{ description: string; capabilities: string[] }>(
          'SELECT description, capabilities FROM "Organization" WHERE id = $1 AND "isDemo" FOR UPDATE',
          [id],
        )
      ).rows[0];
      if (
        now &&
        now.description === plan.description &&
        same(now.capabilities, plan.capabilities)
      ) {
        await db.query(
          'UPDATE "Organization" SET description = $2, capabilities = $3 WHERE id = $1',
          [id, original.description, original.capabilities],
        );
        notes.push(`restored organization ${plan.slug}`);
      } else
        notes.push(`left organization ${plan.slug}: changed since enrichment`);
    }
    for (const [id, original] of Object.entries(journal.products)) {
      await db.query(
        'UPDATE "TeaProduct" SET title = COALESCE($5, title), description = $2, specifications = $3 WHERE id = $1 AND "organizationId" = ANY($4::uuid[])',
        [
          id,
          original.description,
          JSON.stringify(original.specifications),
          organizations.map((org) => org.id),
          original.title ?? null,
        ],
      );
      notes.push(`restored tea ${id}`);
    }
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
  await writeFile(
    journalPath + '.rolled-back',
    JSON.stringify(journal, null, 2),
    { mode: 0o600 },
  );
  const { unlink } = await import('node:fs/promises');
  await unlink(journalPath);
  return notes;
}

async function main() {
  const args = process.argv.slice(2);
  const undo = args.includes('--rollback');
  const dryRun = args.includes('--dry-run');
  const expected = undo
    ? '--confirm=ROLLBACK_LOCAL_DEMO_CONTENT'
    : '--confirm=ENRICH_LOCAL_DEMO_CONTENT';
  // A dry run writes nothing, so it needs no confirmation; it still checks every guard.
  if (!dryRun && !args.includes(expected))
    throw new Error(`Add ${expected} to proceed (or --dry-run to preview).`);
  const { url, name } = await target();
  const db = new Client({
    connectionString: url,
    connectionTimeoutMillis: 5000,
  });
  await db.connect();
  try {
    const notes = undo
      ? await rollback(db, name)
      : await enrich(db, name, dryRun);
    process.stdout.write(
      `${undo ? 'Rollback' : dryRun ? 'Dry run' : 'Enrichment'} on local demo database ${name}: ${notes.length ? notes.length + ' change(s)' : 'already up to date'}\n` +
        notes.map((note) => `  - ${note}\n`).join(''),
    );
  } finally {
    await db.end();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Demo enrichment failed.'}\n`,
  );
  process.exitCode = 1;
});
