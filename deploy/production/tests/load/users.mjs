// Simulated visitors and attackers. Usage: node users.mjs '<scenario json>'
// Visitor: a browser with 6 connections (HTTP/1.1), a private cache and the
// request mix measured on production (34-49 requests for a first page).
import { Agent, request } from 'node:https';
import { setTimeout as wait } from 'node:timers/promises';

const plan = JSON.parse(process.argv[2]);
const host = 'assamteamandi.com';
const between = (low, high) => low + Math.random() * (high - low);
const many = (count, path) =>
  Array.from({ length: count }, (_, index) => path(index));

function send(agent, from, path, headers = {}) {
  return new Promise((resolve) => {
    const call = request(
      {
        host: '127.0.0.1',
        port: 8443,
        servername: host,
        rejectUnauthorized: false,
        localAddress: from,
        agent,
        path,
        headers: { host, cookie: process.env.GATE_COOKIE, ...headers },
      },
      (response) => {
        response.resume();
        response.on('end', () => resolve(response));
      },
    );
    call.on('error', () => resolve({ statusCode: 0, headers: {} }));
    call.end();
  });
}

const kinds = {};
function count(group, kind, status) {
  const entry = ((kinds[group] ??= {})[kind] ??= { sent: 0, refused: 0 });
  entry.sent += 1;
  if (status !== 200) entry.refused += 1;
}

async function visitor(group, from, index, { pages, arriveWithin, think }) {
  const agent = new Agent({ keepAlive: true, maxSockets: 6 });
  const cache = new Set();
  const get = async (kind, path, headers) => {
    if (cache.has(path)) return;
    const { statusCode, headers: answer } = await send(
      agent,
      from,
      path,
      headers,
    );
    count(group, kind, statusCode);
    if (/max-age=[1-9]/.test(answer['cache-control'] ?? '')) cache.add(path);
  };
  await wait(between(0, arriveWithin * 1000));
  for (let page = 0; page < pages; page += 1) {
    await get('page', page ? `/p${page}?_rsc=n${index}` : '/');
    await Promise.all([
      ...many(14, (n) => get('static', `/_next/static/chunks/${n}.js`)),
      ...many(6, (n) => get('picture', `/images/${n}.webp`)),
      ...many(4, (n) => get('resized', `/_next/image?url=${page}-${n}`)),
      ...many(3, (n) => get('api', `/api/v1/x${n}`)),
      ...many(14, (n) =>
        get('prefetch', `/l${n}?_rsc=${page}`, { 'next-router-prefetch': '1' }),
      ),
    ]);
    await wait(between(...think) * 1000);
  }
  agent.destroy();
}

/** As fast as the connections allow, for a fixed time. */
async function attacker(group, from, { seconds, connections, path, headers }) {
  const agent = new Agent({ keepAlive: true, maxSockets: connections });
  const end = Date.now() + seconds * 1000;
  await Promise.all(
    many(connections, async () => {
      while (Date.now() < end)
        count(
          group,
          'flood',
          (await send(agent, from, path, headers)).statusCode,
        );
    }),
  );
  agent.destroy();
}

const started = Date.now();
await Promise.all(
  Object.entries(plan).flatMap(([group, part]) =>
    part.attack
      ? [attacker(group, part.from, part.attack)]
      : many(part.users, (n) => visitor(group, part.from, n, part)),
  ),
);
const seconds = (Date.now() - started) / 1000;
for (const [group, entry] of Object.entries(kinds))
  for (const [kind, { sent, refused }] of Object.entries(entry))
    console.log(
      `  ${group.padEnd(9)} ${kind.padEnd(9)} sent ${String(sent).padStart(6)}  refused ${String(refused).padStart(6)}  passed/s ${((sent - refused) / seconds).toFixed(0)}`,
    );
