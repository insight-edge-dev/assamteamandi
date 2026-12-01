import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

if (existsSync('.env')) {
  console.log('Existing .env preserved.');
} else {
  const password = randomBytes(24).toString('hex');
  const template = readFileSync('.env.example', 'utf8');
  writeFileSync(
    '.env',
    template.replaceAll('REPLACE_WITH_LOCAL_PASSWORD', password),
    { flag: 'wx', mode: 0o600 },
  );
  console.log(
    'Created ignored local .env with a random development database password.',
  );
}

// Add local session keys only. Preserve all existing database/provider settings.
let contents = readFileSync('.env', 'utf8');
let changed = false;
for (const [name, generate] of [
  ['AUTH_SESSION_SECRET', () => randomBytes(32).toString('hex')],
  ['AUTH_TOKEN_ENCRYPTION_KEY', () => randomBytes(32).toString('base64')],
]) {
  const line = new RegExp(`^${name}=(.*)$`, 'm');
  const current = contents.match(line);
  if (current && current[1].trim()) continue;
  const replacement = `${name}=${generate()}`;
  contents = current
    ? contents.replace(line, replacement)
    : `${contents.trimEnd()}\n${replacement}\n`;
  changed = true;
}
if (changed) {
  writeFileSync('.env', contents, { mode: 0o600 });
  console.log(
    'Generated missing local session keys; existing settings preserved.',
  );
}
