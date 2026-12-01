import { adminApplicationRequest } from '../../../../../lib/admin-session';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; target: string }> },
) {
  const { id, target } = await context.params;
  if (
    !/^[0-9a-f-]{36}$/i.test(id) ||
    (target !== 'current' && target !== 'proposed')
  )
    return new Response(null, { status: 404 });
  const upstream = await adminApplicationRequest(
    `media-reviews/${id}/content/${target}`,
  );
  const headers = {
    'Cache-Control': 'private, no-store',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'X-Content-Type-Options': 'nosniff',
  };
  if (!upstream.ok)
    return new Response('The private preview is unavailable.', {
      status: upstream.status,
      headers,
    });
  const type = upstream.headers.get('content-type')?.split(';')[0];
  if (!type || !['image/png', 'image/jpeg', 'application/pdf'].includes(type))
    return new Response('The private preview is unavailable.', {
      status: 502,
      headers,
    });
  return new Response(upstream.body, {
    headers: {
      ...headers,
      'Content-Type': type,
      ...(type === 'application/pdf' && {
        'Content-Disposition': 'attachment; filename="brochure.pdf"',
      }),
    },
  });
}
