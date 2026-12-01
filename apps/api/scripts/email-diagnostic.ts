import { lstat, mkdir, open, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { emailSchema } from '../src/auth/identity-policy';
import {
  createResendSmtpTransport,
  resendSmtpSettings,
} from '../src/auth/self-hosted/resend-email';

const reservationPath = resolve(
  __dirname,
  '../../../tmp/resend-first-email.attempt',
);
const secondReservationPath = resolve(
  __dirname,
  '../../../tmp/resend-second-email.attempt',
);
const expectedSender = 'no-reply@mail.assamteamandi.com';
const expectedDomain = 'mail.assamteamandi.com';
type FieldStatus = 'PASS' | 'FAIL' | 'MISSING';
const timeoutStages = new Map([
  ['CONNECT_TIMEOUT', 'CONNECT'],
  ['GREETING_TIMEOUT', 'GREETING'],
  ['UPGRADE_TIMEOUT', 'TLS_UPGRADE'],
  ['SOCKET_TIMEOUT', 'SOCKET_IDLE'],
]);

function fieldStatus(value: string | undefined, valid: boolean): FieldStatus {
  if (!value?.trim()) return 'MISSING';
  return valid ? 'PASS' : 'FAIL';
}

async function reservationStatus(path: string) {
  try {
    await lstat(path);
    return 'CONSUMED';
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT'
      ? 'UNUSED'
      : 'UNAVAILABLE';
  }
}

export async function runEmailDiagnostic(
  args: readonly string[],
  config: NodeJS.ProcessEnv,
  firstMarker = reservationPath,
  secondMarker = secondReservationPath,
) {
  const second = args[0] === '--test-2';
  const [action, ...extra] = second ? args.slice(1) : args;
  const check = action === '--check';
  if (extra.length || (!check && action !== '--authorized-once'))
    return { outcome: 'CONFIRMATION_REQUIRED', attempted: false };

  const smtp = resendSmtpSettings.safeParse(config);
  const recipient = emailSchema.safeParse(
    config.AUTH_EMAIL_DIAGNOSTIC_RECIPIENT?.trim(),
  );
  const fields = Object.fromEntries(
    Object.entries(resendSmtpSettings.shape).map(([key, schema]) => [
      key,
      fieldStatus(config[key], schema.safeParse(config[key]).success),
    ]),
  );
  fields.AUTH_SMTP_FROM = fieldStatus(
    config.AUTH_SMTP_FROM,
    config.AUTH_SMTP_FROM?.trim().toLowerCase() === expectedSender,
  );
  fields.AUTH_SMTP_VERIFIED_DOMAIN = fieldStatus(
    config.AUTH_SMTP_VERIFIED_DOMAIN,
    config.AUTH_SMTP_VERIFIED_DOMAIN?.toLowerCase() === expectedDomain,
  );
  fields.AUTH_EMAIL_DIAGNOSTIC_RECIPIENT = fieldStatus(
    config.AUTH_EMAIL_DIAGNOSTIC_RECIPIENT,
    recipient.success,
  );
  if (second) {
    const approval = config.AUTH_EMAIL_DIAGNOSTIC_TEST_2_APPROVED_RECIPIENT;
    const approvedRecipient = emailSchema.safeParse(approval?.trim());
    fields.AUTH_EMAIL_DIAGNOSTIC_TEST_2_APPROVED_RECIPIENT = fieldStatus(
      approval,
      recipient.success &&
        approvedRecipient.success &&
        approvedRecipient.data === recipient.data,
    );
  }
  const marker = second ? secondMarker : firstMarker;
  const reservation = await reservationStatus(marker);
  const safeEnvironment =
    (config.DEPLOYMENT_ENV ?? config.NODE_ENV) !== 'production' &&
    !config.NODE_DEBUG?.trim();
  const ready =
    smtp.success &&
    recipient.success &&
    Object.values(fields).every((status) => status === 'PASS') &&
    reservation === 'UNUSED' &&
    safeEnvironment;
  if (check || !ready)
    return {
      outcome: ready ? 'READY' : 'BLOCKED',
      attempted: false,
      fields,
      reservation,
      safeEnvironment,
    };

  try {
    await mkdir(dirname(marker), { recursive: true });
    const lock = await open(marker, 'wx', 0o600);
    await lock.close();
  } catch (error) {
    return {
      outcome:
        (error as NodeJS.ErrnoException).code === 'EEXIST'
          ? 'AUTHORIZATION_ALREADY_CONSUMED'
          : 'RESERVATION_UNAVAILABLE',
      attempted: false,
    };
  }

  try {
    const result = await createResendSmtpTransport(smtp.data).sendMail({
      from: expectedSender,
      to: recipient.data,
      subject: second
        ? 'Assam Tea Mandi SMTP diagnostic — Test #2'
        : 'Assam Tea Mandi SMTP diagnostic',
      text: 'This is a one-time SMTP delivery test. No action is required.',
    });
    const smtpStatus = /^([25]\d{2})(?:[ -]|$)/.exec(
      result.response ?? '',
    )?.[1];
    const accepted =
      result.accepted.length === 1 &&
      result.rejected.length === 0 &&
      result.accepted[0]?.toLowerCase() === recipient.data;
    return {
      outcome: accepted ? 'SMTP_ACCEPTED' : 'SMTP_RECIPIENT_UNCONFIRMED',
      attempted: true,
      smtpStatus: smtpStatus ? Number(smtpStatus) : null,
      inboxDelivery: 'UNCONFIRMED',
    };
  } catch (error) {
    const failure = error as {
      code?: string;
      responseCode?: number;
      timeoutType?: string;
      originalCode?: string;
    } | null;
    const code = failure?.code;
    const originalCode = failure?.originalCode ?? code ?? '';
    const tlsFailure =
      code === 'ETLS' ||
      /^(?:ERR_(?:TLS|SSL)_[A-Z_]+|CERT_[A-Z_]+|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT_IN_CHAIN|UNABLE_TO_VERIFY_LEAF_SIGNATURE|UNABLE_TO_GET_ISSUER_CERT(?:_LOCALLY)?)$/.test(
        originalCode,
      );
    const connectionFailure =
      code === 'EDNS' ||
      code === 'ECONNECTION' ||
      /^(?:ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|ENOTFOUND|EAI_AGAIN)$/.test(
        originalCode,
      );
    const status = failure?.responseCode;
    const smtpStatus =
      typeof status === 'number' &&
      Number.isInteger(status) &&
      status >= 400 &&
      status <= 599
        ? status
        : null;
    return {
      outcome:
        code === 'EAUTH'
          ? 'SMTP_AUTH_FAILED'
          : code === 'ETIMEDOUT'
            ? 'SMTP_TIMEOUT'
            : smtpStatus
              ? 'SMTP_REJECTED'
              : tlsFailure
                ? 'SMTP_TLS_FAILED'
                : connectionFailure
                  ? 'SMTP_CONNECTION_FAILED'
                  : 'SMTP_UNKNOWN',
      attempted: true,
      smtpStatus,
      smtpStage:
        code === 'ETIMEDOUT'
          ? (timeoutStages.get(failure?.timeoutType ?? '') ?? null)
          : code === 'EDNS'
            ? 'DNS'
            : code === 'EAUTH'
              ? 'AUTH'
              : tlsFailure
                ? 'TLS'
                : connectionFailure && !smtpStatus
                  ? 'CONNECT'
                  : null,
      inboxDelivery: 'UNCONFIRMED',
    };
  }
}

export async function readEmailDiagnosticConfig(
  args: readonly string[],
  inherited: NodeJS.ProcessEnv,
  rootEnv = resolve(__dirname, '../../../.env'),
) {
  const config = { ...inherited };
  if (args[0] !== '--test-2') return config;

  // Keep the sender, credentials and target together. The explicit approval
  // still comes from the invocation environment and must match the target.
  const root = parseEnv(await readFile(rootEnv, 'utf8'));
  for (const key of Object.keys(resendSmtpSettings.shape))
    config[key] = root[key];
  config.AUTH_EMAIL_DIAGNOSTIC_RECIPIENT = root.AUTH_EMAIL_DIAGNOSTIC_RECIPIENT;
  return config;
}

async function main() {
  const args = process.argv.slice(2);
  const config = await readEmailDiagnosticConfig(args, process.env);
  return runEmailDiagnostic(args, config);
}

if (require.main === module) {
  void main().then(
    (result) => {
      process.stdout.write(`${JSON.stringify(result)}\n`);
      if (!['READY', 'SMTP_ACCEPTED'].includes(result.outcome))
        process.exitCode = 1;
    },
    () => {
      process.stdout.write('{"outcome":"DIAGNOSTIC_UNAVAILABLE"}\n');
      process.exitCode = 1;
    },
  );
}
