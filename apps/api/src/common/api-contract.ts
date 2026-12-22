import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
interface HttpResponse { status(code: number): { json(body: unknown): void }; }

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
  path: string;
  at: string;
}

const CODE_BY_STATUS: Record<number, string> = {
  400: 'bad_request', 401: 'unauthenticated', 403: 'forbidden', 404: 'not_found',
  409: 'conflict', 412: 'precondition_failed', 428: 'confirmation_required', 429: 'rate_limited',
  500: 'internal_error',
};

/**
 * One error shape for every endpoint (P1-08.2): `{code, message, details?, path, at}`.
 * A controller that throws `{code, message}` keeps its code; otherwise the code follows the
 * status so clients can branch on a stable string rather than on the message.
 */
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<HttpResponse>();
    const request = host.switchToHttp().getRequest<{ originalUrl?: string; url?: string }>();
    const path = String(request?.originalUrl ?? request?.url ?? '');
    const at = new Date().toISOString();
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();
      if (typeof payload === 'string') {
        response.status(status).json({ code: CODE_BY_STATUS[status] ?? 'error', message: payload, path, at });
        return;
      }
      const body = payload as { code?: string; message?: string | string[]; details?: unknown; error?: string };
      const message = Array.isArray(body.message) ? body.message.join('; ') : body.message ?? body.error ?? 'Request failed';
      response.status(status).json({
        code: body.code ?? CODE_BY_STATUS[status] ?? 'error',
        message,
        details: body.details,
        path,
        at,
      });
      return;
    }
    const message = exception instanceof Error ? exception.message : 'Unexpected error';
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ code: 'internal_error', message, path, at });
  }
}

export interface PageParams { limit: number; offset: number; }
export interface PageMeta { total: number; limit: number; offset: number; hasMore: boolean; }

/** Capped pagination parameters. A caller cannot ask for more than `maxLimit` rows. */
export function pageParams(query: Record<string, unknown> | undefined, options: { defaultLimit?: number; maxLimit?: number } = {}): PageParams {
  const defaultLimit = options.defaultLimit ?? 50;
  const maxLimit = options.maxLimit ?? 200;
  const rawLimit = Number(query?.limit ?? defaultLimit);
  const rawOffset = Number(query?.offset ?? 0);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), maxLimit) : defaultLimit;
  const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? Math.floor(rawOffset) : 0;
  return { limit, offset };
}

export function pageMeta(total: number, params: PageParams): PageMeta {
  return { total, limit: params.limit, offset: params.offset, hasMore: params.offset + params.limit < total };
}
