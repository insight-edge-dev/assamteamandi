import 'reflect-metadata';
import {
  Body,
  Controller,
  Get,
  Post,
  Module,
  type INestApplication,
} from '@nestjs/common';
import { IsString, MinLength } from 'class-validator';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp, createOpenApi } from '../src/common/configure-app';
import { PublicRoute } from '../src/common/public-route';

class ProbeInput {
  @IsString()
  @MinLength(1)
  label!: string;
}

@Controller('failure')
@PublicRoute()
class FailureController {
  @Get() fail() {
    throw new Error('private-test-secret');
  }

  @Post('validation')
  validate(@Body() input: ProbeInput) {
    return input;
  }
}
@Module({ imports: [AppModule], controllers: [FailureController] })
class TestModule {}

describe('foundation HTTP contract', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await NestFactory.create(TestModule, { logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });

  it('returns versioned liveness with a server-owned request ID', async () => {
    const response = await request(app.getHttpServer())
      .get('/v1/health')
      .set('x-request-id', 'untrusted');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      service: 'assam-tea-mandi-api',
    });
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });
  it('returns a structured missing-route error', async () => {
    const response = await request(app.getHttpServer()).get('/v1/missing');
    expect(response.status).toBe(404);
    expect(response.body.error_code).toBe('NOT_FOUND');
    expect(response.body.request_id).toBe(response.headers['x-request-id']);
  });
  it('does not leak unexpected exception details', async () => {
    const response = await request(app.getHttpServer()).get('/v1/failure');
    expect(response.status).toBe(500);
    expect(response.body.error_code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(response.body)).not.toContain('private-test-secret');
  });
  it('allows only the configured browser origin', async () => {
    const response = await request(app.getHttpServer())
      .get('/v1/health')
      .set('Origin', 'https://untrusted.example');
    expect(response.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
  });
  it('exports a mobile-usable versioned schema', () => {
    const document = createOpenApi(app);
    expect(document.paths['/v1/health']?.get?.operationId).toBe('getHealth');
    expect(document.components?.schemas?.HealthDto).toBeDefined();
  });

  it('rejects invalid and unexpected fields with safe validation errors', async () => {
    const response = await request(app.getHttpServer())
      .post('/v1/failure/validation')
      .send({ label: 42, secret: 'private-input' });
    expect(response.status).toBe(422);
    expect(response.body.error_code).toBe('VALIDATION_FAILED');
    expect(JSON.stringify(response.body)).not.toContain('private-input');
  });

  it('accepts a validated DTO on the test-only probe', async () => {
    const response = await request(app.getHttpServer())
      .post('/v1/failure/validation')
      .send({ label: 'valid' });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ label: 'valid' });
  });
});
