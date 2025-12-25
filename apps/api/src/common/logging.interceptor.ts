import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { tap } from 'rxjs/operators';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest<Request>() as any;
    const id = randomUUID();
    const started = Date.now();
    return next.handle().pipe(
      tap(() => {
        const duration = Date.now() - started;
        const payload = {
          requestId: id,
          method: req?.method,
          url: req?.url,
          status: req?.res?.statusCode,
          durationMs: duration,
        };
        // eslint-disable-next-line no-console
        console.log(JSON.stringify(payload));
      }),
    );
  }
}
