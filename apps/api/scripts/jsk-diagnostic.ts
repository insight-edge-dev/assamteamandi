import { randomInt } from 'node:crypto';
import { lstat, mkdir, open, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseEnv } from 'node:util';
import {
  IncompleteJskResponse,
  prepareJskDiagnosticSubmission,
  type JskSendRequest,
} from '../src/auth/self-hosted/jsk-sms';

const recipient = '+916901615371';
const markerPath = resolve(
  __dirname,
  '../../../tmp/jsk-live-diagnostic-s3.attempt',
);
const secondMarkerPath = resolve(
  __dirname,
  '../../../tmp/jsk-live-diagnostic-test-2.attempt',
);
const safeMediaTypes = new Set([
  'application/json',
  'application/xml',
  'text/html',
  'text/plain',
  'text/xml',
]);

function safeContentType(header?: string) {
  const type = header?.split(';')[0]?.trim().toLowerCase();
  return type && safeMediaTypes.has(type) ? type : null;
}

function bodySummary(body: string) {
  if (!body.trim()) return 'EMPTY';
  if (/^\s*</.test(body)) return 'MARKUP';
  try {
    const parsed: unknown = JSON.parse(body);
    if (Array.isArray(parsed)) return 'JSON_ARRAY';
    if (parsed !== null && typeof parsed === 'object') return 'JSON_OBJECT';
    return 'JSON_SCALAR';
  } catch {
    return 'UNRECOGNIZED_TEXT';
  }
}

export async function runJskDiagnostic(
  args: readonly string[],
  config: NodeJS.ProcessEnv,
  {
    marker: firstMarker = markerPath,
    secondMarker = secondMarkerPath,
    send,
  }: { marker?: string; secondMarker?: string; send?: JskSendRequest } = {},
) {
  const second = args[0] === '--test-2';
  const [action, ...extra] = second ? args.slice(1) : args;
  const check = action === '--check';
  if (extra.length || (!check && action !== '--authorized-once'))
    return { outcome: 'CONFIRMATION_REQUIRED', attempted: false };
  if (config.DEPLOYMENT_ENV === 'production' || config.NODE_DEBUG?.trim())
    return { outcome: 'UNSAFE_EXECUTION_ENVIRONMENT', attempted: false };

  if (second) {
    const requiredRouting = [
      ['JSK_SMS_CAMPAIGN', '11488'],
      ['JSK_SMS_ROUTE_ID', '3'],
    ] as const;
    const invalidSettings = requiredRouting
      .filter(([key, value]) => config[key] !== value)
      .map(([key]) => key);
    if (invalidSettings.length)
      return {
        outcome: 'INVALID_CONFIGURATION',
        attempted: false,
        invalidSettings,
      };
  }

  const marker = second ? secondMarker : firstMarker;
  const submission = prepareJskDiagnosticSubmission(
    { ...config, AUTH_LIVE_SMS_RECIPIENTS: recipient },
    send,
  );
  if (!submission.submit)
    return {
      outcome: 'INVALID_CONFIGURATION',
      attempted: false,
      invalidSettings: submission.invalidSettings,
    };
  if (check) {
    try {
      await lstat(marker);
      return { outcome: 'AUTHORIZATION_ALREADY_CONSUMED', attempted: false };
    } catch (error) {
      return {
        outcome:
          (error as NodeJS.ErrnoException).code === 'ENOENT'
            ? second
              ? 'READY_FOR_SECOND_TEST'
              : 'READY_FOR_ONE_SHOT_TEST'
            : 'RESERVATION_UNAVAILABLE',
        attempted: false,
      };
    }
  }

  try {
    await mkdir(dirname(marker), { recursive: true });
    // Consumed before any network I/O, including ambiguous failures.
    const reservation = await open(marker, 'wx', 0o600);
    await reservation.close();
  } catch (error) {
    return {
      outcome:
        (error as NodeJS.ErrnoException).code === 'EEXIST'
          ? 'AUTHORIZATION_ALREADY_CONSUMED'
          : 'RESERVATION_UNAVAILABLE',
      attempted: false,
    };
  }

  const timestamp = new Date().toISOString();
  const code = randomInt(1_000_000).toString().padStart(6, '0');
  try {
    const reply = await submission.submit({ to: recipient, code });
    return {
      outcome: 'UNKNOWN',
      attempted: true,
      completed: true,
      timestamp,
      httpStatus: reply.status,
      contentType: safeContentType(reply.contentType),
      bodySummary: bodySummary(reply.body),
    };
  } catch (error) {
    const incomplete =
      error instanceof IncompleteJskResponse ? error : undefined;
    return {
      outcome: 'UNKNOWN',
      attempted: true,
      completed: false,
      timestamp,
      httpStatus: incomplete?.status ?? null,
      contentType: safeContentType(incomplete?.contentType),
    };
  }
}

async function main() {
  const args = process.argv.slice(2);
  const config = { ...process.env };
  if (args[0] === '--test-2') {
    const rootEnv = await readFile(resolve(__dirname, '../../../.env'), 'utf8');
    config.JSK_SMS_API_KEY = parseEnv(rootEnv).JSK_SMS_API_KEY;
  }
  return runJskDiagnostic(args, config);
}

if (require.main === module) {
  void main().then(
    (result) => {
      process.stdout.write(`${JSON.stringify(result)}\n`);
      if (
        !result.attempted &&
        !['READY_FOR_ONE_SHOT_TEST', 'READY_FOR_SECOND_TEST'].includes(
          result.outcome,
        )
      )
        process.exitCode = 1;
    },
    () => {
      process.stdout.write('{"outcome":"DIAGNOSTIC_UNAVAILABLE"}\n');
      process.exitCode = 1;
    },
  );
}
