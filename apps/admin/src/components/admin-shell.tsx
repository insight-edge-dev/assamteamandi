import Link from 'next/link';
import type { AdminIdentity } from '../lib/admin-session';
import { logout } from '../app/dashboard/actions';

const futureModules = ['Users', 'Audit Logs', 'Settings'];

const sections = {
  dashboard: 'Dashboard',
  applications: 'Manufacturer applications',
  companies: 'Manufacturers',
  changes: 'Company changes',
  'media-reviews': 'Media review',
  'product-reviews': 'Product review',
  'rate-reviews': 'Rate Reviews',
  knowledge: 'Knowledge Hub',
  verifications: 'Business verification',
} as const;
type Section = keyof typeof sections;

function Navigation({ section }: { section: Section }) {
  return (
    <nav aria-label="Admin sections" className="space-y-1 text-sm">
      {Object.entries(sections).map(([item, label]) => (
        <Link
          key={item}
          aria-current={section === item ? 'page' : undefined}
          href={item === 'changes' ? '/changes/revisions' : `/${item}`}
          className={`block min-h-11 border-l-4 px-4 py-3 focus-visible:outline-2 focus-visible:outline-honey ${section === item ? 'border-honey bg-sage font-semibold text-forest' : 'border-transparent text-paper'}`}
        >
          {label}
        </Link>
      ))}
      {futureModules.map((name) => (
        <span
          key={name}
          aria-disabled="true"
          className="block min-h-11 px-5 py-3 text-sage/80"
          title="Available in a later milestone"
        >
          {name} <span className="sr-only">unavailable</span>
        </span>
      ))}
    </nav>
  );
}

export function AdminShell({
  admin,
  children,
  section = 'dashboard',
}: {
  admin: AdminIdentity;
  children: React.ReactNode;
  section?: Section;
}) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="hidden bg-forest px-4 py-6 text-paper lg:flex lg:flex-col">
        <div className="border-b border-sage/25 px-3 pb-6">
          <p className="font-display text-xl leading-tight">Assam Tea Mandi</p>
          <p className="mt-1 text-xs uppercase tracking-[.2em] text-honey">
            Operations
          </p>
        </div>
        <div className="mt-7 flex-1">
          <Navigation section={section} />
        </div>
        <div className="border-t border-sage/25 px-3 pt-5 text-xs text-sage">
          Internal workspace · S1 foundation
        </div>
      </aside>
      <div className="min-w-0">
        <header className="border-b border-forest/15 bg-white px-5 py-4 sm:px-8">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[.15em] text-forest/65">
                Operations / {sections[section]}
              </p>
              <p className="mt-1 font-display text-lg lg:hidden">
                Assam Tea Mandi
              </p>
            </div>
            <div className="flex items-center gap-4">
              <span className="hidden text-sm sm:inline">{admin.fullName}</span>
              <form action={logout}>
                <button className="min-h-11 border border-forest/25 px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-forest">
                  Sign out
                </button>
              </form>
            </div>
          </div>
          <details className="mt-3 lg:hidden">
            <summary className="min-h-11 cursor-pointer border border-forest/25 px-4 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-forest">
              Sections
            </summary>
            <div className="mt-2 bg-forest p-2 text-paper">
              <Navigation section={section} />
            </div>
          </details>
        </header>
        <main
          id="main"
          className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:py-12"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
