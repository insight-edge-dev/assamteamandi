import nodemailer from 'nodemailer';
import {
  DeliveryConfigurationError,
  liveDelivery,
} from '../src/auth/self-hosted/live-delivery';
import {
  accountEmail,
  backgroundEmail,
  createSmtpTransport,
  emailChangeLinkPath,
  linkToken,
  parseSmtpSettings,
  securityNoticeEmail,
  smtpEmailDelivery,
} from '../src/auth/self-hosted/smtp-email';
import type { SecurityNotice } from '../src/auth/self-hosted/delivery';
import {
  normalizePhoneInput,
  phoneInputPattern,
} from '../src/auth/identity-policy';

/*
 * S81 production SMTP delivery. Every transport here is mocked: no message is
 * sent and live provider delivery remains unverified.
 */
const api = new URL('https://api.example.invalid');
const web = new URL('https://www.example.invalid');
const to = 'buyer@example.invalid';
const smtp = {
  AUTH_SMTP_HOST: 'smtp.mail-provider.example.invalid',
  AUTH_SMTP_PORT: '587',
  AUTH_SMTP_TLS: 'starttls',
  AUTH_SMTP_USER: 'accounts@example.invalid',
  AUTH_SMTP_PASSWORD: 'synthetic-smtp-credential',
  AUTH_SMTP_FROM: 'accounts@example.invalid',
  AUTH_SMTP_FROM_NAME: 'Assam Tea Mandi',
  AUTH_SMTP_VERIFIED_DOMAIN: 'example.invalid',
};
const production = {
  ...smtp,
  NODE_ENV: 'production',
  DEPLOYMENT_ENV: 'production',
  AUTH_EMAIL_DELIVERY: 'smtp',
  API_BASE_URL: api.origin,
  WEB_BASE_URL: web.origin,
  BETTER_AUTH_SECRET: 'synthetic-better-auth-secret-for-fixtures',
  AUTH_SESSION_SECRET: 'synthetic-session-secret-for-fixtures-0001',
  AUTH_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString('base64'),
  AUTH_PHONE_OTP_KEY: Buffer.alloc(32, 2).toString('base64'),
};
const mockTransport = (
  sendMail: jest.Mock = jest.fn().mockResolvedValue({
    accepted: [to],
    rejected: [],
  }),
) =>
  jest
    .spyOn(nodemailer, 'createTransport')
    .mockReturnValue({ sendMail } as unknown as ReturnType<
      typeof nodemailer.createTransport
    >);
const withEnv = <T>(env: Record<string, string | undefined>, run: () => T) => {
  const previous = process.env;
  const cleaned = { ...previous };
  for (const key of Object.keys(cleaned))
    if (/^(AUTH_|SMTP|SMS_|SELF_HOSTED_|ASSAM_LOCAL_DEMO|JSK_)/.test(key))
      delete cleaned[key];
  process.env = { ...cleaned, ...env } as NodeJS.ProcessEnv;
  try {
    return run();
  } finally {
    process.env = previous;
  }
};

describe('production SMTP account delivery', () => {
  afterEach(() => jest.restoreAllMocks());

  it('builds a verified-TLS transport with STARTTLS required or implicit TLS', () => {
    const create = mockTransport();
    const starttls = parseSmtpSettings(smtp);
    if (!('settings' in starttls)) throw new Error('fixture invalid');
    createSmtpTransport(starttls.settings);
    expect(create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        host: smtp.AUTH_SMTP_HOST,
        port: 587,
        secure: false,
        requireTLS: true,
        tls: {
          servername: smtp.AUTH_SMTP_HOST,
          rejectUnauthorized: true,
          minVersion: 'TLSv1.2',
        },
        connectionTimeout: 10000,
        greetingTimeout: 5000,
        socketTimeout: 10000,
        logger: false,
        debug: false,
      }),
    );
    const implicit = parseSmtpSettings({
      ...smtp,
      AUTH_SMTP_PORT: '465',
      AUTH_SMTP_TLS: 'tls',
    });
    if (!('settings' in implicit)) throw new Error('fixture invalid');
    createSmtpTransport(implicit.settings);
    expect(create).toHaveBeenLastCalledWith(
      expect.objectContaining({ port: 465, secure: true, requireTLS: false }),
    );
  });

  it('rejects unsafe or incomplete settings by name only', () => {
    const cases: [Record<string, string>, string][] = [
      [{ AUTH_SMTP_TLS: 'none' }, 'AUTH_SMTP_TLS'],
      [{ AUTH_SMTP_PORT: '25' }, 'AUTH_SMTP_PORT'],
      [{ AUTH_SMTP_PORT: '465' }, 'AUTH_SMTP_TLS'],
      [{ AUTH_SMTP_PASSWORD: 'changeme' }, 'AUTH_SMTP_PASSWORD'],
      [{ AUTH_SMTP_PASSWORD: '<server-only secret>' }, 'AUTH_SMTP_PASSWORD'],
      [{ AUTH_SMTP_FROM: 'accounts@other.invalid' }, 'AUTH_SMTP_FROM'],
      [{ AUTH_SMTP_HOST: 'not a host' }, 'AUTH_SMTP_HOST'],
      [
        { AUTH_SMTP_FROM_NAME: 'Bad\r\nBcc: x@example.invalid' },
        'AUTH_SMTP_FROM_NAME',
      ],
    ];
    for (const [override, name] of cases) {
      const result = parseSmtpSettings({ ...smtp, ...override });
      expect(result).toEqual({
        invalidSettings: expect.arrayContaining([name]),
      });
      expect(JSON.stringify(result)).not.toContain('synthetic-smtp-credential');
    }
  });

  it('sends only canonical fragment links and hides transport errors', async () => {
    const sendMail = jest
      .fn()
      .mockResolvedValue({ accepted: [to], rejected: [] });
    const parsed = parseSmtpSettings(smtp);
    if (!('settings' in parsed)) throw new Error('fixture invalid');
    const email = smtpEmailDelivery(parsed.settings, api, web, {
      sendMail,
    } as unknown as ReturnType<typeof createSmtpTransport>);
    await email.sendLink({
      to: 'Buyer@Example.invalid',
      purpose: 'verify-email',
      link: `${api.origin}/v1/auth/verify-email?token=fixture.jwt.signature&callbackURL=https://outside.example.invalid`,
    });
    const message = sendMail.mock.calls[0]![0];
    expect(message).toMatchObject({
      to,
      from: { name: 'Assam Tea Mandi', address: smtp.AUTH_SMTP_FROM },
      subject: 'Verify your Assam Tea Mandi email',
    });
    expect(message.text).toContain(
      `${web.origin}/account/verify-email#token=fixture.jwt.signature`,
    );
    expect(message.text).not.toContain('outside.example.invalid');
    expect(message.text).not.toContain('?token=');
    for (const link of [
      'https://attacker.example.invalid/v1/auth/verify-email?token=x',
      `https://user:pass@${api.host}/v1/auth/verify-email?token=x`,
      `${api.origin}/v1/auth/other?token=x`,
    ])
      await expect(
        email.sendLink({ to, purpose: 'verify-email', link }),
      ).rejects.toEqual(new Error('Email delivery unavailable.'));
    sendMail.mockRejectedValueOnce(
      new Error(`535 auth failed for ${smtp.AUTH_SMTP_PASSWORD}`),
    );
    await expect(
      email.sendLink({
        to,
        purpose: 'reset-password',
        link: `${api.origin}/v1/auth/reset-password/fixture-reset-token`,
      }),
    ).rejects.toEqual(new Error('Email delivery unavailable.'));
    sendMail.mockResolvedValueOnce({ accepted: [], rejected: [to] });
    await expect(
      email.sendLink({
        to,
        purpose: 'reset-password',
        link: `${api.origin}/v1/auth/reset-password/fixture-reset-token`,
      }),
    ).rejects.toEqual(new Error('Email delivery unavailable.'));
    expect(
      accountEmail(
        `${api.origin}/v1/auth/reset-password/fixture-reset-token`,
        'reset-password',
        api,
        web,
      ).text,
    ).toContain(
      `${web.origin}/account/reset-password#token=fixture-reset-token`,
    );
  });

  it('renders change-email links to the web confirmation page, token in the fragment only', () => {
    const link = `${api.origin}${emailChangeLinkPath}?token=fixture_change_token_0123456789`;
    const { subject, text } = accountEmail(link, 'change-email', api, web);
    expect(subject).toBe('Confirm your new Assam Tea Mandi email');
    expect(text).toContain(
      `${web.origin}/account/change-email#token=fixture_change_token_0123456789`,
    );
    expect(text).toContain('expires in 30 minutes and works once');
    expect(text).not.toContain(api.origin);
    // A change-email token is accepted only on its own path, and vice versa.
    for (const [path, purpose] of [
      [
        '/v1/auth/verify-email?token=fixture_change_token_0123456789',
        'change-email',
      ],
      [
        `${emailChangeLinkPath}?token=fixture_change_token_0123456789`,
        'verify-email',
      ],
      [`${emailChangeLinkPath}?token=bad%20token`, 'change-email'],
    ] as const)
      expect(linkToken(new URL(path, api), purpose)).toBeNull();
    expect(() =>
      accountEmail(
        `https://elsewhere.example.invalid${emailChangeLinkPath}?token=fixture_change_token_0123456789`,
        'change-email',
        api,
        web,
      ),
    ).toThrow('Unexpected account link.');
  });

  it('renders every security notice as fixed text without links to anything but the site', () => {
    const notices: SecurityNotice[] = [
      'password-changed',
      'phone-changed',
      'email-change-requested',
      'email-changed',
      'account-deletion-requested',
      'account-deletion-approved',
      'account-deletion-rejected',
      'account-deletion-cancelled',
    ];
    for (const notice of notices) {
      const { subject, text } = securityNoticeEmail(notice, web);
      expect(subject).toMatch(/Assam Tea Mandi/);
      expect(text.startsWith(subject)).toBe(true);
      for (const url of text.match(/https?:\/\/\S+/g) ?? [])
        expect(new URL(url).origin).toBe(web.origin);
      expect(text).not.toMatch(/token|code:/i);
    }
    expect(securityNoticeEmail('email-change-requested', web).text).toContain(
      '/account/recovery',
    );
  });

  it('backgrounds sends and reports failures without address or link', async () => {
    const report = jest.fn();
    const failing = {
      sendLink: jest.fn().mockRejectedValue(new Error(`refused ${to}`)),
    };
    const email = backgroundEmail(failing, report);
    await expect(
      email.sendLink({
        to,
        purpose: 'reset-password',
        link: 'https://x.invalid/t',
      }),
    ).resolves.toBeUndefined();
    await new Promise<void>((resolve) => setImmediate(resolve));
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(report).toHaveBeenCalledWith({
      event: 'auth_email_delivery_failed',
      purpose: 'reset-password',
    });
    expect(JSON.stringify(report.mock.calls)).not.toMatch(/buyer|x\.invalid/);
  });

  it('enables production delivery with SMTP, keeps SMS unavailable until a provider is configured', () => {
    mockTransport();
    const delivery = withEnv(production, () => liveDelivery('marketplace'))!;
    expect(delivery).toMatchObject({ sms: null, baseURL: api.origin });
    expect(delivery.emailOnlyRecipient).toBeUndefined();
    expect(withEnv(production, () => liveDelivery('admin'))).not.toBeNull();
  });

  it('fails closed at startup instead of falling back to offline delivery', () => {
    mockTransport();
    const cases: [Record<string, string | undefined>, string][] = [
      [{ AUTH_EMAIL_DELIVERY: undefined }, 'AUTH_EMAIL_DELIVERY'],
      [{ AUTH_SMTP_PASSWORD: undefined }, 'AUTH_SMTP_PASSWORD'],
      [{ API_BASE_URL: 'http://api.example.invalid' }, 'API_BASE_URL'],
      [{ WEB_BASE_URL: 'https://www.example.invalid/app' }, 'WEB_BASE_URL'],
      [{ NODE_ENV: 'development' }, 'NODE_ENV'],
      [{ ASSAM_LOCAL_DEMO: 'enabled' }, 'ASSAM_LOCAL_DEMO'],
      [{ AUTH_LIVE_EMAIL_RECIPIENTS: to }, 'AUTH_LIVE_EMAIL_RECIPIENTS'],
      [
        { SELF_HOSTED_STAGING_EMAIL_ONLY: 'enabled' },
        'SELF_HOSTED_STAGING_EMAIL_ONLY',
      ],
      [
        { BETTER_AUTH_SECRET: production.AUTH_SESSION_SECRET },
        'BETTER_AUTH_SECRET',
      ],
      // A named but unreviewed SMS provider is an error, not a silent no-op.
      [{ SMS_DELIVERY_PROVIDER: 'jsk' }, 'SMS_DELIVERY_PROVIDER'],
      [{ SMS_DELIVERY_PROVIDER: 'unknown-provider' }, 'SMS_DELIVERY_PROVIDER'],
    ];
    for (const [override, name] of cases) {
      let thrown: unknown;
      try {
        withEnv({ ...production, ...override }, () =>
          liveDelivery('marketplace'),
        );
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(DeliveryConfigurationError);
      const error = thrown as DeliveryConfigurationError;
      expect(error.settings).toContain(name);
      expect(error.name).toBe('ConfigurationError');
      expect(error.message).not.toContain('synthetic');
    }
  });
});

describe('phone input normalization', () => {
  it.each([
    ['98765 43210', '+919876543210'],
    ['098765-43210', '+919876543210'],
    ['91 98765 43210', '+919876543210'],
    ['0091 98765 43210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['+91 0 98765 43210', '+919876543210'],
    ['(+91) 98765.43210', '+919876543210'],
    ['+1 (202) 555-0110', '+12025550110'],
  ])('normalizes %s', (input, expected) => {
    expect(normalizePhoneInput(input)).toBe(expected);
    expect(phoneInputPattern.test(expected)).toBe(true);
  });
  it.each(['12345', '+91 12345 67890', '55555 55555', '+91987654321', 'phone'])(
    'rejects %s after normalization',
    (input) => {
      const value = normalizePhoneInput(input);
      expect(typeof value === 'string' && phoneInputPattern.test(value)).toBe(
        false,
      );
    },
  );
});
