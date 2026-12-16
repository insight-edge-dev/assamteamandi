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
    // Rethrow startup failures to the handler below instead of aborting.
    abortOnError: false,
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

void bootstrap().catch((error: unknown) => {
  // Configuration errors list variable names only, never their values.
  const detail =
    error instanceof Error && error.name === 'ConfigurationError'
      ? ` ${error.message}`
      : '';
  process.stderr.write(
    `API startup failed. Check environment configuration and port availability.${detail}\n`,
  );
  process.exitCode = 1;
});
