// 共通レスポンスヘルパー
// 成功: { data: T, error: null }
// エラー: { data: null, error: { code: string, message: string } }

export function successResponse<T>(data: T) {
  return { data, error: null }
}

export function errorResponse(code: string, message: string, extra?: Record<string, unknown>) {
  return { data: null, error: { code, message, ...extra } }
}
