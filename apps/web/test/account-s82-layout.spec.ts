import { expect, test, type Page, type Route } from '@playwright/test';

/*
 * S82 regression: signed-in account pages must never scroll sideways.
 * docs/96 F-01: the section tabs scroll inside their own strip, but the
 * visually hidden "unread" text in the Notifications tab escaped that strip
 * and widened the whole page at 390px. Long names, addresses and titles are
 * used on purpose. UI fixtures only; every value is synthetic.
 */

const when = '2026-12-10T09:30:00.000Z';
const page1 = { page: 1, limit: 20, pages: 1 };
const longName =
  'Synthetic Buyer With An Unusually Long Registered Trading Name';
const longEmail =
  'synthetic.buyer.with.a.very.long.mailbox.name.for.layout@subdomain.example.invalid';
const me = {
  id: '7c1a2b14-5d6e-4f70-8a91-b2c3d4e5f601',
  fullName: longName,
  email: longEmail,
  phone: '+919800000001',
  emailVerified: true,
  phoneVerified: true,
  nextStep: 'ready',
  professionalProfile: {
    purpose: 'SOURCING',
    companyName: 'Synthetic Wholesale Importers and Blenders Private Limited',
    city: 'Thiruvananthapuram',
  },
};
const supplier = {
  slug: 'synthetic-supplier-with-a-long-slug',
  name: 'Synthetic Brahmaputra Valley Orthodox and CTC Leaf Works Cooperative',
  demo: true,
  location: 'Dibrugarh, Assam',
  verified: true,
  savedAt: when,
};
const tea = {
  company: supplier.slug,
  slug: 'synthetic-second-flush-tippy-golden-flowery-orange-pekoe',
  title:
    'Synthetic Second Flush Tippy Golden Flowery Orange Pekoe Special Reserve',
  supplier: { slug: supplier.slug, name: supplier.name },
  demo: true,
  savedAt: when,
};
const notice = (id: string, read: boolean) => ({
  id,
  type: 'PUBLICATION_APPROVED',
  category: 'ACCOUNT',
  title:
    'Your company profile Synthetic Brahmaputra Valley Leaf Works was approved',
  message:
    'The approved version of Synthetic Brahmaputra Valley Orthodox and CTC Leaf Works Cooperative is now public.',
  destination: '/account',
  createdAt: when,
  readAt: read ? when : null,
});
const sessions = [0, 1, 2, 3].map((index) => ({
  id: `session-${index}`,
  kind: index === 2 ? 'app' : 'browser',
  current: index === 0,
  createdAt: when,
  lastActiveAt: index === 2 ? null : when,
  expiresAt: '2026-12-30T09:30:00.000Z',
}));

const responses: Record<string, unknown> = {
  '/auth/status': {
    authenticationAvailable: true,
    sessionAvailable: true,
    phoneVerificationAvailable: true,
  },
  '/auth/context': {},
  '/me/overview': {
    savedSuppliers: { total: 12 },
    savedTeas: { total: 7 },
    contactActivity: {
      total: 1,
      items: [
        {
          id: 'a1',
          createdAt: when,
          channel: 'WHATSAPP',
          supplier: { slug: supplier.slug, name: supplier.name },
        },
      ],
    },
    notifications: { unread: 2, items: [notice('n1', false)] },
  },
  '/me/saved/suppliers?page=1': {
    ...page1,
    total: 1,
    items: [supplier],
    unavailable: 0,
  },
  '/me/saved/teas?page=1': { ...page1, total: 1, items: [tea], unavailable: 0 },
  '/me/contact-activity?page=1': {
    ...page1,
    total: 1,
    purpose: 'SOURCING',
    items: [
      {
        id: 'a1',
        createdAt: when,
        channel: 'WHATSAPP',
        fromRate: true,
        supplier: { slug: supplier.slug, name: supplier.name },
        tea: { slug: tea.slug, title: tea.title },
        teaUnavailable: false,
      },
    ],
  },
  '/me/notifications?page=1': {
    ...page1,
    total: 2,
    unread: 2,
    items: [notice('n1', false), notice('n2', false)],
  },
  '/me/security': {
    emailVerified: true,
    phoneVerified: true,
    emailChange: 'available',
    pendingEmailChange: null,
    sessions,
    events: [
      { type: 'PASSWORD_CHANGED', createdAt: when },
      { type: 'OTHER_SESSIONS_REVOKED', createdAt: when },
    ],
  },
  '/me/notification-preferences': {
    security: true,
    account: true,
    productUpdates: false,
    educationalUpdates: true,
  },
  '/me/deletion': {
    eligible: true,
    blockers: [],
    confirmation: 'DELETE MY ACCOUNT',
  },
};

async function relay(page: Page) {
  await page.route('**/api/account/**', async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace('/api/account', '') + url.search;
    if (path === '/auth/csrf')
      return route.fulfill({ json: { csrfToken: 'synthetic-layout-csrf' } });
    if (path === '/me') return route.fulfill({ json: me });
    if (path === '/me/notifications/unread-count')
      return route.fulfill({ json: { unread: 2 } });
    if (!(path in responses))
      throw new Error(`Unexpected layout fixture route ${path}`);
    await route.fulfill({ json: responses[path] });
  });
}

const pages = [
  '/account',
  '/account/profile',
  '/account/security',
  '/account/saved-suppliers',
  '/account/saved-teas',
  '/account/activity',
  '/account/notifications',
  '/account/preferences',
  '/account/privacy',
];

for (const width of [320, 360, 390, 430, 768, 1440]) {
  test(`S82 signed-in account pages do not scroll sideways at ${width}px`, async ({
    page,
  }) => {
    await relay(page);
    await page.setViewportSize({ width, height: 900 });
    for (const path of pages) {
      await page.goto(path);
      await expect(page.locator('main h1').first()).toBeVisible();
      // The unread badge is the element that used to escape the tab strip.
      await expect(
        page
          .getByRole('navigation', { name: 'Account sections' })
          .getByText('unread'),
      ).toHaveCount(1);
      const layout = await page.evaluate(() => {
        const viewport = document.documentElement.clientWidth;
        // Elements past the right edge that no scrolling or clipping
        // ancestor contains: these are what widen the page.
        const clipped = (element: Element) => {
          for (
            let node = element.parentElement;
            node;
            node = node.parentElement
          ) {
            if (node === document.body) return false;
            if (getComputedStyle(node).overflowX !== 'visible') return true;
          }
          return false;
        };
        const wide = [...document.body.querySelectorAll('*')].filter(
          (element) =>
            element.getBoundingClientRect().right > viewport + 1 &&
            !clipped(element),
        );
        // Innermost first: an element that contains no other offender.
        const culprits = wide
          .filter(
            (element) =>
              !wide.some(
                (other) => other !== element && element.contains(other),
              ),
          )
          .slice(0, 4)
          .map(
            (element) =>
              `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 40)}`,
          );
        return {
          page: document.documentElement.scrollWidth,
          viewport,
          culprits,
        };
      });
      expect(
        layout.page,
        `${path} is ${layout.page}px wide in a ${layout.viewport}px viewport (${layout.culprits.join(', ')})`,
      ).toBeLessThanOrEqual(layout.viewport);
    }
  });
}
