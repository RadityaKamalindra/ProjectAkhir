import { CallHandler, ExecutionContext, Injectable, NestInterceptor, StreamableFile } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, map } from 'rxjs';

export const RESPONSE_MESSAGE = 'responseMessage';
export const ResponseMessage = (msg: string) => (target: any, key?: any, desc?: any) => {
  Reflect.defineMetadata(RESPONSE_MESSAGE, msg, desc ? desc.value : target);
};

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  constructor(private reflector: Reflector) {}
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const message = this.reflector.get<string>(RESPONSE_MESSAGE, context.getHandler()) ?? 'OK';
    return next.handle().pipe(
      map((data) => {
        if (data instanceof StreamableFile) return data;
        if (data && typeof data === 'object' && 'items' in data && 'meta' in data) {
          return { success: true, message, data: data.items, meta: data.meta };
        }
        return { success: true, message, data: data ?? null };
      }),
    );
  }
}
