import { adminApplicationRequest } from '../../../../../../lib/admin-session';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; evidenceId: string }> },
) {
  const { id, evidenceId } = await context.params;
  if (![id, evidenceId].every((value) => /^[0-9a-f-]{36}$/i.test(value)))
    return new Response(null, { status: 404 });
  const upstream = await adminApplicationRequest(
    `changes/revisions/${id}/evidence/${evidenceId}`,
  );
  return new Response(upstream.ok ? upstream.body : null, {
    status: upstream.status,
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'X-Content-Type-Options': 'nosniff',
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="private-evidence"',
    },
  });
}
