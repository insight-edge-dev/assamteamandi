import {
  UnprocessableEntityException,
  ValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { referenceImportBodyLimit } from '../rates/reference-rate.dto';
import { HttpExceptionFilter } from './http-exception.filter';
import { requestContext } from './request-context.middleware';
import { ErrorDto } from './error.dto';
import { SessionInfrastructure } from '../auth/session-infrastructure';
import { configureTrustedIngress } from './trusted-ingress';

export function configureApp(app: INestApplication, webOrigin: string): void {
  app.setGlobalPrefix('v1');
  configureTrustedIngress(app);
  app.use(helmet());
  app.use(requestContext);
  // Only the Admin reference CSV import accepts a large JSON body; every other
  // route keeps the default 100 KB limit applied by Nest during init. The
  // wrapper must not be named `jsonParser`: Nest skips its global JSON parser
  // when a middleware with that name is already registered.
  const importParser = json({ limit: referenceImportBodyLimit });
  app.use(
    '/v1/admin/reference-rates/imports',
    function referenceImportBodyParser(
      req: Request,
      res: Response,
      next: NextFunction,
    ) {
      importParser(req, res, next);
    },
  );
  app.get(SessionInfrastructure).configure(app);
  app.enableCors({
    origin: new URL(webOrigin).origin,
    methods: ['GET', 'HEAD', 'OPTIONS', 'POST', 'PATCH', 'PUT', 'DELETE'],
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: () => new UnprocessableEntityException(),
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
}

export function createOpenApi(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Assam Tea Mandi API')
    .setDescription(
      'Public company, tea, taxonomy and approved-media discovery shared by web and future mobile clients. Contact destinations and private workflows are not exposed.',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .addBearerAuth({ type: 'http', scheme: 'bearer' }, 'admin-session')
    .addApiKey(
      { type: 'apiKey', name: 'X-Admin-API-Key', in: 'header' },
      'admin-bridge',
    )
    .addCookieAuth('atm_sid', { type: 'apiKey', in: 'cookie' }, 'web-session')
    .build();
  return SwaggerModule.createDocument(app, config, { extraModels: [ErrorDto] });
}
