import Link from 'next/link';
import { ArrowRight } from '@phosphor-icons/react/ssr';
import { processGuides } from '../exchange/guides';
import { PROCESS } from '../../lib/process-steps';
import { conceptImages } from '../../lib/tea-imagery';
import { LeafImage } from './media';
import m from './market.module.css';
import g from './guide.module.css';

/**
 * S78 M2 Knowledge Hub field guide.
 *
 * Static platform guidance, kept visibly separate from published CMS
 * articles: it is labelled "Platform guide", lives in code (no database
 * records), and uses only the general statements already shown elsewhere on
 * the platform (lib/process-steps.ts, components/exchange/guides.ts and the
 * reviewed S78 diagrams). No statistics, prices, dates or named sources are
 * claimed. Images are editorial illustrations and generated concept images,
 * each labelled.
 */
export function FieldGuide() {
  return (
    <section className={`${m.root} ${g.guide}`} aria-labelledby="guide-title">
      <div className={m.wrap}>
        <header className={g.head}>
          <p className={g.badge}>Platform guide · not a published article</p>
          <h2 id="guide-title" className={g.title}>
            A field guide to Assam black tea
          </h2>
          <p className={g.lede}>
            Simplified background for reading listings. It describes common
            practice, not any supplier. Ask suppliers to confirm the details of
            their own tea.
          </p>
          <nav aria-label="Field guide sections" className={g.toc}>
            <a href="#guide-process">How it is made</a>
            <a href="#guide-methods">CTC and orthodox</a>
            <a href="#guide-grades">Grades</a>
            <a href="#guide-tasting">Tasting</a>
          </nav>
        </header>

        <section
          id="guide-process"
          className={g.part}
          aria-labelledby="guide-process-title"
        >
          <p className={g.num} aria-hidden="true">
            01
          </p>
          <h3 id="guide-process-title" className={g.partTitle}>
            How black tea is made
          </h3>
          <ol className={g.steps}>
            {PROCESS.map((step, i) => (
              <li key={step.file}>
                {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static derivative */}
                <img
                  src={`/images/s78/ill/${step.file}-640.webp`}
                  width={640}
                  height={427}
                  alt={step.alt}
                  loading="lazy"
                  decoding="async"
                />
                <p className={g.stepName}>
                  <span aria-hidden="true">{i + 1}</span> {step.name}
                </p>
                <p className={g.stepText}>{step.text}</p>
              </li>
            ))}
          </ol>
          <p className={g.note}>
            Editorial illustrations, simplified. Equipment and the order of
            steps vary between factories.
          </p>
        </section>

        <section
          id="guide-methods"
          className={g.part}
          aria-labelledby="guide-methods-title"
        >
          <p className={g.num} aria-hidden="true">
            02
          </p>
          <h3 id="guide-methods-title" className={g.partTitle}>
            CTC and orthodox
          </h3>
          <div className={g.pair}>
            {(
              [
                ['ctc', conceptImages.ctcBp, '/teas?processing=ctc'],
                [
                  'orthodox',
                  conceptImages.orthodoxBlack,
                  '/teas?processing=orthodox',
                ],
              ] as const
            ).map(([key, image, href]) => {
              const guide = processGuides[key]!;
              return (
                <article key={key} className={g.method}>
                  <LeafImage
                    image={image}
                    sizes="(min-width: 56rem) 36rem, 92vw"
                    caption={`${image.caption}. Generated illustrative image.`}
                  />
                  <h4>{guide.title.replace(' in general', '')}</h4>
                  <ul>
                    {guide.points.map((pt) => (
                      <li key={pt}>{pt}</li>
                    ))}
                  </ul>
                  <Link prefetch={false} href={href} className={g.link}>
                    Browse {key === 'ctc' ? 'CTC' : 'orthodox'} teas
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </article>
              );
            })}
          </div>
        </section>

        <section
          id="guide-grades"
          className={g.part}
          aria-labelledby="guide-grades-title"
        >
          <p className={g.num} aria-hidden="true">
            03
          </p>
          <h3 id="guide-grades-title" className={g.partTitle}>
            What a grade tells you
          </h3>
          <figure className={g.wide}>
            <div className={g.wideFrame}>
              {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static derivative */}
              <img
                src="/images/s78/gen/grades-ladder-640.webp"
                srcSet="/images/s78/gen/grades-ladder-640.webp 640w, /images/s78/gen/grades-ladder-1200.webp 1200w"
                sizes="(min-width: 80rem) 76rem, 100vw"
                width={1200}
                height={600}
                alt="Six heaps of black tea on slate, from long twisted leaf on the left to fine dust on the right"
                loading="lazy"
                decoding="async"
              />
              <span className={g.tag}>Illustrative image</span>
            </div>
            <figcaption>
              From long whole leaf (left) to fine dust (right). Generated image;
              the heaps are not labelled samples.
            </figcaption>
          </figure>
          <dl className={g.grades}>
            <div>
              <dt>Whole leaf</dt>
              <dd>
                Orthodox leaf kept long and twisted. Some grades show tips.
              </dd>
            </div>
            <div>
              <dt>BP · Broken Pekoe</dt>
              <dd>Medium CTC granules, sometimes with flaky pieces.</dd>
            </div>
            <div>
              <dt>BOP · Broken Orange Pekoe</dt>
              <dd>Clean, even CTC granules. BP and BOP sizes can overlap.</dd>
            </div>
            <div>
              <dt>Dust</dt>
              <dd>The finest graded particles, quickest to brew.</dd>
            </div>
          </dl>
          <p className={g.note}>
            Grade describes particle size and form, not quality. Sizes vary by
            factory, so confirm the specification with the supplier.
          </p>
        </section>

        <section
          id="guide-tasting"
          className={`${g.part} ${g.tasting}`}
          aria-labelledby="guide-tasting-title"
        >
          <p className={g.num} aria-hidden="true">
            04
          </p>
          <h3 id="guide-tasting-title" className={g.partTitle}>
            How tasters compare teas
          </h3>
          <div className={g.tastingBody}>
            {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static derivative */}
            <img
              src="/images/s78/ill/process-08-tasting-640.webp"
              srcSet="/images/s78/ill/process-08-tasting-640.webp 640w, /images/s78/ill/process-08-tasting-1200.webp 1200w"
              sizes="(min-width: 56rem) 34rem, 92vw"
              width={640}
              height={427}
              alt="Illustration: three tasting bowls of tea liquor with dry leaf above and infused leaf below"
              loading="lazy"
              decoding="async"
            />
            <div>
              <p>
                Tasters brew each sample the same way and look at three things
                side by side: the dry leaf, the infused leaf and the liquor in
                the cup.
              </p>
              <p>
                Assam Tea Mandi does not taste, test or rate teas. Request
                samples and specifications directly from the supplier.
              </p>
              <Link prefetch={false} href="/teas" className={g.link}>
                Open the tea catalog
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}
