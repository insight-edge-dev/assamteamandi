import Link from 'next/link';
import x from './exchange.module.css';

/**
 * S75 original diagrams. Each one explains a real rule or a general,
 * source-checked fact; none depicts a specific supplier's facility.
 */

/* ---------- District river: schematic, west to east, not to scale ---------- */

export const districtOrder = [
  { slug: 'guwahati', name: 'Guwahati', x: 70, y: 96, bank: 'south' },
  { slug: 'tezpur', name: 'Tezpur', x: 300, y: 44, bank: 'north' },
  { slug: 'jorhat', name: 'Jorhat', x: 520, y: 104, bank: 'south' },
  { slug: 'sivasagar', name: 'Sivasagar', x: 650, y: 112, bank: 'south' },
  { slug: 'dibrugarh', name: 'Dibrugarh', x: 800, y: 86, bank: 'south' },
  { slug: 'tinsukia', name: 'Tinsukia', x: 930, y: 98, bank: 'south' },
] as const;

const river =
  'M0 76C80 70 150 84 230 70S380 54 450 66 590 82 680 74 820 58 900 62 980 54 1000 50';

export function DistrictRiver({
  counts,
  highlight,
  linked = true,
  label = 'Tea districts along the Brahmaputra, west to east',
}: {
  counts?: Record<string, number>;
  highlight?: string;
  linked?: boolean;
  label?: string;
}) {
  return (
    <figure className={x.river} data-highlight={highlight ? 'true' : undefined}>
      <div className={x.riverFrame}>
        <svg
          viewBox="0 0 1000 150"
          aria-hidden="true"
          preserveAspectRatio="none"
          className={x.riverArt}
        >
          <path d={river} className={x.riverBank} />
          <path d={river} className={x.riverWater} pathLength={1} />
        </svg>
        <ol className={x.riverStops} aria-label={label}>
          {districtOrder.map((d) => {
            const total = counts?.[d.slug];
            const body = (
              <>
                <span className={x.riverDot} aria-hidden="true" />
                <span className={x.riverName}>{d.name}</span>
                {total !== undefined && (
                  <span className={x.riverCount}>
                    {total} {total === 1 ? 'supplier' : 'suppliers'}
                  </span>
                )}
              </>
            );
            return (
              <li
                key={d.slug}
                style={
                  {
                    '--x': `${d.x / 10}%`,
                    '--y': `${(d.y / 150) * 100}%`,
                  } as React.CSSProperties
                }
                data-bank={d.bank}
                data-active={highlight === d.slug ? 'true' : undefined}
                aria-current={highlight === d.slug ? 'location' : undefined}
              >
                {linked ? (
                  <Link
                    href={`/regions/${d.slug}`}
                    className={x.riverStop}
                    prefetch={false}
                  >
                    {body}
                  </Link>
                ) : (
                  <span className={x.riverStop}>{body}</span>
                )}
              </li>
            );
          })}
        </ol>
        <figcaption className={x.riverNote}>
          Schematic, not to scale. Markers show district names, not facility
          locations.
        </figcaption>
      </div>
    </figure>
  );
}

/* ---------- Grade scale: relative particle size, largest to finest ---------- */

const scale = [
  {
    slug: 'whole-leaf',
    name: 'Whole leaf',
    note: 'Orthodox leaf rolled into twisted strips',
    r: 0,
  },
  {
    slug: 'bp',
    name: 'BP',
    note: 'Broken pekoe: medium CTC granules in these listings',
    r: 7,
  },
  {
    slug: 'bop',
    name: 'BOP',
    note: 'Broken orange pekoe: small CTC granules in these listings',
    r: 5,
  },
  {
    slug: 'dust',
    name: 'Dust',
    note: 'The finest particles; quickest to brew',
    r: 1.6,
  },
] as const;

export function GradeScale({
  counts,
  highlight,
}: {
  counts?: Record<string, number>;
  highlight?: string;
}) {
  return (
    <ol className={x.scale} aria-label="Grades from largest to finest particle">
      {scale.map((g, i) => (
        <li
          key={g.slug}
          data-active={highlight === g.slug ? 'true' : undefined}
          aria-current={highlight === g.slug ? 'true' : undefined}
        >
          <svg viewBox="0 0 120 80" aria-hidden="true" className={x.scaleArt}>
            {g.r === 0
              ? Array.from({ length: 7 }, (_, k) => (
                  <path
                    key={k}
                    d={`M${14 + k * 14} ${62 - (k % 3) * 6}q${10 + (k % 2) * 6} -24 ${4 + k} -44`}
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    fill="none"
                  />
                ))
              : Array.from({ length: g.r > 4 ? 14 : 70 }, (_, k) => {
                  const cols = g.r > 4 ? 5 : 12;
                  const step = 110 / cols;
                  return (
                    <circle
                      key={k}
                      cx={
                        10 +
                        (k % cols) * step +
                        ((Math.floor(k / cols) % 2) * step) / 2
                      }
                      cy={18 + Math.floor(k / cols) * (g.r > 4 ? 16 : 9)}
                      r={g.r}
                      fill="currentColor"
                    />
                  );
                })}
          </svg>
          <span className={x.scaleStep} aria-hidden="true">
            {String(i + 1).padStart(2, '0')}
          </span>
          <strong>{g.name}</strong>
          <span>{g.note}</span>
          {counts && (
            <Link
              href={
                g.slug === 'whole-leaf'
                  ? '/teas?grade=whole-leaf'
                  : `/teas?grade=${g.slug}`
              }
              className={x.scaleLink}
              prefetch={false}
            >
              {counts[g.slug] ?? 0} listed
              <span className="sr-only"> {g.name} teas</span>
            </Link>
          )}
        </li>
      ))}
    </ol>
  );
}

/* ---------- Contact privacy: what a click does and does not send ---------- */

export function ContactPrivacy() {
  return (
    <figure className={x.privacy}>
      <ol className={x.privacySteps}>
        <li>
          <span className={x.privacyNode} data-kind="buyer" aria-hidden="true">
            You
          </span>
          <strong>Choose a supplier channel</strong>
          <span>WhatsApp, phone or email, as the supplier has enabled.</span>
        </li>
        <li>
          <span className={x.privacyNode} data-kind="gate" aria-hidden="true">
            Mandi
          </span>
          <strong>Sign in and verify once</strong>
          <span>
            Email and phone are confirmed before first contact. Your choice is
            restored after sign-in.
          </span>
        </li>
        <li>
          <span
            className={x.privacyNode}
            data-kind="supplier"
            aria-hidden="true"
          >
            Co.
          </span>
          <strong>You start the conversation</strong>
          <span>The supplier hears from you only when you contact them.</span>
        </li>
      </ol>
      <figcaption className={x.privacyRule}>
        Clicking a contact button does not send your phone number or email to
        the supplier. Contact analytics count clicks, not messages or personal
        details.
      </figcaption>
    </figure>
  );
}

/* ---------- Publication and verification: two separate tracks ---------- */

export function PublishTracks({
  publication,
  verification,
}: {
  publication?: 'published';
  verification?: 'verified' | 'not-verified';
}) {
  return (
    <div className={x.tracks}>
      <div className={x.track}>
        <p className={x.trackLabel}>Publication</p>
        <ol>
          <li>Private draft</li>
          <li>Submitted for review</li>
          <li data-on={publication === 'published' ? 'true' : undefined}>
            Approved and public
          </li>
        </ol>
      </div>
      <div className={x.track}>
        <p className={x.trackLabel}>Business verification</p>
        <ol>
          <li data-on={verification === 'not-verified' ? 'true' : undefined}>
            Not verified
          </li>
          <li>Documents under review</li>
          <li data-on={verification === 'verified' ? 'true' : undefined}>
            Business verified
          </li>
        </ol>
      </div>
      <p className={x.tracksNote}>
        An approved profile is not automatically a verified business. Each track
        is reviewed separately.
      </p>
    </div>
  );
}
