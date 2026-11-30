import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { Observable, tap } from 'rxjs';
import type { AuthUser } from '../auth/auth.types.js';
import { AuditService } from './audit.service.js';

const MUTATING = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
const OBJECT_ID = /^[a-f\d]{24}$/i;
// never store anything about credential flows
const SKIP_PREFIXES = ['auth/'];

/**
 * Records who changed what. Only method, path, user and status code are stored,
 * never request bodies, so passwords and tokens can't leak into the log.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly audit: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: AuthUser }>();
    if (!MUTATING.has(req.method)) return next.handle();

    const path = req.originalUrl.split('?')[0].replace(/^\/api\/v\d+\//, '').replace(/\/+$/, '');
    if (SKIP_PREFIXES.some((p) => path.startsWith(p))) return next.handle();

    const segments = path.split('/');
    const resource = segments[0] ?? 'unknown';
    const resourceId = segments.find((s) => OBJECT_ID.test(s));

    const write = (statusCode: number) => {
      if (!req.user) return;
      this.audit.record({
        userId: req.user.id,
        userEmail: req.user.email,
        method: req.method,
        path: `/${path}`,
        resource,
        resourceId,
        statusCode,
      });
    };

    // Nest applies the final status after interceptors run, so work it out from the route metadata
    const custom = Reflect.getMetadata('__httpCode__', context.getHandler()) as number | undefined;
    const success = custom ?? (req.method === 'POST' ? 201 : 200);

    return next.handle().pipe(
      tap({
        next: () => write(success),
        error: (err: { status?: number; getStatus?: () => number }) =>
          write(err?.getStatus?.() ?? err?.status ?? 500),
      }),
    );
  }
}
