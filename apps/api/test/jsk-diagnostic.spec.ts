import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import type { ClientRequest, IncomingMessage } from 'node:http';
import https, { type RequestOptions } from 'node:https';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { runJskDiagnostic } from '../scripts/jsk-diagnostic';
import { jskSmsDelivery } from '../src/auth/self-hosted/jsk-sms';

describe('one-shot JSK diagnostic', () => {
  const config = {
    SMS_DELIVERY_PROVIDER: 'jsk',
    JSK_SMS_API_URL: 'https://jskbulkmarketing.in/app/smsapi/index.php',
    JSK_SMS_API_KEY: 'synthetic+#/&key',
    JSK_SMS_CAMPAIGN: 'fixture&campaign',
    JSK_SMS_ROUTE_ID: 'fixture+route',
    JSK_SMS_TYPE: 'text',
    JSK_SMS_SENDER_ID: 'PACOIN',
    JSK_SMS_DLT_ENTITY_ID: '1000000000000000001',
    JSK_SMS_DLT_TEMPLATE_ID: '1000000000000000002',
    JSK_SMS_APPROVED_TEMPLATE:
      'Dear User, your OTP for Paco Innovations LLP login is {#var#}. OTP valid for 10 minutes. Please do not share it with anyone.',
    AUTH_LIVE_SMS_RECIPIENTS: '+919000000001',
  };
  const withoutDltIds = {
    ...config,
    JSK_SMS_DLT_ENTITY_ID: undefined,
    JSK_SMS_DLT_TEMPLATE_ID: undefined,
  };
  const providerManaged = {
    ...withoutDltIds,
    JSK_DIAGNOSTIC_DLT_MODE: 'provider-managed',
  };
  let marker: string;
  let secondMarker: string;
  beforeEach(async () => {
    marker = join(await mkdtemp(join(tmpdir(), 'atm-jsk-test-')), 'attempt');
    secondMarker = join(dirname(marker), 'second-attempt');
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    for (const reservation of [marker, secondMarker])
      await unlink(reservation).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
      });
    await rmdir(dirname(marker));
  });

  it('keeps test two separate from the consumed first reservation and enforces the authorized routing', async () => {
    await writeFile(marker, 'first attempt');
    const send = jest.fn().mockResolvedValue({ status: 200, body: 'fixture' });
    const options = { marker, secondMarker, send };
    const secondConfig = {
      ...providerManaged,
      JSK_SMS_CAMPAIGN: '11488',
      JSK_SMS_ROUTE_ID: '3',
    };
    await expect(
      runJskDiagnostic(['--check'], secondConfig, options),
    ).resolves.toMatchObject({
      outcome: 'AUTHORIZATION_ALREADY_CONSUMED',
      attempted: false,
    });
    await expect(
      runJskDiagnostic(['--test-2', '--check'], secondConfig, options),
    ).resolves.toMatchObject({
      outcome: 'READY_FOR_SECOND_TEST',
      attempted: false,
    });
    await expect(
      runJskDiagnostic(
        ['--test-2', '--check'],
        { ...secondConfig, JSK_SMS_ROUTE_ID: '4' },
        options,
      ),
    ).resolves.toMatchObject({
      outcome: 'INVALID_CONFIGURATION',
      invalidSettings: ['JSK_SMS_ROUTE_ID'],
      attempted: false,
    });
    expect(send).not.toHaveBeenCalled();

    const results = await Promise.all([
      runJskDiagnostic(
        ['--test-2', '--authorized-once'],
        secondConfig,
        options,
      ),
      runJskDiagnostic(
        ['--test-2', '--authorized-once'],
        secondConfig,
        options,
      ),
    ]);
    expect(results.map(({ outcome }) => outcome).sort()).toEqual([
      'AUTHORIZATION_ALREADY_CONSUMED',
      'UNKNOWN',
    ]);
    expect(send).toHaveBeenCalledTimes(1);
    const { searchParams } = send.mock.calls[0]![0] as URL;
    expect(searchParams.get('key')).toBe(secondConfig.JSK_SMS_API_KEY);
    expect(searchParams.get('campaign')).toBe('11488');
    expect(searchParams.get('routeid')).toBe('3');
    expect(searchParams.get('senderid')).toBe('PACOIN');
    expect(searchParams.get('contacts')).toBe('6901615371');
    expect(await readFile(marker, 'utf8')).toBe('first attempt');
    await expect(
      runJskDiagnostic(['--test-2', '--check'], secondConfig, options),
    ).resolves.toMatchObject({
      outcome: 'AUTHORIZATION_ALREADY_CONSUMED',
      attempted: false,
    });
  });

  it('requires explicit one-shot execution and complete approved configuration', async () => {
    const send = jest.fn();
    const options = { marker, send };
    await expect(runJskDiagnostic([], config, options)).resolves.toMatchObject({
      outcome: 'CONFIRMATION_REQUIRED',
      attempted: false,
    });
    await expect(
      runJskDiagnostic(
        ['--authorized-once', 'different-target'],
        config,
        options,
      ),
    ).resolves.toMatchObject({
      outcome: 'CONFIRMATION_REQUIRED',
      attempted: false,
    });
    await expect(
      runJskDiagnostic(['--check'], config, options),
    ).resolves.toMatchObject({
      outcome: 'READY_FOR_ONE_SHOT_TEST',
      attempted: false,
    });
    await expect(
      runJskDiagnostic(
        ['--authorized-once'],
        { ...config, JSK_SMS_API_KEY: undefined },
        options,
      ),
    ).resolves.toMatchObject({
      outcome: 'INVALID_CONFIGURATION',
      attempted: false,
      invalidSettings: ['JSK_SMS_API_KEY'],
    });
    await expect(
      runJskDiagnostic(
        ['--authorized-once'],
        { ...config, DEPLOYMENT_ENV: 'production' },
        options,
      ),
    ).resolves.toMatchObject({
      outcome: 'UNSAFE_EXECUTION_ENVIRONMENT',
      attempted: false,
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('accepts provider-managed DLT only for an explicitly configured diagnostic', async () => {
    const send = jest.fn();
    const options = { marker, send };
    await expect(
      runJskDiagnostic(['--check'], withoutDltIds, options),
    ).resolves.toMatchObject({
      outcome: 'INVALID_CONFIGURATION',
      invalidSettings: ['JSK_SMS_DLT_ENTITY_ID', 'JSK_SMS_DLT_TEMPLATE_ID'],
    });
    await expect(
      runJskDiagnostic(['--check'], providerManaged, options),
    ).resolves.toEqual({
      outcome: 'READY_FOR_ONE_SHOT_TEST',
      attempted: false,
    });
    await expect(
      runJskDiagnostic(
        ['--check'],
        { ...providerManaged, JSK_SMS_APPROVED_TEMPLATE: undefined },
        options,
      ),
    ).resolves.toMatchObject({
      outcome: 'INVALID_CONFIGURATION',
      invalidSettings: ['JSK_SMS_APPROVED_TEMPLATE'],
    });
    await expect(
      runJskDiagnostic(
        ['--check'],
        { ...providerManaged, JSK_DIAGNOSTIC_DLT_MODE: 'unknown' },
        options,
      ),
    ).resolves.toMatchObject({
      outcome: 'INVALID_CONFIGURATION',
      invalidSettings: ['JSK_DIAGNOSTIC_DLT_MODE'],
    });
    expect(
      jskSmsDelivery(providerManaged, { acceptsSubmission: () => true }, send),
    ).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('submits just once across concurrent invocations and never reports echoed secrets or inferred acceptance', async () => {
    const send = jest.fn(async (url: URL) => ({
      status: 200,
      contentType: 'application/json; fixture=private',
      body: JSON.stringify({ echoed: url.href }),
    }));
    const options = { marker, send };
    const results = await Promise.all([
      runJskDiagnostic(['--authorized-once'], providerManaged, options),
      runJskDiagnostic(['--authorized-once'], providerManaged, options),
    ]);
    expect(send).toHaveBeenCalledTimes(1);
    const { searchParams } = send.mock.calls[0]![0];
    const message = searchParams.get('msg')!;
    expect(searchParams.get('contacts')).toBe('6901615371');
    expect(searchParams.get('key')).toBe(config.JSK_SMS_API_KEY);
    expect([...searchParams.keys()]).toEqual([
      'key',
      'campaign',
      'routeid',
      'type',
      'contacts',
      'senderid',
      'msg',
    ]);
    expect(message.replace(/\b\d{6}\b/, '{#var#}')).toBe(
      config.JSK_SMS_APPROVED_TEMPLATE,
    );
    expect(message).toMatch(/\b\d{6}\b/);
    expect(results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          outcome: 'UNKNOWN',
          attempted: true,
          completed: true,
          httpStatus: 200,
          contentType: 'application/json',
          bodySummary: 'JSON_OBJECT',
        }),
        expect.objectContaining({
          outcome: 'AUTHORIZATION_ALREADY_CONSUMED',
          attempted: false,
        }),
      ]),
    );
    const output = JSON.stringify(results);
    for (const key of ['key', 'contacts', 'msg'])
      expect(output).not.toContain(searchParams.get(key));
    expect(output).not.toContain(/\b\d{6}\b/.exec(message)![0]);
    await expect(
      runJskDiagnostic(['--check'], providerManaged, options),
    ).resolves.toMatchObject({
      outcome: 'AUTHORIZATION_ALREADY_CONSUMED',
      attempted: false,
    });
  });

  it.each(['timeout', 'redirect', 'oversize'] as const)(
    'records %s without following up or exposing a provider body',
    async (scenario) => {
      const abort = new AbortController();
      const deadline = jest
        .spyOn(AbortSignal, 'timeout')
        .mockReturnValue(abort.signal);
      const wire = jest
        .spyOn(https, 'request')
        .mockImplementation((...args: unknown[]) => {
          const handler = args[2] as (response: IncomingMessage) => void;
          const client = Object.assign(new EventEmitter(), {
            end() {
              if (scenario === 'timeout') {
                abort.abort();
                client.emit('error', new Error('private transport detail'));
                return;
              }
              handler(
                Object.assign(
                  Readable.from([
                    Buffer.alloc(scenario === 'oversize' ? 4097 : 10),
                  ]),
                  {
                    complete: true,
                    statusCode: scenario === 'redirect' ? 302 : 200,
                    headers: {
                      location: 'https://redirect.example.invalid',
                      'content-type': 'text/plain',
                    },
                  },
                ) as unknown as IncomingMessage,
              );
            },
          });
          return client as unknown as ClientRequest;
        });
      const options = { marker };
      const result = await runJskDiagnostic(
        ['--authorized-once'],
        config,
        options,
      );
      expect(result).toMatchObject({
        outcome: 'UNKNOWN',
        attempted: true,
        completed: scenario === 'redirect',
        httpStatus:
          scenario === 'timeout' ? null : scenario === 'redirect' ? 302 : 200,
      });
      expect(wire.mock.calls[0]![1] as RequestOptions).toMatchObject({
        method: 'GET',
        rejectUnauthorized: true,
        agent: false,
        signal: abort.signal,
      });
      expect(deadline).toHaveBeenCalledWith(5000);
      expect(JSON.stringify(result)).not.toMatch(
        /private transport|redirect\.example/,
      );
      await expect(
        runJskDiagnostic(['--authorized-once'], config, options),
      ).resolves.toMatchObject({
        outcome: 'AUTHORIZATION_ALREADY_CONSUMED',
        attempted: false,
      });
      expect(wire).toHaveBeenCalledTimes(1);
    },
  );
});
