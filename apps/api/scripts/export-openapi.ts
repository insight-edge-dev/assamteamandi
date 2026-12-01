import 'reflect-metadata';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { configureApp, createOpenApi } from '../src/common/configure-app';

async function run(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    configureApp(app, 'http://localhost:3000');
    await app.init();
    await writeFile(
      resolve(process.cwd(), '../../packages/contracts/openapi.json'),
      `${JSON.stringify(createOpenApi(app), null, 2)}\n`,
    );
  } finally {
    await app.close();
  }
}
void run();
