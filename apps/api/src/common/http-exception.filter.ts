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
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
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
