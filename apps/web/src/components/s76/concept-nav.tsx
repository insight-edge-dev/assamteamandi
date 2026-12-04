import Link from 'next/link';
import n from './concept-nav.module.css';

/**
 * Prototype header. The official logo is used unmodified: the reverse lockup
 * (with its own green field) on dark concepts, the horizontal lockup on
 * light ones. The phone menu is a <details> element, so it works without
 * JavaScript.
 */
export function ConceptNav({
  concept,
  tone,
  links,
  cta,
  className,
}: {
  concept: 'A' | 'B' | 'C';
  tone: 'dark' | 'light';
  links: [string, string][];
  cta: [string, string];
  className?: string;
}) {
  return (
    <header className={`${n.nav} ${className ?? ''}`} data-tone={tone}>
      <Link href="/design-lab/s76" className={n.badge}>
        Concept {concept}
        <span className={n.badgeNote}> · prototype</span>
      </Link>
      <Link href="/" className={n.logo} aria-label="Assam Tea Mandi home">
        {tone === 'dark' ? (
          // eslint-disable-next-line @next/next/no-img-element -- official logo, unmodified
          <img
            src="/brand/assam-tea-mandi/reverse.png"
            alt="Assam Tea Mandi"
            width={404}
            height={214}
            className={n.reverse}
          />
        ) : (
          <picture>
            <source
              media="(min-width: 48rem)"
              srcSet="/brand/assam-tea-mandi/horizontal.png"
              width={1353}
              height={402}
            />
            <img
              src="/brand/assam-tea-mandi/compact-horizontal.png"
              alt="Assam Tea Mandi"
              width={362}
              height={114}
              className={n.horizontal}
            />
          </picture>
        )}
      </Link>
      <nav aria-label="Main" className={n.links}>
        {links.map(([label, href]) => (
          <Link key={href} href={href}>
            {label}
          </Link>
        ))}
        <Link href={cta[1]} prefetch={false} className={n.cta}>
          {cta[0]}
        </Link>
      </nav>
      <details className={n.menu}>
        <summary>
          <span className={n.burger} aria-hidden="true" />
          Menu
        </summary>
        <nav aria-label="Main" className={n.sheet}>
          {links.map(([label, href]) => (
            <Link key={href} href={href}>
              {label}
            </Link>
          ))}
          <Link href={cta[1]} prefetch={false} className={n.sheetCta}>
            {cta[0]}
          </Link>
        </nav>
      </details>
    </header>
  );
}
