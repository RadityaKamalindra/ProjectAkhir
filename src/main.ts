import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1); // di belakang proxy (Render/Railway/Nginx) agar rate limit membaca IP asli
  app.disable('x-powered-by');
  app.use(helmet({
    // Swagger UI butuh inline script/style; CSP ketat hanya untuk production.
    contentSecurityPolicy: isProd ? { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'", "'unsafe-inline'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:'] } } : false,
    hsts: isProd,
  }));
  app.useBodyParser('json', { limit: '1mb' });

  const origins = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  app.enableCors({ origin: origins.length ? origins : false, credentials: true, methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'] });

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: false } }));

  const config = new DocumentBuilder()
    .setTitle('CompeteHub API')
    .setDescription('Student Competition Discovery & Achievement Tracking Platform — Discover. Compete. Grow.')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config), { swaggerOptions: { persistAuthorization: true } });

  const port = Number(process.env.PORT || 3000);
  await app.listen(port);
  new Logger('Bootstrap').log(`CompeteHub API: http://localhost:${port}/api/v1  |  Swagger: http://localhost:${port}/docs`);
}
bootstrap();
