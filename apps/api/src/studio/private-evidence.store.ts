import { Injectable } from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import { spawn } from 'node:child_process';
import {
  access,
  constants,
  lstat,
  mkdir,
  open,
  realpath,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { dirname, isAbsolute, resolve } from 'node:path';
import { ApiProblem } from '../common/api-problem';
import { authConfig } from '../auth/auth.config';
import type { EvidenceScanStatus } from '../generated/prisma/enums';
import type { BusinessEvidenceAsset } from '../generated/prisma/client';
import { brochureRelease } from './brochure-policy';
import {
  CloudinaryMediaStorage,
  privateEvidencePrefix,
  stagingEvidencePrefix,
} from './cloudinary-media.storage';

export const maxEvidenceBytes = 10 * 1024 * 1024;
export const evidenceScanArguments = [
  '--no-summary',
  '--official-db-only=yes',
  '--fail-if-cvd-older-than=7',
  '--alert-encrypted=yes',
  '--alert-exceeds-max=yes',
  '--max-filesize=10M',
  '--max-scansize=30M',
  '-',
] as const;

export function evidenceScanVerdict(
  code: number | null,
  output: string,
): EvidenceScanStatus {
  if (code === 0 && /^stdin: OK\s*$/im.test(output)) return 'ACCEPTED';
  if (code === 1 && /^stdin: .+ FOUND\s*$/im.test(output)) return 'REJECTED';
  return 'PENDING';
}

/*
 * The EICAR anti-malware test string (a harmless industry standard every real
 * engine reports). Kept encoded so this source file is not itself flagged.
 * Outside local development a scanner is ready only if it accepts a benign
 * sample AND reports this one: a stub that always answers "OK" never passes.
 */
export const eicarTestSample = Buffer.from(
  'WDVPIVAlQEFQWzRcUFpYNTQoUF4pN0NDKTd9JEVJQ0FSLVNUQU5EQVJELUFOVElWSVJVUy1URVNULUZJTEUhJEgrSCo=',
  'base64',
);

type ScanScope = 'media' | 'evidence';
type Scanner = { executable: string; database: string };
const environment = () =>
  process.env.DEPLOYMENT_ENV ?? process.env.NODE_ENV ?? '';
const local = () => ['development', 'test'].includes(environment());
const storageUnavailable = () =>
  new ApiProblem(
    'EVIDENCE_STORAGE_UNAVAILABLE',
    'Private evidence storage is not configured for this environment.',
    503,
  );

/** Opaque storage keys never include an uploaded filename. No read URL is exposed. */
export interface EvidenceStore {
  put(
    organizationId: string,
    assetId: string,
    bytes: Buffer,
    scanStatus: EvidenceScanStatus,
  ): Promise<string>;
  remove(key: string): Promise<void>;
}

@Injectable()
export class PrivateEvidenceStore implements EvidenceStore {
  private scans = 0;
  private readiness?: {
    identity: string;
    until: number;
    result: Promise<boolean>;
  };

  constructor(private readonly cloudinary: CloudinaryMediaStorage) {}

  async readAccepted(asset: BusinessEvidenceAsset) {
    const unavailable = () =>
      new ApiProblem(
        'EVIDENCE_NOT_READY',
        'Private documents must pass safety checks before review.',
        409,
      );
    if (
      asset.scanStatus !== 'ACCEPTED' ||
      !(await this.reviewAvailable('evidence'))
    )
      throw unavailable();
    const bytes = await this.read(asset);
    if ((await this.scan(bytes, 'evidence')) !== 'ACCEPTED')
      throw unavailable();
    return bytes;
  }

  private stagingKey() {
    const input = process.env.PRIVATE_EVIDENCE_ENCRYPTION_KEY ?? '';
    const key = Buffer.from(input, 'base64');
    const sessionKey = Buffer.from(
      process.env.AUTH_TOKEN_ENCRYPTION_KEY ?? '',
      'base64',
    );
    if (
      environment() !== 'staging' ||
      process.env.PRIVATE_EVIDENCE_STAGING_ENABLED !== 'true' ||
      process.env.PRIVATE_EVIDENCE_STORAGE_PROVIDER !== 'cloudinary' ||
      !this.cloudinary.configured() ||
      key.length !== 32 ||
      key.toString('base64') !== input ||
      key.equals(sessionKey)
    )
      throw storageUnavailable();
    return key;
  }

  private async scanner(scope: ScanScope): Promise<Scanner | null> {
    try {
      if (local()) {
        if (authConfig().encryptionKey.length !== 32) return null;
      } else if (scope === 'evidence') {
        this.stagingKey();
      } else if (brochureRelease() !== 'staging') return null;
      const executable = process.env.PRIVATE_EVIDENCE_CLAMSCAN_PATH ?? '';
      const database = process.env.PRIVATE_EVIDENCE_CLAMAV_DATABASE_DIR ?? '';
      if (
        !isAbsolute(executable) ||
        (!local() && !database) ||
        (database && !isAbsolute(database))
      )
        return null;
      await access(executable, constants.X_OK);
      if (!(await lstat(executable)).isFile()) return null;
      if (database) {
        await access(database, constants.R_OK | constants.X_OK);
        if (!(await lstat(database)).isDirectory()) return null;
      }
      return { executable, database };
    } catch {
      return null;
    }
  }

  async reviewAvailable(scope: ScanScope = 'media') {
    const scanner = await this.scanner(scope);
    if (!scanner) return false;
    if (local()) return true;
    const identity = JSON.stringify(scanner);
    const now = Date.now();
    if (this.readiness?.identity === identity && this.readiness.until > now)
      return this.readiness.result;
    if (this.scans >= 2) return false;
    const result = (async () =>
      (await this.runScan(
        scanner,
        Buffer.from('Assam Tea Mandi scanner readiness.\n'),
      )) === 'ACCEPTED' &&
      (await this.runScan(scanner, eicarTestSample)) === 'REJECTED')();
    this.readiness = { identity, until: now + 30_000, result };
    return result;
  }

  async scan(
    bytes: Buffer,
    scope: ScanScope = 'media',
  ): Promise<EvidenceScanStatus> {
    if (bytes.length < 1 || bytes.length > maxEvidenceBytes) return 'REJECTED';
    const scanner = await this.scanner(scope);
    if (!scanner || this.scans >= 2) return 'PENDING';
    const verdict = await this.runScan(scanner, bytes);
    // A clean verdict counts only from a scanner that currently passes the
    // EICAR readiness probe; otherwise the file stays quarantined (PENDING).
    if (verdict === 'ACCEPTED' && !(await this.reviewAvailable(scope)))
      return 'PENDING';
    return verdict;
  }

  async requireSafeBrochure(bytes: Buffer) {
    const verdict = await this.scan(bytes);
    if (verdict === 'REJECTED')
      throw new ApiProblem(
        'UNSAFE_BROCHURE',
        'The brochure was rejected by the malware scanner.',
        422,
      );
    if (verdict !== 'ACCEPTED')
      throw new ApiProblem(
        'MEDIA_SCAN_UNAVAILABLE',
        'Brochure scanning did not return an accepted result.',
        503,
      );
  }

  private async runScan(
    scanner: Scanner,
    bytes: Buffer,
  ): Promise<EvidenceScanStatus> {
    this.scans++;
    try {
      return await new Promise<EvidenceScanStatus>((done) => {
        const child = spawn(
          scanner.executable,
          [
            ...(scanner.database ? [`--database=${scanner.database}`] : []),
            ...evidenceScanArguments,
          ],
          {
            stdio: ['pipe', 'pipe', 'ignore'],
            timeout: 10_000,
            killSignal: 'SIGKILL',
            windowsHide: true,
          },
        );
        let incomplete = false;
        let verdict = '';
        child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
          if (verdict.length + chunk.length > 8192) {
            incomplete = true;
            child.kill('SIGKILL');
          } else verdict += chunk;
        });
        child.stdin.on('error', () => {
          incomplete = true;
        });
        child.on('error', () => {
          incomplete = true;
        });
        child.on('close', (code) =>
          done(incomplete ? 'PENDING' : evidenceScanVerdict(code, verdict)),
        );
        child.stdin.end(bytes);
      });
    } catch {
      return 'PENDING';
    } finally {
      this.scans--;
    }
  }

  async read(asset: {
    id: string;
    organizationId: string;
    storageKey: string;
    byteSize: number;
    sha256: string;
  }) {
    try {
      const isLocal = local();
      const secret = isLocal ? authConfig().encryptionKey : this.stagingKey();
      const localKey = `${asset.organizationId}/${asset.id}.enc`;
      const cloudKey = `${isLocal ? privateEvidencePrefix : stagingEvidencePrefix}${localKey}`;
      if (
        (asset.storageKey !== cloudKey &&
          !(isLocal && asset.storageKey === localKey)) ||
        asset.byteSize < 1 ||
        asset.byteSize > maxEvidenceBytes
      )
        throw new Error('Invalid evidence reference');
      const expectedSize = asset.byteSize + 28;
      const encrypted =
        asset.storageKey === cloudKey
          ? await this.cloudinary.readPrivateEvidence(cloudKey, expectedSize)
          : await this.readLocal(localKey, expectedSize);
      if (encrypted.length !== expectedSize)
        throw new Error('Invalid evidence size');
      const decipher = createDecipheriv(
        'aes-256-gcm',
        secret,
        encrypted.subarray(0, 12),
      );
      decipher.setAAD(Buffer.from(`evidence:${asset.storageKey}`));
      decipher.setAuthTag(encrypted.subarray(-16));
      const bytes = Buffer.concat([
        decipher.update(encrypted.subarray(12, -16)),
        decipher.final(),
      ]);
      if (createHash('sha256').update(bytes).digest('hex') !== asset.sha256)
        throw new Error('Evidence checksum differs');
      return bytes;
    } catch {
      throw new ApiProblem(
        'EVIDENCE_UNAVAILABLE',
        'The private document could not be retrieved safely.',
        503,
      );
    }
  }

  private async readLocal(key: string, expectedSize: number) {
    const root = await realpath(this.root());
    const target = await realpath(this.path(key));
    if (target !== resolve(root, key)) throw new Error('Invalid evidence path');
    const file = await open(target, 'r');
    try {
      const metadata = await file.stat();
      if (!metadata.isFile() || metadata.size !== expectedSize)
        throw new Error('Invalid evidence size');
      const encrypted = Buffer.alloc(expectedSize);
      if (
        (await file.read(encrypted, 0, expectedSize, 0)).bytesRead !==
        expectedSize
      )
        throw new Error('Incomplete evidence');
      return encrypted;
    } finally {
      await file.close();
    }
  }

  private root() {
    return resolve(
      process.env.PRIVATE_EVIDENCE_DIR ?? 'uploads/private-evidence',
    );
  }

  private path(key: string) {
    if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.enc$/.test(key))
      throw new ApiProblem(
        'INVALID_EVIDENCE_KEY',
        'Evidence is unavailable.',
        404,
      );
    return resolve(this.root(), key);
  }

  async put(
    organizationId: string,
    assetId: string,
    bytes: Buffer,
    scanStatus: EvidenceScanStatus,
  ) {
    const isLocal = local();
    const secret = isLocal ? authConfig().encryptionKey : this.stagingKey();
    const localKey = `${organizationId}/${assetId}.enc`;
    const target = this.path(localKey);
    const provider = process.env.PRIVATE_EVIDENCE_STORAGE_PROVIDER ?? 'local';
    if (provider !== 'local' && provider !== 'cloudinary')
      throw new ApiProblem(
        'EVIDENCE_STORAGE_UNAVAILABLE',
        'Private evidence storage is unavailable.',
        503,
      );
    if (scanStatus === 'REJECTED')
      throw new ApiProblem(
        'EVIDENCE_UNSAFE',
        'This private document did not pass its safety scan.',
        422,
      );
    if (provider === 'cloudinary' && scanStatus !== 'ACCEPTED')
      throw new ApiProblem(
        'EVIDENCE_NOT_READY',
        'The private document must be scanned before storage.',
        409,
      );
    if (bytes.length < 1 || bytes.length > maxEvidenceBytes)
      throw new ApiProblem(
        'INVALID_EVIDENCE_FILE',
        'Choose a document up to 10 MB.',
        422,
      );
    const key =
      provider === 'cloudinary'
        ? `${isLocal ? privateEvidencePrefix : stagingEvidencePrefix}${localKey}`
        : localKey;
    if (secret.length !== 32)
      throw new ApiProblem(
        'EVIDENCE_STORAGE_UNAVAILABLE',
        'Private evidence upload is not configured for this environment.',
        503,
      );
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', secret, nonce);
    cipher.setAAD(Buffer.from(`evidence:${key}`));
    const encrypted = Buffer.concat([
      nonce,
      cipher.update(bytes),
      cipher.final(),
      cipher.getAuthTag(),
    ]);
    if (provider === 'cloudinary') {
      await this.cloudinary.putPrivateEvidence(key, encrypted);
      return key;
    }
    await mkdir(dirname(target), { recursive: true, mode: 0o700 });
    await writeFile(target, encrypted, { flag: 'wx', mode: 0o600 });
    return key;
  }

  async remove(key: string) {
    if (!local()) {
      this.stagingKey();
      if (!key.startsWith(stagingEvidencePrefix)) throw storageUnavailable();
    } else if (key.startsWith(stagingEvidencePrefix))
      throw storageUnavailable();
    if (key.startsWith(privateEvidencePrefix)) {
      await this.cloudinary.removePrivateEvidence(key);
      return;
    }
    try {
      await unlink(this.path(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}
