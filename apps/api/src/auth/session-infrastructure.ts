import {
  Injectable,
  type INestApplication,
  type OnModuleDestroy,
} from '@nestjs/common';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { Pool } from 'pg';
import { authConfig, authUnavailable } from './auth.config';

declare module 'express-session' {
  interface SessionData {
    csrf?: string;
    flow?: {
      email?: string;
      /**
       * Identities this browser registered with their current password,
       * newest last (max 5); see MarketplaceAuth.registrationProof.
       */
      registeredIdentities?: string[];
      phone?: string;
      fullName?: string;
      recoveryEmail?: string;
      intentId?: string;
      contactProof?: string;
      /** Signed-in subject that owns this browser's bound selections. */
      subject?: string;
    };
  }
}

@Injectable()
export class SessionInfrastructure implements OnModuleDestroy {
  private pool?: Pool;
  get database(): Pool {
    if (!this.pool) authUnavailable();
    return this.pool;
  }
  configure(app: INestApplication) {
    const config = authConfig();
    if (!config.sessionReady) return;
    this.pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 8,
      connectionTimeoutMillis: 5000,
    });
    this.pool.on('error', () => {
      /* Request paths return sanitized failures; never log connection credentials. */
    });
    const Store = connectPgSimple(session);
    const middleware = session({
      name: config.cookieName,
      secret: config.secret,
      store: new Store({
        pool: this.pool,
        tableName: 'WebSession',
        createTableIfMissing: false,
        pruneSessionInterval: false,
        errorLog: () => {},
      }),
      saveUninitialized: false,
      resave: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        secure: config.production,
        sameSite: 'lax',
        path: '/',
        maxAge: config.idleMs,
      },
    });
    app.use(
      (
        req: import('express').Request,
        res: import('express').Response,
        next: import('express').NextFunction,
      ) => {
        if (/^\/v1\/(auth|me|contact|studio)(\/|$)/i.test(req.path))
          return middleware(req, res, next);
        next();
      },
    );
  }
  async onModuleDestroy() {
    await this.pool?.end();
  }
}
