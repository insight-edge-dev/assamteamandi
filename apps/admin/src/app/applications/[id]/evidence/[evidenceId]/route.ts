import { adminApplicationRequest } from '../../../../../lib/admin-session';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; evidenceId: string }> },
) {
  const { id, evidenceId } = await context.params;
  if (![id, evidenceId].every((value) => /^[0-9a-f-]{36}$/i.test(value)))
    return new Response(null, { status: 404 });
  const upstream = await adminApplicationRequest(
    `applications/${id}/evidence/${evidenceId}`,
  );
  const headers = {
    'Cache-Control': 'private, no-store',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'X-Content-Type-Options': 'nosniff',
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': 'attachment; filename="private-evidence"',
  };
  if (!upstream.ok)
    return new Response('Private evidence is unavailable.', {
      status: upstream.status,
      headers,
    });
  return new Response(upstream.body, { headers });
}
