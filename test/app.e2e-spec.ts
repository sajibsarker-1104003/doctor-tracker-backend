import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

// Needs DATABASE_URL, JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (a throwaway database is fine).
describe('API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health is public', () => {
    return request(app.getHttpServer()).get('/api/v1/health').expect(200).expect(({ body }) => {
      expect(body.status).toBe('ok');
    });
  });

  it('GET /doctors needs a token', () => {
    return request(app.getHttpServer()).get('/api/v1/doctors').expect(401);
  });

  it('POST /auth/login validates the body', () => {
    return request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: 'nope' }).expect(400);
  });
});
