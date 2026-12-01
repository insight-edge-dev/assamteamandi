import { readRelayConfig, relayIdentity } from '@assam/config/ingress.cjs';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const headers = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  let response: Response;
  try {
    const ingress = readRelayConfig(process.env);
    response = await fetch(
      `${ingress?.api ?? process.env.API_BASE_URL ?? 'http://localhost:4000'}/v1/knowledge/articles/${encodeURIComponent(slug)}/cover`,
      {
        headers: relayIdentity(request.headers, ingress),
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      },
    );
  } catch {
    return new Response(null, { status: 503, headers });
  }
  const mime = response.headers.get('content-type') ?? '';
  if (!response.ok || !['image/png', 'image/jpeg'].includes(mime)) {
    void response.body?.cancel().catch(() => {});
    return new Response(null, {
      status: response.status === 404 ? 404 : 503,
      headers,
    });
  }
  return new Response(response.body, {
    headers: { ...headers, 'Content-Type': mime },
  });
}
