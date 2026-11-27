import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';

const STATUS_TEXT: Record<number, string> = {
  400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found',
  409: 'Conflict', 413: 'Payload Too Large', 422: 'Unprocessable Entity', 429: 'Too Many Requests',
  500: 'Internal Server Error',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      message = typeof body === 'string' ? body : ((body as any).message ?? exception.message);
    } else if (exception instanceof QueryFailedError) {
      const code = (exception as any).driverError?.code ?? (exception as any).code;
      if (code === '23505') { statusCode = 409; message = 'Data sudah ada (duplikat)'; }
      else if (code === '23503') { statusCode = 409; message = 'Data masih terhubung dengan data lain'; }
      else if (code === '23514' || code === '23502') { statusCode = 422; message = 'Data melanggar aturan database'; }
      else { this.logger.error(exception.message, exception.stack); }
    } else if ((exception as any)?.type === 'entity.too.large') {
      statusCode = 413; message = 'Request terlalu besar';
    } else {
      // Detail internal hanya ke log, tidak ke client.
      this.logger.error((exception as Error)?.message, (exception as Error)?.stack);
    }

    res.status(statusCode).json({
      success: false,
      message,
      statusCode,
      error: STATUS_TEXT[statusCode] ?? 'Error',
    });
  }
}
