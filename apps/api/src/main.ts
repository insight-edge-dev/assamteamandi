import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp, createOpenApi } from './common/configure-app';
import { validateEnvironment } from './config/environment';

async function bootstrap(): Promise<void> {
  const environment = validateEnvironment(process.env);
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn'],
  });
  configureApp(app, environment.WEB_BASE_URL);
  if (environment.NODE_ENV !== 'production') {
    SwaggerModule.setup('v1/docs', app, createOpenApi(app), {
      jsonDocumentUrl: '/v1/openapi.json',
    });
  }
  await app.listen(environment.API_PORT, '127.0.0.1');
  process.stdout.write(
    `${JSON.stringify({ event: 'api_started', port: environment.API_PORT })}\n`,
  );
}

void bootstrap().catch(() => {
  process.stderr.write(
    'API startup failed. Check environment configuration and port availability.\n',
  );
  process.exitCode = 1;
});
