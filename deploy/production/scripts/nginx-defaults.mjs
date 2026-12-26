// Shared-Nginx safety check. Reads `nginx -T` dumps and proves that enabling
// the ATM sites changed nothing for any other site on the host:
// - the default (first or default_server) server of every listen socket that
//   existed before is the same server afterwards;
// - no new listen socket appeared (an IPv6 socket nobody used before would
//   make an ATM block the default for it);
// - every non-ATM server block is identical before and after;
// - ATM blocks use only assamteamandi.com names and plain listen options.
//
//   nginx -T > before.txt   (before the change)
//   nginx -T > after.txt    (after "nginx -t" succeeds, before any reload)
//   node nginx-defaults.mjs before.txt after.txt
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const atmName = /(^|\.)assamteamandi\.com$/;

function tokens(text) {
  const out = [];
  const re = /#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[{};]|[^\s{};"'#]+/g;
  for (const [token] of text.matchAll(re))
    if (!token.startsWith('#')) out.push(token.replace(/^["']|["']$/g, ''));
  return out;
}

/**
 * HTTP server blocks in configuration order. `nginx -T` prints every included
 * file as its own top-level section, so a server block counts when its parent
 * is http{} or the top level of a file section (not stream{} or mail{}).
 */
export function servers(text) {
  const list = [];
  const stack = [];
  let words = [];
  let current = null;
  for (const token of tokens(text)) {
    if (token === '{') {
      stack.push(words[0] ?? '');
      const parent = stack.at(-2);
      if (
        words[0] === 'server' &&
        (parent === undefined || parent === 'http')
      ) {
        current = { listen: [], names: [], body: [] };
        list.push(current);
      }
      words = [];
    } else if (token === '}') {
      const closed = stack.pop();
      if (
        closed === 'server' &&
        (stack.length === 0 || stack.at(-1) === 'http')
      )
        current = null;
      words = [];
    } else if (token === ';') {
      if (current && stack.at(-1) === 'server') {
        if (words[0] === 'listen') current.listen.push(words.slice(1));
        if (words[0] === 'server_name') current.names.push(...words.slice(1));
      }
      if (current) current.body.push(words.join(' '));
      words = [];
    } else words.push(token);
  }
  return list;
}

function socket(address) {
  if (/^\d+$/.test(address)) return `0.0.0.0:${address}`;
  if (/^\[.*\]$/.test(address)) return `${address}:80`;
  if (/^\[.*\]:\d+$/.test(address) || /:\d+$/.test(address))
    return address.replace(/^\*:/, '0.0.0.0:');
  return `${address}:80`;
}

/** socket -> label of its default server. */
export function defaults(list) {
  const result = new Map();
  for (const server of list) {
    const label = server.names[0] ?? '(no server_name)';
    for (const [address, ...options] of server.listen) {
      const key = socket(address);
      if (options.includes('default_server') || options.includes('default'))
        result.set(key, `${label} [default_server]`);
      else if (!result.has(key)) result.set(key, label);
    }
  }
  return result;
}

const isAtm = (server) =>
  server.names.length > 0 && server.names.every((name) => atmName.test(name));
const fingerprint = (server) => JSON.stringify(server);

export function compare(beforeText, afterText) {
  const issues = [];
  if (!servers(beforeText).length || !servers(afterText).length)
    issues.push('no server blocks found: pass complete `nginx -T` dumps');
  const before = servers(beforeText);
  const after = servers(afterText);
  const beforeDefaults = defaults(before);
  const afterDefaults = defaults(after);
  for (const [key, label] of beforeDefaults)
    if (afterDefaults.get(key) !== label)
      issues.push(`default server changed on ${key}`);
  for (const key of afterDefaults.keys())
    if (!beforeDefaults.has(key)) issues.push(`new listen socket ${key}`);
  const others = (list) =>
    list.filter((server) => !isAtm(server)).map(fingerprint);
  if (JSON.stringify(others(before)) !== JSON.stringify(others(after)))
    issues.push('a non-ATM server block changed');
  for (const server of after) {
    const mentionsAtm = server.names.some((name) => atmName.test(name));
    if (mentionsAtm && !isAtm(server))
      issues.push(
        `server block mixes ATM and other names: ${server.names.join(' ')}`,
      );
    if (!isAtm(server)) continue;
    for (const [, ...options] of server.listen) {
      const extra = options.filter((option) => option !== 'ssl');
      if (extra.length)
        issues.push(
          `ATM listen option not allowed (${extra.join(' ')}) in ${server.names[0]}`,
        );
    }
  }
  return {
    issues,
    atmServersBefore: before.filter(isAtm).length,
    atmServers: after.filter(isAtm).length,
    sockets: Object.fromEntries(afterDefaults),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [beforeFile, afterFile] = process.argv.slice(2);
  if (!beforeFile || !afterFile) {
    console.error(
      'usage: nginx-defaults.mjs <nginx -T before> <nginx -T after>',
    );
    process.exit(2);
  }
  const result = compare(
    readFileSync(beforeFile, 'utf8'),
    readFileSync(afterFile, 'utf8'),
  );
  console.log(
    JSON.stringify(
      {
        outcome: result.issues.length ? 'BLOCKED' : 'NO_IMPACT_ON_OTHER_SITES',
        ...result,
      },
      null,
      2,
    ),
  );
  if (result.issues.length) process.exitCode = 1;
}
