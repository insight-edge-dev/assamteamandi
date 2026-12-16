import nodemailer from 'nodemailer';
import { resendEmailDelivery } from '../src/auth/self-hosted/resend-email';
import {
  jskSmsDelivery,
  type JskSubmissionContract,
} from '../src/auth/self-hosted/jsk-sms';
import {
  DeliveryConfigurationError,
  liveDelivery,
} from '../src/auth/self-hosted/live-delivery';

describe('Resend SMTP delivery', () => {
  const api = new URL('https://api.staging.example.invalid');
  const web = new URL('https://staging.example.invalid');
  const to = 'buyer@example.invalid';
  const config = {
    AUTH_SMTP_HOST: 'smtp.resend.com',
    AUTH_SMTP_PORT: '465',
    AUTH_SMTP_TLS: 'tls',
    AUTH_SMTP_USER: 'resend',
    AUTH_SMTP_PASSWORD: 'synthetic-smtp-credential',
    AUTH_SMTP_FROM: 'accounts@staging.example.invalid',
    AUTH_SMTP_VERIFIED_DOMAIN: 'staging.example.invalid',
    AUTH_LIVE_EMAIL_RECIPIENTS: to,
  };
  afterEach(() => jest.restoreAllMocks());

  it('makes single-recipient email acceptance staging-only and keeps SMS and Admin unavailable', async () => {
    const previous = process.env;
    const sendMail = jest
      .fn()
      .mockRejectedValue(new Error('synthetic provider rejection'));
    jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail } as unknown as ReturnType<
        typeof nodemailer.createTransport
      >);
    try {
      process.env = {
        ...previous,
        ...config,
        NODE_ENV: 'production',
        DEPLOYMENT_ENV: 'staging',
        SELF_HOSTED_STAGING_EMAIL_ONLY: 'enabled',
        SELF_HOSTED_LIVE_DELIVERY: '',
        API_BASE_URL: api.origin,
        WEB_BASE_URL: web.origin,
        BETTER_AUTH_SECRET: 'synthetic-better-auth-secret-for-fixtures',
        AUTH_PHONE_OTP_KEY: Buffer.alloc(32, 1).toString('base64'),
      };
      expect(liveDelivery()).toBeNull();
      const delivery = liveDelivery('marketplace')!;
      expect(delivery).toMatchObject({ sms: null, emailOnlyRecipient: to });
      await expect(
        delivery.email.sendLink({
          to,
          purpose: 'verify-email',
          link: `${api.origin}/v1/auth/verify-email?token=fixture`,
        }),
      ).resolves.toBeUndefined();
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(sendMail).toHaveBeenCalledTimes(1);
      process.env.AUTH_LIVE_EMAIL_RECIPIENTS = `${to},another@example.invalid`;
      expect(liveDelivery('marketplace')).toBeNull();
      process.env.AUTH_LIVE_EMAIL_RECIPIENTS = to;
      process.env.SELF_HOSTED_LIVE_DELIVERY = 'enabled';
      expect(liveDelivery('marketplace')).toBeNull();
      process.env.SELF_HOSTED_LIVE_DELIVERY = '';
      process.env.DEPLOYMENT_ENV = 'production';
      // Staging-only switches stop production startup instead of being ignored.
      expect(() => liveDelivery('marketplace')).toThrow(
        DeliveryConfigurationError,
      );
    } finally {
      process.env = previous;
    }
  });

  it('sends verification and recovery through verified TLS with canonical frontend links', async () => {
    const sendMail = jest
      .fn()
      .mockResolvedValue({ accepted: [to], rejected: [] });
    const createTransport = jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail } as unknown as ReturnType<
        typeof nodemailer.createTransport
      >);
    const email = resendEmailDelivery(config, api, web)!;
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.resend.com',
        port: 465,
        secure: true,
        tls: {
          servername: 'smtp.resend.com',
          rejectUnauthorized: true,
          minVersion: 'TLSv1.2',
        },
        dnsTimeout: 4000,
        connectionTimeout: 10000,
        greetingTimeout: 5000,
        socketTimeout: 10000,
      }),
    );
    await email.sendLink({
      to,
      purpose: 'verify-email',
      link: `${api.origin}/v1/auth/verify-email?token=fixture.jwt.signature&callbackURL=https://outside.example.invalid`,
    });
    await email.sendLink({
      to,
      purpose: 'reset-password',
      link: `${api.origin}/v1/auth/reset-password/fixture-reset-token`,
    });
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(sendMail.mock.calls[0]![0]).toMatchObject({
      to,
      text: expect.stringContaining(
        `${web.origin}/account/verify-email#token=fixture.jwt.signature`,
      ),
    });
    expect(sendMail.mock.calls[0]![0].text).not.toContain(
      'outside.example.invalid',
    );
    expect(sendMail.mock.calls[1]![0].text).toContain(
      `${web.origin}/account/reset-password#token=fixture-reset-token`,
    );
  });

  it('requires an authorized sender and recipients, redacts rejections and does not retry timeouts', async () => {
    expect(
      resendEmailDelivery(
        { ...config, AUTH_SMTP_VERIFIED_DOMAIN: undefined },
        api,
        web,
      ),
    ).toBeNull();
    expect(
      resendEmailDelivery(
        { ...config, AUTH_SMTP_FROM: 'accounts@other.example.invalid' },
        api,
        web,
      ),
    ).toBeNull();
    expect(
      resendEmailDelivery({ ...config, AUTH_SMTP_TLS: 'starttls' }, api, web),
    ).toBeNull();
    const sendMail = jest
      .fn()
      .mockRejectedValueOnce(
        new Error(`timeout: ${to} ${config.AUTH_SMTP_PASSWORD}`),
      )
      .mockResolvedValueOnce({ accepted: [], rejected: [to] });
    jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail } as unknown as ReturnType<
        typeof nodemailer.createTransport
      >);
    const email = resendEmailDelivery(config, api, web)!;
    const message = {
      to,
      purpose: 'verify-email' as const,
      link: `${api.origin}/v1/auth/verify-email?token=fixture-token`,
    };
    await email.sendLink({ ...message, to: 'unlisted@example.invalid' });
    await expect(
      email.sendLink({
        ...message,
        link: 'https://outside.example.invalid/v1/auth/verify-email?token=fixture-token',
      }),
    ).rejects.toEqual(new Error('Email delivery unavailable.'));
    expect(sendMail).not.toHaveBeenCalled();
    await expect(email.sendLink(message)).rejects.toEqual(
      new Error('Email delivery unavailable.'),
    );
    await expect(email.sendLink(message)).rejects.toEqual(
      new Error('Email delivery unavailable.'),
    );
    expect(sendMail).toHaveBeenCalledTimes(2);
  });
});

describe('JSK submission boundary', () => {
  const to = '+919000000001';
  const code = '003827';
  const config = {
    SMS_DELIVERY_PROVIDER: 'jsk',
    JSK_SMS_API_URL: 'https://jskbulkmarketing.in/app/smsapi/index.php',
    JSK_SMS_API_KEY: 'fixture+#/?&=key',
    JSK_SMS_CAMPAIGN: 'fixture&campaign',
    JSK_SMS_ROUTE_ID: 'fixture+route',
    JSK_SMS_TYPE: 'text',
    JSK_SMS_SENDER_ID: 'PACOIN',
    JSK_SMS_DLT_ENTITY_ID: '1000000000000000001',
    JSK_SMS_DLT_TEMPLATE_ID: '1000000000000000002',
    JSK_SMS_APPROVED_TEMPLATE:
      'Dear User, your OTP for Paco Innovations LLP login is {#var#}. OTP valid for 10 minutes. Please do not share it with anyone.',
    AUTH_LIVE_SMS_RECIPIENTS: to,
  };
  // These are deliberately synthetic response semantics, never wired into the app.
  const contract: JskSubmissionContract = {
    acceptsSubmission: ({ status, body }) =>
      status === 202 && body === 'fixture-accepted',
  };

  it('substitutes only the OTP and encodes precisely the documented parameters', async () => {
    const send = jest
      .fn()
      .mockResolvedValue({ status: 202, body: 'fixture-accepted' });
    await jskSmsDelivery(config, contract, send)!.sendVerificationCode({
      to,
      code,
    });
    expect(send).toHaveBeenCalledTimes(1);
    const url = send.mock.calls[0]![0] as URL;
    expect(url.origin + url.pathname).toEqual(config.JSK_SMS_API_URL);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      key: config.JSK_SMS_API_KEY,
      campaign: config.JSK_SMS_CAMPAIGN,
      routeid: config.JSK_SMS_ROUTE_ID,
      type: config.JSK_SMS_TYPE,
      senderid: 'PACOIN',
      contacts: '9000000001',
      msg: config.JSK_SMS_APPROVED_TEMPLATE.replace('{#var#}', code),
    });
    expect(url.search).toContain('contacts=9000000001');
    expect(url.search).toContain('campaign=fixture%26campaign');
  });

  it('rejects missing mapping evidence, invalid DLT settings and unapproved destinations', async () => {
    const send = jest.fn();
    expect(jskSmsDelivery(config, null, send)).toBeNull();
    for (const override of [
      { JSK_SMS_DLT_TEMPLATE_ID: '' },
      { JSK_SMS_DLT_ENTITY_ID: 'invalid' },
      {
        JSK_SMS_APPROVED_TEMPLATE: config.JSK_SMS_APPROVED_TEMPLATE.replace(
          '10 minutes',
          '5 minutes',
        ),
      },
      {
        JSK_SMS_APPROVED_TEMPLATE: config.JSK_SMS_APPROVED_TEMPLATE.replace(
          'Paco Innovations LLP',
          'Assam Tea Mandi',
        ),
      },
      {
        JSK_SMS_APPROVED_TEMPLATE: config.JSK_SMS_APPROVED_TEMPLATE + '{#var#}',
      },
      { JSK_SMS_SENDER_ID: 'ASSAMT' },
      { JSK_SMS_TYPE: 'unicode' },
      { JSK_SMS_ROUTE_ID: '' },
      { JSK_SMS_CAMPAIGN: '' },
      { JSK_SMS_APPROVED_TEMPLATE: config.JSK_SMS_APPROVED_TEMPLATE + ' ' },
      { JSK_SMS_API_URL: config.JSK_SMS_API_URL + '?unsigned=true' },
    ])
      expect(
        jskSmsDelivery({ ...config, ...override }, contract, send),
      ).toBeNull();
    await expect(
      jskSmsDelivery(config, contract, send)!.sendVerificationCode({
        to: '+919000000002',
        code,
      }),
    ).rejects.toEqual(new Error('SMS delivery unavailable.'));
    await expect(
      jskSmsDelivery(config, contract, send)!.sendVerificationCode({
        to: '9000000001',
        code,
      }),
    ).rejects.toEqual(new Error('SMS delivery unavailable.'));
    expect(send).not.toHaveBeenCalled();
  });

  it('does not infer acceptance from HTTP 200, follow redirects or retry ambiguous requests', async () => {
    const send = jest
      .fn()
      .mockResolvedValueOnce({
        status: 200,
        contentType: 'text/html',
        body: `Unrecognized fixture: ${to} ${code}`,
      })
      .mockResolvedValueOnce({ status: 200, body: '' })
      .mockResolvedValueOnce({
        status: 200,
        body: '<html>Unexpected reply</html>',
      })
      .mockResolvedValueOnce({ status: 400, body: 'fixture-accepted' })
      .mockResolvedValueOnce({ status: 302, body: 'fixture-accepted' })
      .mockRejectedValueOnce(
        new Error(`Timeout: ${config.JSK_SMS_API_KEY} ${to} ${code}`),
      );
    const sms = jskSmsDelivery(config, contract, send)!;
    for (let attempt = 0; attempt < 6; attempt++) {
      await expect(sms.sendVerificationCode({ to, code })).rejects.toEqual(
        new Error('SMS delivery unavailable.'),
      );
      expect(send).toHaveBeenCalledTimes(attempt + 1);
    }
  });

  it('keeps the application disabled in staging without reviewed JSK semantics and in production', () => {
    const previous = process.env;
    try {
      process.env = {
        ...previous,
        ...config,
        NODE_ENV: 'production',
        DEPLOYMENT_ENV: 'staging',
        SELF_HOSTED_LIVE_DELIVERY: 'enabled',
        API_BASE_URL: 'https://api.staging.example.invalid',
        WEB_BASE_URL: 'https://staging.example.invalid',
        BETTER_AUTH_SECRET: 'fixture-secret-with-at-least-32-characters',
        AUTH_PHONE_OTP_KEY: Buffer.alloc(32, 10).toString('base64'),
        AUTH_SMTP_HOST: 'smtp.resend.com',
        AUTH_SMTP_PORT: '465',
        AUTH_SMTP_TLS: 'tls',
        AUTH_SMTP_USER: 'resend',
        AUTH_SMTP_PASSWORD: 'synthetic-smtp-credential',
        AUTH_SMTP_FROM: 'accounts@staging.example.invalid',
        AUTH_SMTP_VERIFIED_DOMAIN: 'staging.example.invalid',
        AUTH_LIVE_EMAIL_RECIPIENTS: 'buyer@example.invalid',
      };
      expect(liveDelivery()).toBeNull();
      process.env.DEPLOYMENT_ENV = 'production';
      expect(() => liveDelivery()).toThrow(DeliveryConfigurationError);
    } finally {
      process.env = previous;
    }
  });
});
