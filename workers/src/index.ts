import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { errorHandler } from './middleware/error'
import { handleScheduled } from './scheduled'

type Bindings = {
  ANTHROPIC_API_KEY: string
  SUPABASE_URL: string
  SUPABASE_SERVICE_ROLE_KEY: string
}

const app = new Hono<{ Bindings: Bindings }>()

// CORS設定（Cloudflare Pagesドメインからのアクセス許可）
app.use('*', cors({
  origin: (origin) => {
    if (!origin) return '*'
    if (origin.endsWith('.pages.dev') || origin === 'http://localhost:5173') {
      return origin
    }
    return null
  },
  allowMethods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
  allowHeaders: ['Content-Type'],
}))

// ヘルスチェック
app.get('/', (c) => {
  return c.json({ data: { status: 'ok', service: 'ana-silver-center-api' }, error: null })
})

// エラーハンドリング
app.onError(errorHandler)

// 404
app.notFound((c) => {
  return c.json({ data: null, error: { code: 'NOT_FOUND', message: 'エンドポイントが存在しません。' } }, 404)
})

export default {
  fetch: app.fetch,
  scheduled: handleScheduled,
}
