import { request } from 'node:https';
import { z } from 'zod';
import { phoneOtpLifetimeMinutes, type AuthSmsDelivery } from './delivery';

const endpoint = 'https://jskbulkmarketing.in/app/smsapi/index.php';
const sender = 'PACOIN';
const otpMarker = '{#var#}';
const approvedTemplate =
  `Dear User, your OTP for Paco Innovations LLP login is ${otpMarker}. ` +
  `OTP valid for ${phoneOtpLifetimeMinutes} minutes. Please do not share it with anyone.`;
const indianMobile = z.string().regex(/^\+91[6-9][0-9]{9}$/);
const setting = z.string().regex(/^[\x21-\x7e]{1,128}$/);
const dltId = z.string().regex(/^\d{1,32}$/);
const submissionConfigSchema = z.object({
  SMS_DELIVERY_PROVIDER: z.literal('jsk'),
  JSK_SMS_API_URL: z.literal(endpoint),
  JSK_SMS_API_KEY: setting,
  JSK_SMS_CAMPAIGN: setting,
  JSK_SMS_ROUTE_ID: setting,
  JSK_SMS_TYPE: z.literal('text'),
  JSK_SMS_SENDER_ID: z.literal(sender),
  JSK_SMS_APPROVED_TEMPLATE: z.literal(approvedTemplate),
  AUTH_LIVE_SMS_RECIPIENTS: z
    .string()
    .transform((value) => value.split(',').map((phone) => phone.trim()))
    .pipe(z.array(indianMobile).min(1).max(20)),
});
const configSchema = submissionConfigSchema.extend({
  JSK_SMS_DLT_ENTITY_ID: dltId,
  JSK_SMS_DLT_TEMPLATE_ID: dltId,
});

type JskReply = { status: number; contentType?: string; body: string };
export type JskSubmissionContract = {
  acceptsSubmission: (reply: JskReply) => boolean;
};
export type JskSendRequest = (url: URL) => Promise<JskReply>;

export class IncompleteJskResponse extends Error {
  constructor(
    readonly status?: number,
    readonly contentType?: string,
  ) {
    super('Incomplete JSK response.');
  }
}

function submitOnce(url: URL): Promise<JskReply> {
  return new Promise((resolve, reject) => {
    let status: number | undefined;
    let contentType: string | undefined;
    const incomplete = () =>
      reject(new IncompleteJskResponse(status, contentType));
    const client = request(
      url,
      {
        method: 'GET',
        agent: false,
        rejectUnauthorized: true,
        minVersion: 'TLSv1.2',
        signal: AbortSignal.timeout(5000),
      },
      (response) => {
        const responseStatus = response.statusCode ?? 0;
        status = responseStatus;
        contentType = response.headers['content-type'];
        void (async () => {
          const chunks: Buffer[] = [];
          let size = 0;
          for await (const chunk of response as AsyncIterable<Buffer>) {
            size += chunk.length;
            if (size > 4096) throw new Error();
            chunks.push(chunk);
          }
          if (!response.complete) throw new Error();
          resolve({
            status: responseStatus,
            contentType,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        })().catch(incomplete);
      },
    );
    client.once('error', incomplete);
    client.end();
  });
}

function prepareJskSubmission(
  config: NodeJS.ProcessEnv,
  schema: typeof submissionConfigSchema | typeof configSchema,
  send: JskSendRequest = submitOnce,
) {
  const result = schema.safeParse(config);
  if (!result.success)
    return {
      invalidSettings: [
        ...new Set(result.error.issues.map(({ path }) => String(path[0]))),
      ],
    };
  const env = result.data;
  const recipients = new Set(env.AUTH_LIVE_SMS_RECIPIENTS);
  return {
    async submit({ to, code }: { to: string; code: string }) {
      if (!recipients.has(to) || !/^\d{6}$/.test(code))
        throw new Error('SMS delivery unavailable.');
      const url = new URL(env.JSK_SMS_API_URL);
      url.search = new URLSearchParams({
        key: env.JSK_SMS_API_KEY,
        campaign: env.JSK_SMS_CAMPAIGN,
        routeid: env.JSK_SMS_ROUTE_ID,
        type: env.JSK_SMS_TYPE,
        // The allowlist contains validated +91 E.164 values. JSK takes the local digits.
        contacts: to.slice(3),
        senderid: env.JSK_SMS_SENDER_ID,
        msg: env.JSK_SMS_APPROVED_TEMPLATE.replace(otpMarker, code),
      }).toString();
      return send(url);
    },
  };
}

export function prepareJskDiagnosticSubmission(
  config: NodeJS.ProcessEnv,
  send?: JskSendRequest,
) {
  const mode = config.JSK_DIAGNOSTIC_DLT_MODE;
  if (mode && mode !== 'provider-managed')
    return { invalidSettings: ['JSK_DIAGNOSTIC_DLT_MODE'] };
  return prepareJskSubmission(
    config,
    mode === 'provider-managed' ? submissionConfigSchema : configSchema,
    send,
  );
}

export function jskSmsDelivery(
  config: NodeJS.ProcessEnv,
  contract: JskSubmissionContract | null,
  send?: JskSendRequest,
): AuthSmsDelivery | null {
  if (!contract) return null;
  const { submit } = prepareJskSubmission(config, configSchema, send);
  if (!submit) return null;
  return {
    async sendVerificationCode(input) {
      try {
        const reply = await submit(input);
        if (
          reply.status < 200 ||
          reply.status >= 300 ||
          !contract.acceptsSubmission(reply)
        )
          throw new Error();
      } catch {
        // The request URL, transport exception and reply can all contain secrets.
        throw new Error('SMS delivery unavailable.');
      }
    },
  };
}
