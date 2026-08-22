import type { Context } from 'hono'

export type AppErrorCode =
  | 'INVALID_INPUT'
  | 'INPUT_TOO_SHORT'
  | 'NOT_FOUND'
  | 'UNFIT_CONTRACT'
  | 'LLM_ERROR'
  | 'INTERNAL_ERROR'

export class AppError extends Error {
  constructor(
    public readonly code: AppErrorCode,
    message: string,
    public readonly status: number = 500,
    public readonly extra?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export function errorHandler(err: Error, c: Context) {
  if (err instanceof AppError) {
    const body: Record<string, unknown> = {
      data: null,
      error: { code: err.code, message: err.message, ...err.extra },
    }
    return c.json(body, err.status as 400 | 404 | 422 | 500)
  }

  console.error('Unhandled error:', err)
  return c.json(
    { data: null, error: { code: 'INTERNAL_ERROR', message: '内部サーバーエラーが発生しました。' } },
    500,
  )
}
