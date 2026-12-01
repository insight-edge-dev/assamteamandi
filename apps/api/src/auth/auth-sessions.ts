import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { z } from 'zod';
import { SessionInfrastructure } from './session-infrastructure';
import { AuthProvider, type ProviderTokens } from './provider';
import { TokenVault } from './token-vault';
import { authConfig, authUnavailable } from './auth.config';
import { ApiProblem } from '../common/api-problem';
import type { SelfHostedTokens } from './self-hosted/marketplace-auth';

const legacyTokenSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.number(),
  subject: z.uuid(),
});
const tokenSchema = z.union([
  z.object({
    kind: z.literal('better-auth'),
    accessToken: z.string().min(1),
    expiresAt: z.number(),
    subject: z.uuid(),
  }),
  legacyTokenSchema,
]);
export type MarketplaceTokens = ProviderTokens | SelfHostedTokens;
const matchesProvider = (tokens: MarketplaceTokens) =>
  'kind' in tokens === authConfig().selfHostedMarketplace;
const expired = () =>
  new ApiProblem(
    'SESSION_EXPIRED',
    'Your session has expired. Please sign in again.',
    401,
  );

@Injectable()
export class AuthSessions {
  constructor(
    private readonly infrastructure: SessionInfrastructure,
    private readonly provider: AuthProvider,
  ) {}
  private vault() {
    const config = authConfig();
    if (!config.sessionReady) authUnavailable();
    return new TokenVault(config.encryptionKey);
  }
  async establish(req: Request, tokens: MarketplaceTokens) {
    if (!req.session) authUnavailable();
    const flow = req.session.flow;
    await new Promise<void>((resolve, reject) =>
      req.session.regenerate((error) => (error ? reject(error) : resolve())),
    );
    req.session.csrf = randomBytes(32).toString('base64url');
    req.session.flow = flow;
    await new Promise<void>((resolve, reject) =>
      req.session.save((error) => (error ? reject(error) : resolve())),
    );
    await this.infrastructure.database.query(
      'INSERT INTO "AuthCredential" ("sessionId", "providerSubject", "encryptedTokens", "accessExpiresAt", "expiresAt") VALUES ($1,$2,$3,$4,$5)',
      [
        req.sessionID,
        tokens.subject,
        this.vault().seal(JSON.stringify(tokens), req.sessionID),
        new Date(tokens.expiresAt * 1000),
        new Date(Date.now() + authConfig().absoluteMs),
      ],
    );
  }
  async tokens(req: Request): Promise<MarketplaceTokens> {
    if (!req.session) throw expired();
    const db = await this.infrastructure.database.connect();
    try {
      await db.query('BEGIN');
      const result = await db.query<{
        encryptedTokens: string;
        expiresAt: Date;
        providerSubject: string;
      }>(
        'SELECT "encryptedTokens", "expiresAt", "providerSubject" FROM "AuthCredential" WHERE "sessionId"=$1 FOR UPDATE',
        [req.sessionID],
      );
      const row = result.rows[0];
      if (!row || row.expiresAt.getTime() <= Date.now()) throw expired();
      let tokens = tokenSchema.parse(
        JSON.parse(this.vault().open(row.encryptedTokens, req.sessionID)),
      );
      if (tokens.subject !== row.providerSubject || !matchesProvider(tokens))
        throw expired();
      if (tokens.expiresAt * 1000 <= Date.now() + 30000) {
        if ('kind' in tokens) throw expired();
        const refreshed = await this.provider.refresh(tokens.refreshToken);
        if (refreshed.subject !== row.providerSubject) throw expired();
        tokens = refreshed;
        await db.query(
          'UPDATE "AuthCredential" SET "encryptedTokens"=$2, "accessExpiresAt"=$3 WHERE "sessionId"=$1',
          [
            req.sessionID,
            this.vault().seal(JSON.stringify(tokens), req.sessionID),
            new Date(tokens.expiresAt * 1000),
          ],
        );
      }
      await db.query('COMMIT');
      return tokens;
    } catch (error) {
      await db.query('ROLLBACK');
      if (error instanceof ApiProblem) throw error;
      throw expired();
    } finally {
      db.release();
    }
  }
  async destroy(req: Request) {
    if (req.session)
      await new Promise<void>((resolve, reject) =>
        req.session.destroy((error) => (error ? reject(error) : resolve())),
      );
  }
  async revokeSubject(subject: string) {
    await this.infrastructure.database.query(
      'DELETE FROM "WebSession" WHERE sid IN (SELECT "sessionId" FROM "AuthCredential" WHERE "providerSubject"=$1)',
      [subject],
    );
  }
  async restartAnonymous(req: Request) {
    if (!req.session) authUnavailable();
    const { contactProof, intentId } = req.session.flow ?? {};
    await new Promise<void>((resolve, reject) =>
      req.session.regenerate((error) => (error ? reject(error) : resolve())),
    );
    // Retain selected public context/proof, never provider credentials or recovery data.
    req.session.flow = { contactProof, intentId };
    req.session.csrf = randomBytes(32).toString('base64url');
    await new Promise<void>((resolve, reject) =>
      req.session.save((error) => (error ? reject(error) : resolve())),
    );
  }
  async forLogout(req: Request): Promise<MarketplaceTokens | undefined> {
    if (!req.session || !authConfig().sessionReady) return undefined;
    const result = await this.infrastructure.database.query<{
      encryptedTokens: string;
    }>('SELECT "encryptedTokens" FROM "AuthCredential" WHERE "sessionId"=$1', [
      req.sessionID,
    ]);
    const row = result.rows[0];
    if (!row) return undefined;
    try {
      const tokens = tokenSchema.parse(
        JSON.parse(this.vault().open(row.encryptedTokens, req.sessionID)),
      );
      return matchesProvider(tokens) ? tokens : undefined;
    } catch {
      return undefined;
    }
  }
}
