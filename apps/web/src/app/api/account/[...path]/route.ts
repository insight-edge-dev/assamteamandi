import { readRelayConfig, relayIdentity } from '@assam/config/ingress.cjs';

const allowed: Record<string, readonly string[]> = {
  'auth/status': ['GET'],
  'auth/context': ['GET'],
  'auth/csrf': ['GET'],
  'auth/register': ['POST'],
  'auth/login': ['POST'],
  'auth/logout': ['POST'],
  'auth/email/resend': ['POST'],
  'auth/email/confirm-link': ['POST'],
  'auth/phone/request': ['POST'],
  'auth/phone/resend': ['POST'],
  'auth/phone/verify': ['POST'],
  'auth/recovery/request': ['POST'],
  'auth/recovery/confirm-link': ['POST'],
  'auth/email-change/confirm-link': ['POST'],
  me: ['GET', 'PATCH'],
  'me/bootstrap': ['POST'],
  'me/professional-profile': ['PUT'],
  // S82 buyer account (see apps/api/src/account).
  'me/overview': ['GET'],
  'me/saved/state': ['GET'],
  'me/saved/suppliers': ['GET'],
  'me/saved/teas': ['GET'],
  'me/contact-activity': ['GET'],
  'me/notifications': ['GET'],
  'me/notifications/unread-count': ['GET'],
  'me/notifications/read-all': ['POST'],
  'me/notification-preferences': ['GET', 'PUT'],
  'me/security': ['GET'],
  'me/security/password': ['POST'],
  'me/security/email/request': ['POST'],
  'me/security/email/cancel': ['POST'],
  'me/security/phone/request': ['POST'],
  'me/security/phone/verify': ['POST'],
  'me/security/sessions/revoke-others': ['POST'],
  'me/deletion': ['GET', 'POST'],
  'contact/intents': ['POST'],
  'studio/organizations': ['GET', 'POST'],
};
const pagedReads = new Set([
  'me/saved/state',
  'me/saved/suppliers',
  'me/saved/teas',
  'me/contact-activity',
  'me/notifications',
]);
const privacy = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};
function failure(status: number, code: string) {
  return Response.json({ error_code: code }, { status, headers: privacy });
}
async function proxy(
  req: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const endpoint = path.join('/');
  const contactRoute =
    /^contact\/intents\/[0-9a-f-]{36}(?:\/(claim|cancel|resolve))?$/.exec(
      endpoint,
    );
  const dynamicAllowed =
    contactRoute &&
    (contactRoute[1] ? req.method === 'POST' : req.method === 'GET');
  const studioAllowed =
    /^studio\/organizations\/[0-9a-f-]{36}$/.test(endpoint) &&
    ['GET', 'PATCH'].includes(req.method);
  const studioProductCollection =
    /^studio\/organizations\/[0-9a-f-]{36}\/products$/.test(endpoint) &&
    ['GET', 'POST'].includes(req.method);
  const studioProductItem =
    /^studio\/organizations\/[0-9a-f-]{36}\/products\/[0-9a-f-]{36}$/.test(
      endpoint,
    ) && ['PATCH', 'DELETE'].includes(req.method);
  const studioProductSubmit =
    /^studio\/organizations\/[0-9a-f-]{36}\/products\/[0-9a-f-]{36}\/submit$/.test(
      endpoint,
    ) && req.method === 'POST';
  const studioRates =
    /^studio\/organizations\/[0-9a-f-]{36}\/rates(?:\/([0-9a-f-]{36})(?:\/(submit|withdraw|unpublish))?)?$/.exec(
      endpoint,
    );
  const studioRateAllowed =
    studioRates &&
    (studioRates[2]
      ? req.method === 'POST'
      : studioRates[1]
        ? ['PATCH', 'DELETE'].includes(req.method)
        : ['GET', 'POST'].includes(req.method));
  const studioContacts =
    /^studio\/organizations\/[0-9a-f-]{36}\/contacts$/.test(endpoint) &&
    req.method === 'GET';
  const studioContactItem =
    /^studio\/organizations\/[0-9a-f-]{36}\/contacts\/(WHATSAPP|PHONE|EMAIL|WEBSITE)$/.test(
      endpoint,
    ) && req.method === 'PUT';
  const studioClassifications =
    /^studio\/organizations\/[0-9a-f-]{36}\/classifications$/.test(endpoint) &&
    ['GET', 'PUT'].includes(req.method);
  const studioRevision =
    /^studio\/organizations\/[0-9a-f-]{36}\/revision$/.test(endpoint) &&
    ['GET', 'PUT'].includes(req.method);
  const studioEvidence =
    /^studio\/organizations\/[0-9a-f-]{36}\/evidence$/.test(endpoint) &&
    ['GET', 'POST'].includes(req.method);
  const studioVerification =
    /^studio\/organizations\/[0-9a-f-]{36}\/verification$/.test(endpoint) &&
    ['GET', 'POST'].includes(req.method);
  const studioSubmit =
    /^studio\/organizations\/[0-9a-f-]{36}\/submit$/.test(endpoint) &&
    req.method === 'POST';
  const studioMedia =
    /^studio\/organizations\/[0-9a-f-]{36}\/media$/.test(endpoint) &&
    ['GET', 'POST'].includes(req.method);
  const studioMediaItem =
    /^studio\/organizations\/[0-9a-f-]{36}\/media\/[0-9a-f-]{36}$/.test(
      endpoint,
    ) && req.method === 'DELETE';
  const studioMediaOrder =
    /^studio\/organizations\/[0-9a-f-]{36}\/media\/[0-9a-f-]{36}\/order$/.test(
      endpoint,
    ) && req.method === 'PATCH';
  const studioMediaSubmit =
    /^studio\/organizations\/[0-9a-f-]{36}\/media\/[0-9a-f-]{36}\/submit$/.test(
      endpoint,
    ) && req.method === 'POST';
  const studioMediaContent =
    /^studio\/organizations\/[0-9a-f-]{36}\/media\/[0-9a-f-]{36}\/content$/.test(
      endpoint,
    ) && req.method === 'GET';
  const slugPart = '[a-z0-9]+(?:-[a-z0-9]+)*';
  const savedItem =
    (new RegExp(`^me/saved/suppliers/${slugPart}$`).test(endpoint) ||
      new RegExp(`^me/saved/teas/${slugPart}/${slugPart}$`).test(endpoint)) &&
    ['PUT', 'DELETE'].includes(req.method);
  const accountAction =
    (/^me\/notifications\/[0-9a-f-]{36}\/read$/.test(endpoint) ||
      /^me\/security\/sessions\/[A-Za-z0-9_-]{1,120}\/revoke$/.test(
        endpoint,
      )) &&
    req.method === 'POST';
  const studioContactAvailability =
    /^studio\/organizations\/[0-9a-f-]{36}\/contacts\/(WHATSAPP|PHONE|EMAIL|WEBSITE)\/availability$/.test(
      endpoint,
    ) && req.method === 'PUT';
  if (
    !allowed[endpoint]?.includes(req.method) &&
    !savedItem &&
    !accountAction &&
    !studioContactAvailability &&
    !dynamicAllowed &&
    !studioAllowed &&
    !studioProductCollection &&
    !studioProductItem &&
    !studioProductSubmit &&
    !studioRateAllowed &&
    !studioContacts &&
    !studioContactItem &&
    !studioClassifications &&
    !studioRevision &&
    !studioEvidence &&
    !studioVerification &&
    !studioSubmit &&
    !studioMedia &&
    !studioMediaItem &&
    !studioMediaOrder &&
    !studioMediaSubmit &&
    !studioMediaContent
  )
    return failure(404, 'NOT_FOUND');
  const base = new URL(process.env.API_BASE_URL ?? 'http://localhost:4000');
  const production = ['production', 'staging'].includes(
    process.env.DEPLOYMENT_ENV ?? process.env.NODE_ENV ?? '',
  );
  if (
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    base.pathname !== '/' ||
    !['http:', 'https:'].includes(base.protocol) ||
    (base.protocol !== 'https:' &&
      (production || !['localhost', '127.0.0.1'].includes(base.hostname)))
  )
    return failure(503, 'AUTH_NOT_CONFIGURED');
  // Only paged account reads take a query, and only plain parameters.
  const search = new URL(req.url).search;
  const query =
    req.method === 'GET' &&
    pagedReads.has(endpoint) &&
    /^\?[A-Za-z0-9=&,%/_-]{1,1200}$/.test(search)
      ? search
      : '';
  const headers = new Headers({ Accept: 'application/json' });
  const ingress = readRelayConfig(process.env);
  for (const [name, value] of Object.entries(
    relayIdentity(req.headers, ingress),
  ))
    headers.set(name, value);
  const cookie = req.headers
    .get('cookie')
    ?.split(';')
    .filter((value) => /^\s*(atm_sid|__Host-atm_sid)=/.test(value))
    .join(';');
  if (cookie) headers.set('cookie', cookie);
  const binaryUpload = (studioEvidence || studioMedia) && req.method === 'POST';
  if (req.method !== 'GET') {
    const contentType = req.headers.get('content-type') ?? '';
    if (
      binaryUpload
        ? !/^multipart\/form-data; boundary=[A-Za-z0-9_-]{1,70}$/.test(
            contentType,
          )
        : contentType.split(';')[0] !== 'application/json'
    )
      return failure(415, 'INVALID_REQUEST');
    const origin = req.headers.get('origin');
    if (
      !origin ||
      origin !==
        new URL(process.env.WEB_BASE_URL ?? 'http://localhost:3000').origin
    )
      return failure(403, 'CSRF_REJECTED');
    headers.set('origin', origin);
    headers.set('x-csrf-token', req.headers.get('x-csrf-token') ?? '');
    headers.set(
      'Content-Type',
      binaryUpload ? contentType : 'application/json',
    );
  }
  let body: string | ArrayBuffer | undefined;
  if (req.method !== 'GET') {
    const reader = req.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    const maxSize = binaryUpload ? 10 * 1024 * 1024 + 65536 : 16384;
    const declared = Number(req.headers.get('content-length'));
    if (declared > maxSize) return failure(413, 'INVALID_REQUEST');
    if (reader)
      while (true) {
        const result = await reader.read();
        if (result.done) break;
        size += result.value.length;
        if (size > maxSize) {
          await reader.cancel();
          return failure(413, 'INVALID_REQUEST');
        }
        chunks.push(result.value);
      }
    const contents = Buffer.concat(chunks);
    body = binaryUpload
      ? Uint8Array.from(contents).buffer
      : contents.toString('utf8');
  }
  try {
    const upstream = await fetch(
      new URL(`/v1/${endpoint}${query}`, ingress?.api ?? base),
      {
        method: req.method,
        headers,
        body,
        redirect: 'manual',
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      },
    );
    if (upstream.status >= 300 && upstream.status < 400)
      return failure(502, 'AUTH_PROVIDER_UNAVAILABLE');
    if (studioMediaContent && upstream.ok) {
      const mimeType = upstream.headers.get('content-type') ?? '';
      if (
        !['image/jpeg', 'image/png', 'application/pdf'].includes(
          mimeType.split(';')[0] ?? '',
        )
      )
        return failure(502, 'INVALID_MEDIA_RESPONSE');
      const contentHeaders = new Headers({
        ...privacy,
        'Content-Type': mimeType,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      });
      if (mimeType.startsWith('application/pdf'))
        contentHeaders.set(
          'Content-Disposition',
          'attachment; filename="brochure.pdf"',
        );
      return new Response(await upstream.arrayBuffer(), {
        status: upstream.status,
        headers: contentHeaders,
      });
    }
    const responseHeaders = new Headers({
      ...privacy,
      'Content-Type': 'application/json',
    });
    for (const value of upstream.headers.getSetCookie())
      if (/^(atm_sid|__Host-atm_sid)=/.test(value))
        responseHeaders.append('Set-Cookie', value);
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return failure(503, 'AUTH_PROVIDER_UNAVAILABLE');
  }
}
export {
  proxy as GET,
  proxy as POST,
  proxy as PUT,
  proxy as PATCH,
  proxy as DELETE,
};
