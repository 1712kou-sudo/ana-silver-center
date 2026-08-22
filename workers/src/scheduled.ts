/**
 * scheduled.ts
 *
 * Cloudflare Workers Cron Trigger ハンドラ
 * Supabase 無料プランの自動一時停止（7日間アクセスなし）を防ぐため
 * 週1回 SELECT 1 クエリを実行してアクティブ状態を維持する。
 *
 * cron スケジュール: "0 0 * * 0" (毎週日曜 00:00 UTC)
 */

type Bindings = {
  SUPABASE_URL: string
  SUPABASE_SERVICE_ROLE_KEY: string
}

export async function handleScheduled(
  _event: ScheduledEvent,
  env: Bindings,
  _ctx: ExecutionContext,
): Promise<void> {
  const tag = '[keep-alive]'

  try {
    // Supabase REST API で最軽量クエリを実行（center テーブル件数の取得）
    const url = `${env.SUPABASE_URL}/rest/v1/center?select=count`
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        Accept: 'application/json',
        Prefer: 'count=exact',
      },
    })

    if (!res.ok) {
      console.error(`${tag} Supabase ping failed: ${res.status} ${res.statusText}`)
      return
    }

    const contentRange = res.headers.get('content-range') ?? 'unknown'
    console.log(`${tag} Supabase ping OK (content-range: ${contentRange})`)
  } catch (err) {
    console.error(`${tag} Unexpected error:`, err)
  }
}
