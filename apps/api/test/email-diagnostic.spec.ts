import { mkdtemp, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import nodemailer from 'nodemailer';
import {
  readEmailDiagnosticConfig,
  runEmailDiagnostic,
} from '../scripts/email-diagnostic';

describe('Resend one-shot email diagnostic', () => {
  const recipient = 'fixture@example.invalid';
  const config = {
    AUTH_SMTP_HOST: 'smtp.resend.com',
    AUTH_SMTP_PORT: '465',
    AUTH_SMTP_TLS: 'tls',
    AUTH_SMTP_USER: 'resend',
    AUTH_SMTP_PASSWORD: 'synthetic-test-only-secret',
    AUTH_SMTP_FROM: 'no-reply@mail.assamteamandi.com',
    AUTH_SMTP_VERIFIED_DOMAIN: 'mail.assamteamandi.com',
    AUTH_EMAIL_DIAGNOSTIC_RECIPIENT: recipient,
  };
  let marker: string;
  let secondMarker: string;
  beforeEach(async () => {
    marker = join(await mkdtemp(join(tmpdir(), 'atm-resend-test-')), 'attempt');
    secondMarker = join(dirname(marker), 'second-attempt');
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    for (const path of [marker, secondMarker])
      await unlink(path).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
      });
    await rmdir(dirname(marker));
  });

  it('requires fresh approval of the configured Test #2 recipient and reserves it independently', async () => {
    await writeFile(marker, 'first attempt');
    const sendMail = jest.fn().mockResolvedValue({
      response: '250 accepted',
      accepted: [recipient],
      rejected: [],
    });
    const transport = jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail } as unknown as ReturnType<
        typeof nodemailer.createTransport
      >);
    const run = (action: string, approval?: string) =>
      runEmailDiagnostic(
        ['--test-2', action],
        {
          ...config,
          AUTH_EMAIL_DIAGNOSTIC_TEST_2_APPROVED_RECIPIENT: approval,
        },
        marker,
        secondMarker,
      );
    await expect(run('--check')).resolves.toMatchObject({
      outcome: 'BLOCKED',
      reservation: 'UNUSED',
      fields: { AUTH_EMAIL_DIAGNOSTIC_TEST_2_APPROVED_RECIPIENT: 'MISSING' },
    });
    await expect(
      run('--authorized-once', 'other@example.invalid'),
    ).resolves.toMatchObject({
      outcome: 'BLOCKED',
      attempted: false,
      fields: { AUTH_EMAIL_DIAGNOSTIC_TEST_2_APPROVED_RECIPIENT: 'FAIL' },
    });
    await expect(run('--check', recipient)).resolves.toMatchObject({
      outcome: 'READY',
      attempted: false,
      reservation: 'UNUSED',
    });
    expect(transport).not.toHaveBeenCalled();
    const results = await Promise.all([
      run('--authorized-once', recipient),
      run('--authorized-once', recipient),
    ]);
    expect(results.filter(({ attempted }) => attempted)).toHaveLength(1);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0]![0]).toMatchObject({
      to: recipient,
      subject: expect.stringContaining('Test #2'),
    });
    expect(await readFile(marker, 'utf8')).toBe('first attempt');
    await expect(run('--check', recipient)).resolves.toMatchObject({
      outcome: 'BLOCKED',
      reservation: 'CONSUMED',
    });
  });

  it('checks Test #2 against one root SMTP configuration and keeps approval separate', async () => {
    const envFile = join(dirname(marker), 'fixture.env');
    await writeFile(
      envFile,
      Object.entries(config)
        .map(([key, value]) => `${key}=${value}`)
        .join('\n'),
    );
    try {
      const args = ['--test-2', '--check'];
      const inherited = {
        ...config,
        AUTH_SMTP_VERIFIED_DOMAIN: '',
        AUTH_SMTP_FROM: 'other@example.invalid',
        AUTH_EMAIL_DIAGNOSTIC_RECIPIENT: 'other@example.invalid',
        AUTH_EMAIL_DIAGNOSTIC_TEST_2_APPROVED_RECIPIENT:
          'other@example.invalid',
      };
      const run = async (approval: string) =>
        runEmailDiagnostic(
          args,
          await readEmailDiagnosticConfig(
            args,
            {
              ...inherited,
              AUTH_EMAIL_DIAGNOSTIC_TEST_2_APPROVED_RECIPIENT: approval,
            },
            envFile,
          ),
          marker,
          secondMarker,
        );
      await expect(run('other@example.invalid')).resolves.toMatchObject({
        outcome: 'BLOCKED',
        attempted: false,
        fields: {
          AUTH_SMTP_VERIFIED_DOMAIN: 'PASS',
          AUTH_SMTP_FROM: 'PASS',
          AUTH_EMAIL_DIAGNOSTIC_TEST_2_APPROVED_RECIPIENT: 'FAIL',
        },
      });
      await expect(run(` ${recipient.toUpperCase()} `)).resolves.toMatchObject({
        outcome: 'READY',
        attempted: false,
        reservation: 'UNUSED',
      });
    } finally {
      await unlink(envFile);
    }
  });

  it('does a local-only preflight and blocks placeholders, unapproved recipients and production', async () => {
    const transport = jest.spyOn(nodemailer, 'createTransport');
    await expect(
      runEmailDiagnostic(['--check'], config, marker),
    ).resolves.toMatchObject({
      outcome: 'READY',
      attempted: false,
      reservation: 'UNUSED',
    });
    await expect(
      runEmailDiagnostic(
        ['--check'],
        {
          ...config,
          AUTH_SMTP_PASSWORD: 'RESEND_API_KEY_HERE',
          AUTH_EMAIL_DIAGNOSTIC_RECIPIENT: undefined,
        },
        marker,
      ),
    ).resolves.toMatchObject({
      outcome: 'BLOCKED',
      fields: {
        AUTH_SMTP_PASSWORD: 'FAIL',
        AUTH_EMAIL_DIAGNOSTIC_RECIPIENT: 'MISSING',
      },
    });
    await expect(
      runEmailDiagnostic(['--authorized-once', recipient], config, marker),
    ).resolves.toMatchObject({
      outcome: 'CONFIRMATION_REQUIRED',
      attempted: false,
    });
    await expect(
      runEmailDiagnostic(
        ['--check'],
        { ...config, NODE_ENV: 'production' },
        marker,
      ),
    ).resolves.toMatchObject({ outcome: 'BLOCKED', attempted: false });
    expect(transport).not.toHaveBeenCalled();
  });

  it('uses the shared TLS transport and reserves one harmless send across concurrent invocations', async () => {
    const sendMail = jest.fn().mockResolvedValue({
      response: `250 accepted ${recipient}`,
      accepted: [recipient],
      rejected: [],
    });
    const transport = jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail } as unknown as ReturnType<
        typeof nodemailer.createTransport
      >);
    const results = await Promise.all([
      runEmailDiagnostic(['--authorized-once'], config, marker),
      runEmailDiagnostic(['--authorized-once'], config, marker),
    ]);
    expect(transport).toHaveBeenCalledWith(
      expect.objectContaining({
        secure: true,
        tls: expect.objectContaining({ rejectUnauthorized: true }),
      }),
    );
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0]![0]).toMatchObject({
      to: recipient,
      text: 'This is a one-time SMTP delivery test. No action is required.',
    });
    expect(results).toContainEqual({
      outcome: 'SMTP_ACCEPTED',
      attempted: true,
      smtpStatus: 250,
      inboxDelivery: 'UNCONFIRMED',
    });
    expect(JSON.stringify(results)).not.toContain(recipient);
    await expect(
      runEmailDiagnostic(['--check'], config, marker),
    ).resolves.toMatchObject({
      outcome: 'BLOCKED',
      reservation: 'CONSUMED',
    });
  });

  it.each([
    [
      { code: 'ETIMEDOUT', timeoutType: 'CONNECT_TIMEOUT' },
      'SMTP_TIMEOUT',
      'CONNECT',
      null,
    ],
    [
      { code: 'ETIMEDOUT', timeoutType: 'GREETING_TIMEOUT' },
      'SMTP_TIMEOUT',
      'GREETING',
      null,
    ],
    [
      { code: 'ETIMEDOUT', timeoutType: 'UPGRADE_TIMEOUT' },
      'SMTP_TIMEOUT',
      'TLS_UPGRADE',
      null,
    ],
    [
      { code: 'ETIMEDOUT', timeoutType: 'SOCKET_TIMEOUT' },
      'SMTP_TIMEOUT',
      'SOCKET_IDLE',
      null,
    ],
    [
      { code: 'ETIMEDOUT', timeoutType: 'unrecognized private detail' },
      'SMTP_TIMEOUT',
      null,
      null,
    ],
    [{ code: 'EDNS' }, 'SMTP_CONNECTION_FAILED', 'DNS', null],
    [
      { code: 'ESOCKET', originalCode: 'ECONNREFUSED' },
      'SMTP_CONNECTION_FAILED',
      'CONNECT',
      null,
    ],
    [
      { code: 'ESOCKET', originalCode: 'ERR_TLS_CERT_ALTNAME_INVALID' },
      'SMTP_TLS_FAILED',
      'TLS',
      null,
    ],
    [{ code: 'ETLS' }, 'SMTP_TLS_FAILED', 'TLS', null],
    [
      { code: 'ESOCKET', originalCode: 'ECONNRESET' },
      'SMTP_UNKNOWN',
      null,
      null,
    ],
    [{ code: 'EAUTH', responseCode: 535 }, 'SMTP_AUTH_FAILED', 'AUTH', 535],
    [{ code: 'EENVELOPE', responseCode: 550 }, 'SMTP_REJECTED', null, 550],
  ] as const)(
    'redacts provider errors (%#) and consumes the reservation without retry',
    async (details, outcome, smtpStage, smtpStatus) => {
      const sendMail = jest
        .fn()
        .mockRejectedValue(
          Object.assign(
            new Error(
              `Private SMTP detail ${config.AUTH_SMTP_PASSWORD} ${recipient}`,
            ),
            details,
          ),
        );
      jest
        .spyOn(nodemailer, 'createTransport')
        .mockReturnValue({ sendMail } as unknown as ReturnType<
          typeof nodemailer.createTransport
        >);
      await expect(
        runEmailDiagnostic(['--authorized-once'], config, marker),
      ).resolves.toEqual({
        outcome,
        attempted: true,
        smtpStatus,
        smtpStage,
        inboxDelivery: 'UNCONFIRMED',
      });
      await expect(
        runEmailDiagnostic(['--authorized-once'], config, marker),
      ).resolves.toMatchObject({
        outcome: 'BLOCKED',
        attempted: false,
        reservation: 'CONSUMED',
      });
      expect(sendMail).toHaveBeenCalledTimes(1);
    },
  );
});
