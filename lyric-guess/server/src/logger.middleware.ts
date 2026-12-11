import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import type { Request, Response, NextFunction } from 'express';

function tail(value: string | string[] | undefined): string {
  const text = Array.isArray(value) ? value[0] : value;
  return text ? `***${text.slice(-6)}` : '-';
}

@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const { method, originalUrl, headers } = req;
    const url = originalUrl.replace(/(sessionId=)[^&]+/g, '$1***');
    const start = Date.now();

    const openid = tail(headers['x-tt-openid']);
    const anon = tail(headers['x-tt-anonymous-openid']);
    const delegate = headers['x-dy-delegatetoken'] ? 'present' : 'absent';
    this.logger.log(`→ ${method} ${url} openid=${openid} anon=${anon} delegate=${delegate}`);

    res.on('finish', () => {
      const ms = Date.now() - start;
      const { statusCode } = res;
      const level = statusCode >= 400 ? 'error' : 'log';
      this.logger[level](`← ${method} ${url} ${statusCode} +${ms}ms`);
    });

    next();
  }
}
