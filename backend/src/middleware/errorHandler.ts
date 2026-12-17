import { Request, Response, NextFunction } from 'express';
import { AppError, ErrorCodes } from '../utils/errors';
import { ZodError } from 'zod';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = req.headers['x-request-id'] || 'unknown';

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Input tidak valid',
        details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
      },
    });
    return;
  }

  const pgErr = err as { code?: string; message?: string };
  if (pgErr?.code === '23P01') {
    console.warn(
      JSON.stringify({
        level: 'warn',
        event: 'CONCURRENCY_CONFLICT_23P01',
        requestId,
      })
    );
    res.status(409).json({
      error: {
        code: ErrorCodes.SLOT_UNAVAILABLE,
        message: 'Slot sudah dipesan atau dikunci oleh pengguna lain',
      },
    });
    return;
  }

  console.error(
    JSON.stringify({
      level: 'error',
      requestId,
      message: err instanceof Error ? err.message : 'Unknown error',
      stack: err instanceof Error ? err.stack : undefined,
    })
  );

  res.status(500).json({
    error: {
      code: ErrorCodes.INTERNAL_SERVER_ERROR,
      message: 'Terjadi kesalahan pada server',
    },
  });
}
