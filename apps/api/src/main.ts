import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { SlaService } from './sla/sla.service';
import { LoggingInterceptor } from './common/logging.interceptor';
import { GlobalHttpExceptionFilter } from './common/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: true });
  app.enableCors({ origin: true });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.useGlobalInterceptors(new LoggingInterceptor());
  app.useGlobalFilters(new GlobalHttpExceptionFilter());

  const port = parseInt(process.env.API_PORT ?? process.env.PORT ?? '3001', 10);
  const sla = app.get(SlaService);
  if (process.env.ENABLE_WORKERS !== 'false') {
    await sla.schedule();
  }
  await app.listen(port);
}
bootstrap();
