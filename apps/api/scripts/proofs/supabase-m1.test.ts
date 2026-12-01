/**
 * Offline Milestone 1 contract proof. Not imported by the application.
 * No auth endpoint, OTP generator/verifier, HTTP client or live delivery exists here.
 * Provider snapshots are fixtures, not proof of a real authenticated session.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { createHmac, randomBytes, createHash } from 'node:crypto';
import { Webhook } from 'standardwebhooks';

const userId = '6481a5c1-3d37-4a56-9f6a-bee08c554965';
const originalPhone = '+12025550100';
const changedPhone = '+12025550101';
const syntheticCode = '000000';
const canonicalPhone = (value: string): string => {
  const result = value.startsWith('+') ? value : `+${value}`;
  if (!/^\+[1-9]\d{1,14}$/.test(result)) throw new Error('Invalid recipient');
  return result;
};
const hookSchema = z.object({
  user: z.object({
    id: z.uuid(),
    phone: z.string().optional(),
    new_phone: z.string().optional(),
  }),
  sms: z.object({
    otp: z.string().regex(/^\d{6}$/),
    phone: z.string().optional(),
  }),
});

// Contract projection only. Production must verify the original bytes with
// the maintained Standard Webhooks verifier before parsing this projection.
function projectHook(raw: unknown) {
  const { user, sms } = hookSchema.parse(raw);
  if (!sms.phone && user.new_phone && user.new_phone !== user.phone)
    throw new Error('Legacy recipient ambiguous during phone change');
  const recipient = sms.phone ?? user.phone;
  if (!recipient) throw new Error('Missing recipient');
  return {
    userId: user.id,
    recipient: canonicalPhone(recipient),
    otp: sms.otp,
  };
}

function fixture(withNewRecipient = true) {
  return {
    user: { id: userId, phone: originalPhone },
    sms: {
      otp: syntheticCode,
      ...(withNewRecipient ? { phone: changedPhone } : {}),
    },
  };
}

function msg91Request(delivery: ReturnType<typeof projectHook>) {
  return {
    url: 'https://control.msg91.com/api/v5/flow',
    body: {
      template_id: 'MOCK_TEMPLATE_ONLY',
      short_url: '0',
      recipients: [
        { mobiles: delivery.recipient.slice(1), VAR1: delivery.otp },
      ],
    },
  };
}

function twilioRequest(delivery: ReturnType<typeof projectHook>) {
  return {
    url: 'https://api.twilio.com/2010-04-01/Accounts/AC_MOCK_ONLY/Messages.json',
    body: new URLSearchParams({
      To: delivery.recipient,
      From: originalPhone,
      Body: `Your Assam Tea Mandi verification code is ${delivery.otp}.`,
    }),
  };
}

// This models checks on a trusted getUser result, not on a submitted JWT/body.
function eligibleSnapshot(
  expectedId: string,
  expectedPhone: string,
  value: {
    id: string;
    email?: string;
    email_confirmed_at?: string | null;
    phone?: string;
    phone_confirmed_at?: string | null;
    new_phone?: string;
    user_metadata?: Record<string, unknown>;
    confirmed_at?: string;
  },
) {
  return (
    value.id === expectedId &&
    Boolean(value.email && value.email_confirmed_at) &&
    Boolean(value.phone && value.phone_confirmed_at) &&
    canonicalPhone(value.phone!) === canonicalPhone(expectedPhone) &&
    !value.new_phone
  );
}

const confirmed = {
  id: userId,
  email: 'fixture@example.invalid',
  email_confirmed_at: '2026-11-18T00:00:00Z',
  phone: changedPhone,
  phone_confirmed_at: '2026-11-18T00:01:00Z',
};

test('new hook sms.phone targets the new number rather than the old user.phone', () => {
  assert.equal(projectHook(fixture()).recipient, changedPhone);
});
test('legacy documented user.phone remains usable when unambiguous', () => {
  assert.equal(projectHook(fixture(false)).recipient, originalPhone);
});
test('legacy hook cannot silently send a phone-change code to the old number', () => {
  const payload = {
    ...fixture(false),
    user: { ...fixture(false).user, new_phone: changedPhone },
  };
  assert.throws(() => projectHook(payload));
});
test('Supabase digits-only recipient is normalized to E.164', () => {
  const payload = fixture();
  payload.sms.phone = '12025550101';
  assert.equal(projectHook(payload).recipient, changedPhone);
});
test('user metadata is not an SMS destination source', () => {
  assert.throws(() =>
    projectHook({
      user: { id: userId, user_metadata: { phone: changedPhone } },
      sms: { otp: syntheticCode },
    }),
  );
});
test('malformed OTP or recipient fails before delivery', () => {
  assert.throws(() => projectHook({ ...fixture(), sms: { otp: '123' } }));
  assert.throws(() =>
    projectHook({
      ...fixture(),
      sms: { otp: syntheticCode, phone: 'javascript:bad' },
    }),
  );
});
test('MSG91 Flow projection sends the existing Supabase OTP as a template variable', () => {
  const request = msg91Request(projectHook(fixture()));
  assert.equal(request.body.recipients.length, 1);
  assert.equal(request.body.recipients[0]!.VAR1, syntheticCode);
  assert.equal(request.body.recipients[0]!.mobiles, changedPhone.slice(1));
  assert.equal(request.url.endsWith('/flow'), true);
  assert.equal(request.url.includes('/otp'), false);
});
test('Twilio alternative uses SMS Messages rather than a separate verification service', () => {
  const request = twilioRequest(projectHook(fixture()));
  assert.equal(request.body.get('To'), changedPhone);
  assert.equal(request.body.get('Body')!.includes(syntheticCode), true);
  assert.equal(request.url.includes('/Messages.json'), true);
  assert.equal(request.url.includes('/Verify'), false);
});
test('local mock transport can accept the contract without any network access', async () => {
  let calls = 0;
  const mockTransport = async (request: ReturnType<typeof msg91Request>) => {
    calls++;
    assert.equal(request.body.template_id, 'MOCK_TEMPLATE_ONLY');
    return { type: 'success', message: 'mock-receipt' };
  };
  const result = await mockTransport(msg91Request(projectHook(fixture())));
  assert.equal(result.type, 'success');
  assert.equal(calls, 1);
  assert.equal('phone_confirmed_at' in result, false);
});
test('HTTP 200 with provider error is not successful delivery acceptance', () => {
  const accepted = (body: { type: string; message: string }) =>
    body.type === 'success' && Boolean(body.message);
  assert.equal(accepted({ type: 'error', message: 'MOCK_REJECTION' }), false);
});
test('delivery failure is propagated rather than marking phone verification complete', async () => {
  const mockTransport = async () => {
    throw new Error('MOCK_PROVIDER_UNAVAILABLE');
  };
  await assert.rejects(mockTransport(), /MOCK_PROVIDER_UNAVAILABLE/);
});
test('a verified phone on a different Supabase UUID does not reconcile this account', () => {
  assert.equal(
    eligibleSnapshot(
      '5481a5c1-3d37-4a56-9f6a-bee08c554965',
      changedPhone,
      confirmed,
    ),
    false,
  );
});
test('email confirmation alone cannot complete account registration', () => {
  assert.equal(
    eligibleSnapshot(userId, changedPhone, {
      ...confirmed,
      phone_confirmed_at: null,
    }),
    false,
  );
});
test('phone confirmation alone cannot complete account registration', () => {
  assert.equal(
    eligibleSnapshot(userId, changedPhone, {
      ...confirmed,
      email_confirmed_at: null,
    }),
    false,
  );
});
test('editable metadata and generic confirmed_at cannot fake dual verification', () => {
  assert.equal(
    eligibleSnapshot(userId, changedPhone, {
      ...confirmed,
      email_confirmed_at: null,
      phone_confirmed_at: null,
      confirmed_at: confirmed.email_confirmed_at,
      user_metadata: { email_verified: true, phone_verified: true },
    }),
    false,
  );
});
test('a stale verified phone cannot confirm a different pending number', () => {
  assert.equal(
    eligibleSnapshot(userId, changedPhone, {
      ...confirmed,
      phone: originalPhone,
    }),
    false,
  );
  assert.equal(
    eligibleSnapshot(userId, changedPhone, {
      ...confirmed,
      new_phone: originalPhone,
    }),
    false,
  );
});
test('matching provider snapshot can satisfy the proposed dual-verification gate', () => {
  assert.equal(eligibleSnapshot(userId, changedPhone, confirmed), true);
});
const secretBytes = randomBytes(32);
const verifier = new Webhook(`whsec_${secretBytes.toString('base64')}`);
function signed(raw = JSON.stringify(fixture()), offsetSeconds = 0) {
  const id = 'msg_fixture_only';
  const timestamp = String(Math.floor(Date.now() / 1000) + offsetSeconds);
  const signature = createHmac('sha256', secretBytes)
    .update(`${id}.${timestamp}.${raw}`)
    .digest('base64');
  return {
    raw,
    headers: {
      'webhook-id': id,
      'webhook-timestamp': timestamp,
      'webhook-signature': `v1,${signature}`,
    },
  };
}

test('official verifier accepts independently signed Standard Webhooks bytes', () => {
  const request = signed();
  assert.equal(
    projectHook(verifier.verify(request.raw, request.headers)).userId,
    userId,
  );
});
test('modified hook body is rejected before projection or transport', () => {
  const request = signed();
  assert.throws(() =>
    verifier.verify(
      request.raw.replace(changedPhone, originalPhone),
      request.headers,
    ),
  );
});
test('stale and future-dated correctly signed requests are rejected', () => {
  for (const offset of [-601, 601]) {
    const request = signed(undefined, offset);
    assert.throws(() => verifier.verify(request.raw, request.headers));
  }
});
test('missing signature or changed signed message identifier is rejected', () => {
  const request = signed();
  assert.throws(() =>
    verifier.verify(request.raw, {
      ...request.headers,
      'webhook-signature': '',
    }),
  );
  assert.throws(() =>
    verifier.verify(request.raw, {
      ...request.headers,
      'webhook-id': 'different',
    }),
  );
});
test('JSON reserialization cannot replace original signed bytes', () => {
  const request = signed(JSON.stringify(fixture(), null, 2));
  assert.throws(() =>
    verifier.verify(JSON.stringify(JSON.parse(request.raw)), request.headers),
  );
});
test('hook secret can use the documented Supabase versioned prefix', () => {
  const configuredSecret = `v1,whsec_${secretBytes.toString('base64')}`;
  const normalized = configuredSecret.replace(/^v1,/, '');
  const request = signed();
  assert.doesNotThrow(() =>
    new Webhook(normalized).verify(request.raw, request.headers),
  );
});
test('valid duplicate webhook retries need a delivery ledger, not signature checks alone', () => {
  const request = signed();
  const ledger = new Map<string, string>();
  let deliveries = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    verifier.verify(request.raw, request.headers);
    const digest = createHash('sha256').update(request.raw).digest('hex');
    const previous = ledger.get(request.headers['webhook-id']);
    if (previous) {
      assert.equal(previous, digest);
      continue;
    }
    projectHook(JSON.parse(request.raw));
    deliveries++;
    ledger.set(request.headers['webhook-id'], digest);
  }
  assert.equal(deliveries, 1);
});
test('local mock delivery is disallowed for hosted or production environments', () => {
  const allowed = (deployment: string, origin: string) =>
    ['development', 'test'].includes(deployment) &&
    ['localhost', '127.0.0.1'].includes(new URL(origin).hostname);
  assert.equal(allowed('production', 'http://127.0.0.1:54321'), false);
  assert.equal(allowed('staging', 'http://localhost:54321'), false);
  assert.equal(allowed('development', 'https://fixture.supabase.co'), false);
  assert.equal(allowed('development', 'http://127.0.0.1:54321'), true);
});
