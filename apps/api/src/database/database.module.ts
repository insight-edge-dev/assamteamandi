import {
  Global,
  Injectable,
  Module,
  type OnModuleDestroy,
} from '@nestjs/common';
import { createDatabaseClient } from './client';
import type { PrismaClient } from '../generated/prisma/client';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private instance?: PrismaClient;

  get client(): PrismaClient {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('Database is not configured.');
    return (this.instance ??= createDatabaseClient(url));
  }

  async onModuleDestroy(): Promise<void> {
    await this.instance?.$disconnect();
  }
}

@Global()
@Module({ providers: [DatabaseService], exports: [DatabaseService] })
export class DatabaseModule {}
