import {
  ArrowRight,
  LockSimple,
  Prohibit,
  WarningCircle,
} from '@phosphor-icons/react/ssr';
import { getAccess, getContactOptions } from '../lib/api';
import { ContactButtons } from './contact-actions';
import ds from './ds/ds.module.css';
import styles from './ds/contact.module.css';

type Channel = 'WHATSAPP' | 'PHONE' | 'EMAIL' | 'WEBSITE';

/**
 * Supplier contact panel. Only channel kinds are fetched here; destinations
 * are released by the API after an authorised, confirmed request.
 */
export async function ContactOptions({
  demo,
  companySlug,
  productId,
  rateId,
}: {
  demo: boolean;
  companySlug: string;
  productId?: string;
  rateId?: string;
}) {
  let channels: Channel[] = [];
  let unavailable = false;
  if (!demo) {
    try {
      // Through lib/api: the visitor's own address is relayed, so visitors
      // never share one rate-limit budget (B-17).
      channels = (await getContactOptions(companySlug)).channels;
    } catch {
      unavailable = true;
    }
  }
  const phoneClosed =
    channels.length > 0 &&
    (await getAccess())?.phoneVerificationAvailable === false;
  const state = demo
    ? 'demo'
    : unavailable
      ? 'error'
      : channels.length
        ? 'open'
        : 'none';

  return (
    <aside
      id="contact-supplier"
      className={styles.panel}
      data-state={state}
      aria-labelledby="contact-title"
    >
      <div className={styles.head}>
        <span className={styles.icon} aria-hidden="true">
          {state === 'demo' ? (
            <Prohibit size={20} />
          ) : state === 'error' ? (
            <WarningCircle size={20} />
          ) : (
            <LockSimple size={20} />
          )}
        </span>
        <h2 id="contact-title">
          {state === 'demo'
            ? 'Contact unavailable'
            : state === 'error'
              ? 'Contact options unavailable'
              : state === 'none'
                ? 'No contact options yet'
                : rateId
                  ? 'Contact supplier'
                  : 'Connect with the supplier'}
        </h2>
        {state === 'demo' && (
          <span className={ds.badge} data-tone="demo">
            Demo listing
          </span>
        )}
      </div>

      {state === 'demo' && (
        <>
          <p className={styles.text}>
            <strong>
              This is a fictional demo company. It cannot be contacted.
            </strong>
          </p>
          <p className={styles.text}>
            Demo listings have no contact methods; nothing is sent from this
            page.
          </p>
        </>
      )}
      {state === 'error' && (
        <p className={styles.text}>
          Contact options could not be loaded. Please try again shortly.
        </p>
      )}
      {state === 'none' && (
        <p className={styles.text}>
          This supplier has no approved contact options available.
        </p>
      )}
      {state === 'open' && (
        <>
          <p className={styles.text}>
            Choose an approved contact method. Sign-in and account verification
            are required before details are shared.
          </p>
          {phoneClosed && (
            <p className={styles.text}>
              <strong>Early access:</strong> phone confirmation is not open yet,
              so only accounts that are already confirmed can complete a
              contact. Browsing stays open to everyone.
            </p>
          )}
          <ContactButtons
            companySlug={companySlug}
            productId={productId}
            rateId={rateId}
            channels={channels}
          />
        </>
      )}

      <details>
        <summary>About contact options</summary>
        {state === 'demo' && (
          <p className="pb-2">
            On a real supplier profile, contact works in three steps:
          </p>
        )}
        <ol>
          <li>Choose WhatsApp, phone, email or website.</li>
          <li>
            Sign in, then confirm your email, phone and professional purpose if
            you have not already.
          </li>
          <li>
            Confirm the contact. Only then is the approved destination shown to
            you.
          </li>
        </ol>
        <p className="mt-2 pb-3">
          Your personal details are not automatically shared with the supplier.
        </p>
      </details>
    </aside>
  );
}

/** Mobile shortcut under a detail page's header. */
export function ContactJump({ demo }: { demo: boolean }) {
  if (demo)
    return (
      <p className={styles.demoNote}>
        <Prohibit size={16} aria-hidden="true" />
        <span>
          <strong>Demo listing.</strong> This fictional supplier cannot be
          contacted.
        </span>
      </p>
    );
  return (
    <a href="#contact-supplier" className={`${ds.btn} ${ds.primary}`}>
      Contact options <ArrowRight size={16} aria-hidden="true" />
    </a>
  );
}
