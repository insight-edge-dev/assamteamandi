import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { MarketplaceAuth } from '../../src/auth/self-hosted/marketplace-auth';
import type { SelfHostedDelivery } from '../../src/auth/self-hosted/live-delivery';
import type { SecurityNotice } from '../../src/auth/self-hosted/delivery';

/*
 * Test-only Better Auth identities (S81). Users are created through the same
 * MarketplaceAuth methods the HTTP routes call: sign-up, the emailed
 * verification link, sign-in, the SMS code and phone verification. Delivery is
 * captured in memory instead of being sent. Nothing here is reachable from the
 * application; it replaces the removed Supabase provider mocks.
 */

export type CapturedDelivery = SelfHostedDelivery & {
  links: Map<string, string[]>;
  codes: Map<string, string[]>;
  /** Fixed security notices by recipient, in send order. */
  notices: Map<string, SecurityNotice[]>;
};

export function capturedDelivery(baseURL = 'http://localhost:4000') {
  const links = new Map<string, string[]>();
  const codes = new Map<string, string[]>();
  const notices = new Map<string, SecurityNotice[]>();
  const delivery: CapturedDelivery = {
    baseURL,
    secret: randomBytes(32).toString('hex'),
    otpKey: randomBytes(32),
    links,
    codes,
    notices,
    email: {
      async sendLink({ to, link }) {
        links.set(to, [...(links.get(to) ?? []), link]);
      },
      async sendNotice({ to, notice }) {
        notices.set(to, [...(notices.get(to) ?? []), notice]);
      },
    },
    sms: {
      async sendVerificationCode({ to, code }) {
        codes.set(to, [...(codes.get(to) ?? []), code]);
      },
    },
  };
  return delivery;
}

/** Points the app's MarketplaceAuth at captured delivery (before first use). */
export function installMarketplaceDelivery(
  app: INestApplication,
  delivery: CapturedDelivery = capturedDelivery(),
) {
  const marketplace = app.get(MarketplaceAuth);
  Reflect.set(marketplace, 'delivery', delivery);
  Reflect.set(marketplace, 'runtime', undefined);
  return { marketplace, delivery };
}

export type FixtureIdentity = {
  email: string;
  phone: string;
  password: string;
  fullName: string;
  /** Better Auth session token, for `Authorization: Bearer`. */
  token: string;
  /** Better Auth user id (SelfHostedUser.id). */
  identityId: string;
  /** Linked AppUser id once the phone is verified, otherwise null. */
  appUserId: string | null;
};

const tokenFromLink = (link: string) =>
  new URL(link).searchParams.get('token') ?? '';

export async function createMarketplaceIdentity(
  app: INestApplication,
  delivery: CapturedDelivery,
  input: {
    email: string;
    phone: string;
    fullName?: string;
    password?: string;
    verifyPhone?: boolean;
  },
): Promise<FixtureIdentity> {
  const marketplace = app.get(MarketplaceAuth);
  const email = input.email.toLowerCase();
  const password =
    input.password ?? `fixture-${randomBytes(9).toString('hex')}`;
  const fullName = input.fullName ?? 'Synthetic Account User';
  await marketplace.signUp({ fullName, email, password, phone: input.phone });
  const link = delivery.links.get(email)?.at(-1);
  if (!link) throw new Error('No verification link was captured.');
  // The harness is the registrant, exactly like the registering browser.
  const proof = await marketplace.registrationProof(email, password);
  await marketplace.confirmEmail(tokenFromLink(link), proof ? [proof] : []);
  const signed = await marketplace.signIn(email, password, 'native');
  let appUserId: string | null = null;
  if (input.verifyPhone ?? true) {
    await marketplace.requestPhone(signed.accessToken, input.phone);
    const code = delivery.codes.get(input.phone)?.at(-1);
    if (!code) throw new Error('No SMS code was captured.');
    const principal = await marketplace.verifyPhone(
      signed.accessToken,
      input.phone,
      code,
    );
    appUserId = principal.account?.id ?? null;
    if (!appUserId)
      throw new Error('Phone verification did not link an account.');
  }
  return {
    email,
    phone: input.phone,
    password,
    fullName,
    token: signed.accessToken,
    identityId: signed.subject,
    appUserId,
  };
}

/** Signs in again and returns a fresh bearer token for an existing identity. */
export async function freshToken(
  app: INestApplication,
  identity: Pick<FixtureIdentity, 'email' | 'password'>,
) {
  return (
    await app
      .get(MarketplaceAuth)
      .signIn(identity.email, identity.password, 'native')
  ).accessToken;
}
