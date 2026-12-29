// Stand-in for the web app: no real page is rendered, only realistic timing.
// The delay also stands for a phone's slow download, because Nginx counts a
// connection as busy until its answer is finished.
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';

const timing = (url) => {
  if (url.startsWith('/_next/static/')) return [150, 30_000];
  if (/^\/(images|brand)\//.test(url)) return [300, 80_000];
  if (url.startsWith('/_next/image')) return [300, 40_000];
  if (url.startsWith('/api/')) return [80, 800];
  if (url.includes('_rsc=')) return [80, 6_000];
  return [250, 40_000];
};
createServer(async (request, response) => {
  const [delay, size] = timing(request.url);
  await wait(delay);
  const immutable = request.url.startsWith('/_next/');
  response.writeHead(200, {
    'content-length': size,
    // The same values Next.js sends for these paths.
    'cache-control': immutable
      ? 'public, max-age=31536000, immutable'
      : /^\/(images|brand)\//.test(request.url)
        ? 'public, max-age=0'
        : 'no-store',
  });
  response.end(Buffer.alloc(size));
}).listen(3400, '127.0.0.1');
