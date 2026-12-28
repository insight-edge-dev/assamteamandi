import { timingSafeEqual } from 'node:crypto';
import { createDatabaseClient } from '../src/database/client';
import {
  emailSchema,
  normalizePhoneInput,
  phoneSchema,
} from '../src/auth/identity-policy';
import {
  createSmtpTransport,
  parseSmtpSettings,
} from '../src/auth/self-hosted/smtp-email';
import {
  completeInitialAdmin,
  initialAdminEmail,
  OperationFailure,
  requestInitialAdmin,
  verificationMethod,
} from './initial-admin-grant';

/*
 * Operator command, server shell only (docs/100). Two steps:
 *   initial-admin.ts request  --email --phone --operator --reason --confirm=SEND_INITIAL_ADMIN_CODE
 *   initial-admin.ts complete --email --phone --operator --reason --confirm=GRANT_INITIAL_ADMIN
 * stdin: the operator key; for `complete`, the code from the call on line 2.
 * The approved email and phone come from a root-only environment file and must
 * match the typed ones. Output never contains the code, key, email or phone.
 */

const safeActor = /^[a-z0-9][a-z0-9.@_-]{2,119}$/i;
const keyPattern = /^[A-Za-z0-9+/]{43}=$/;
const action = process.argv[2] ?? '';
const confirmations: Record<string, string> = {
  request: 'SEND_INITIAL_ADMIN_CODE',
  complete: 'GRANT_INITIAL_ADMIN',
};
const allowed = new Set(['email', 'phone', 'operator', 'reason', 'confirm']);
const args = new Map<string, string>();
let invalidArgs = false;
for (const arg of process.argv.slice(3)) {
  const match = /^--([a-z-]+)=(.*)$/s.exec(arg);
  if (!match || !allowed.has(match[1]!) || args.has(match[1]!))
    invalidArgs = true;
  else args.set(match[1]!, match[2]!);
}
let authorizedOperator: string | undefined;

const fail = (code: string): never => {
  throw new OperationFailure(code);
};

async function readLines() {
  let input = '';
  for await (const chunk of process.stdin) {
    input += String(chunk);
    if (input.length > 60) return [];
  }
  return input.replace(/\r?\n$/, '').split(/\r?\n/);
}

async function sendCode(to: string, code: string) {
  const smtp = parseSmtpSettings(process.env);
  if ('invalidSettings' in smtp) throw new Error('SMTP is not configured.');
  const env = smtp.settings;
  const receipt = await createSmtpTransport(env).sendMail({
    from: env.AUTH_SMTP_FROM_NAME
      ? { name: env.AUTH_SMTP_FROM_NAME, address: env.AUTH_SMTP_FROM }
      : env.AUTH_SMTP_FROM,
    to,
    ...initialAdminEmail(code),
  });
  if (receipt.accepted.length !== 1 || receipt.rejected.length)
    throw new Error('Email delivery unavailable.');
}

async function run() {
  const operator = process.env.ADMIN_GRANT_OPERATOR_ID ?? '';
  const expectedKey = process.env.ADMIN_GRANT_OPERATOR_KEY ?? '';
  const databaseUrl = process.env.ADMIN_GRANT_OPERATOR_DATABASE_URL;
  if (
    !safeActor.test(operator) ||
    args.get('operator') !== operator ||
    !keyPattern.test(expectedKey) ||
    !databaseUrl
  )
    return fail('OPERATOR_UNAUTHORIZED');
  const [suppliedKey = '', code = '', ...rest] = await readLines();
  if (
    !keyPattern.test(suppliedKey) ||
    !timingSafeEqual(Buffer.from(suppliedKey), Buffer.from(expectedKey))
  )
    return fail('OPERATOR_UNAUTHORIZED');
  authorizedOperator = operator;

  const email = emailSchema.safeParse(args.get('email')?.trim().toLowerCase());
  const phone = phoneSchema.safeParse(normalizePhoneInput(args.get('phone')));
  const reason = args.get('reason')?.trim() ?? '';
  if (
    !Object.hasOwn(confirmations, action) ||
    invalidArgs ||
    rest.length ||
    (action === 'request' && code) ||
    args.get('confirm') !== confirmations[action] ||
    !email.success ||
    !phone.success ||
    reason.length < 10 ||
    reason.length > 500 ||
    [...reason].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    return fail('INVALID_REQUEST');
  const approvedEmail = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const approvedPhone = normalizePhoneInput(process.env.INITIAL_ADMIN_PHONE);
  if (email.data !== approvedEmail || phone.data !== approvedPhone)
    return fail('CANDIDATE_NOT_APPROVED');

  const candidate = { email: email.data, phone: phone.data, operator, reason };
  const key = Buffer.from(expectedKey, 'base64');
  const db = createDatabaseClient(databaseUrl);
  try {
    if (action === 'request')
      audit(await requestInitialAdmin(db, candidate, key, sendCode));
    else
      audit(
        'INITIAL_ADMIN_GRANTED',
        await completeInitialAdmin(db, candidate, key, code),
      );
  } finally {
    await db.$disconnect();
  }
}

function audit(outcome: string, targetId?: string) {
  process.stdout.write(
    `${JSON.stringify({ event: 'initial_admin_operation', action: Object.hasOwn(confirmations, action) ? action : undefined, outcome, verification_method: verificationMethod, target_id: targetId, operator: authorizedOperator, timestamp: new Date().toISOString() })}\n`,
  );
}

void run().catch((error: unknown) => {
  audit(error instanceof OperationFailure ? error.message : 'OPERATION_FAILED');
  process.exitCode = 1;
});
