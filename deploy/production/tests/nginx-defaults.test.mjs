import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { compare, servers } from '../scripts/nginx-defaults.mjs';

const sitesDir = fileURLToPath(new URL('../nginx/sites/', import.meta.url));
const site = (name) =>
  readFileSync(new URL(`../nginx/sites/${name}`, import.meta.url), 'utf8');

// A neighbour layout like a typical certbot-managed host: IPv4 :80/:443 and
// an IPv6 :443 socket, no default_server anywhere.
const neighbours = `
server { listen 443 ssl; server_name first.example.org; root /srv/a; }
server { listen 80; server_name first.example.org; return 301 https://$host$request_uri; }
server { listen 443 ssl; listen [::]:443 ssl ipv6only=on; server_name second.example.org; location / { proxy_pass http://127.0.0.1:3002; } }
server { listen 80; listen [::]:80; server_name second.example.org; return 404; }
`;
const dump = (...parts) => `http {\n${parts.join('\n')}\n}\n`;
const atm = (...names) => names.map(site).join('\n');

test('every ATM site parses, uses only ATM names and plain listen options', () => {
  for (const file of readdirSync(sitesDir)) {
    const list = servers(dump(site(file)));
    assert.ok(list.length >= 2, file);
    for (const server of list) {
      assert.ok(
        server.names.every((n) => /(^|\.)assamteamandi\.com$/.test(n)),
        file,
      );
      for (const [, ...options] of server.listen)
        assert.deepEqual(
          options.filter((o) => o !== 'ssl'),
          [],
          file,
        );
    }
  }
});

test('ATM sites loaded last change no default server and no neighbour block', () => {
  for (const set of [
    ['web.pending.conf', 'admin.pending.conf', 'api.pending.conf'],
    ['web.pending.conf', 'admin.conf', 'api.conf'],
    ['web.conf', 'admin.conf', 'api.conf'],
  ]) {
    const result = compare(dump(neighbours), dump(neighbours, atm(...set)));
    assert.deepEqual(result.issues, [], set.join(','));
  }
});

test('loading ATM first would steal a default server and is caught', () => {
  const result = compare(dump(neighbours), dump(atm('api.conf'), neighbours));
  assert.ok(result.issues.some((i) => i.startsWith('default server changed')));
});

test('an IPv6 socket that did not exist before is caught', () => {
  const v4only = `server { listen 80; listen 443 ssl; server_name only.example.org; }`;
  const result = compare(dump(v4only), dump(v4only, atm('api.conf')));
  assert.ok(result.issues.includes('new listen socket [::]:80'));
  assert.ok(result.issues.includes('new listen socket [::]:443'));
});

test('a modified neighbour block or a forbidden listen option is caught', () => {
  const changed = neighbours.replace('return 404', 'return 410');
  assert.ok(
    compare(dump(neighbours), dump(changed, atm('api.conf'))).issues.includes(
      'a non-ATM server block changed',
    ),
  );
  const bad = site('api.conf').replace(
    'listen 443 ssl;',
    'listen 443 ssl default_server;',
  );
  assert.ok(
    compare(dump(neighbours), dump(neighbours, bad)).issues.some((i) =>
      i.includes('default_server'),
    ),
  );
});

test('nginx -T layout: servers in included file sections are found', () => {
  const nginxT = (...files) =>
    [
      '# configuration file /etc/nginx/nginx.conf:',
      'events {}',
      'http { include /etc/nginx/sites-enabled/*; }',
      ...files.flatMap(([name, body]) => [
        `# configuration file ${name}:`,
        body,
      ]),
    ].join('\n');
  const before = nginxT(['/etc/nginx/sites-enabled/neighbours', neighbours]);
  assert.equal(servers(before).length, 4);
  const after = nginxT(
    ['/etc/nginx/sites-enabled/neighbours', neighbours],
    ['/etc/nginx/atm/enabled/api.conf', site('api.conf')],
  );
  assert.deepEqual(compare(before, after).issues, []);
  const stolen = nginxT(
    ['/etc/nginx/sites-enabled/aaa-atm', site('api.conf')],
    ['/etc/nginx/sites-enabled/neighbours', neighbours],
  );
  assert.ok(
    compare(before, stolen).issues.some((i) =>
      i.startsWith('default server changed'),
    ),
  );
  const streamOnly =
    'stream { server { listen 5000; proxy_pass 127.0.0.1:1; } }';
  assert.equal(servers(streamOnly).length, 0);
});

test('a dump without server blocks never passes', () => {
  assert.ok(
    compare('events {}', 'events {}').issues[0].startsWith(
      'no server blocks found',
    ),
  );
});
