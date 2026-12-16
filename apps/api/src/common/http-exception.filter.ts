import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiProblem } from './api-problem';

const codes: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
};

/**
 * Body-parser (http-errors) failures such as malformed JSON or an oversized
 * body are client errors marked safe to expose; they are not HttpExceptions,
 * so without this they would surface as 500s.
 */
function exposedClientStatus(exception: unknown): number | undefined {
  if (typeof exception !== 'object' || exception === null) return undefined;
  const { status, expose } = exception as {
    status?: unknown;
    expose?: unknown;
  };
  return expose === true &&
    typeof status === 'number' &&
    status >= 400 &&
    status < 500
    ? status
    : undefined;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : (exposedClientStatus(exception) ?? HttpStatus.INTERNAL_SERVER_ERROR);
    response.status(status).json({
      error_code:
        exception instanceof ApiProblem
          ? exception.code
          : (codes[status] ??
            (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_FAILED')),
      message:
        exception instanceof ApiProblem
          ? exception.publicMessage
          : status >= 500
            ? 'An unexpected error occurred.'
            : 'The request could not be completed.',
      request_id: response.getHeader('x-request-id'),
    });
  }
}
