import { Hono } from 'hono'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { AppError } from '../middleware/error'
import { successResponse } from '../middleware/response'
import {
  EXTRACT_HOLES_TOOL_WITH_SHORT_FLAG,
  buildSystemPromptBlocks,
  type UnitPriceRow,
} from '../lib/anthropic-schema'
import { toFulfillmentLevel } from '../utils/capacity'
import type { HoleCard, JobGroupCode, Fulfillment, CenterCapacityRow } from '../types'

type Bindings = {
  ANTHROPIC_API_KEY: string
  SUPABASE_URL: string
  SUPABASE_SERVICE_ROLE_KEY: string
}

const app = new Hono<{ Bindings: Bindings }>()

// リクエストスキーマ
const ExtractRequestSchema = z.object({
  center_id: z.string().uuid({ message: 'center_id は UUID 形式で指定してください。' }),
  raw_text: z.string().min(1, { message: '依頼内容を入力してください。' }),
  client_type: z.enum(['企業', '施設', '団体', '自治体'], {
    errorMap: () => ({ message: 'client_type は 企業/施設/団体/自治体 のいずれかを指定してください。' }),
  }),
})

type ExtractResult = { holes: HoleCard[]; tooShort: boolean }

// LLM 呼び出し（リトライ1回）
async function callAnthropicWithRetry(
  client: Anthropic,
  rawText: string,
  clientType: string,
  centerName: string,
  unitPrices: UnitPriceRow[],
): Promise<ExtractResult> {
  const systemBlocks = buildSystemPromptBlocks(unitPrices)
  const userMessage = `【発注元種別】${clientType}\n【センター名】${centerName}\n\n【依頼内容】\n${rawText}`

  async function attempt(): Promise<ExtractResult> {
    const response = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 4096,
      system: systemBlocks,
      tools: [EXTRACT_HOLES_TOOL_WITH_SHORT_FLAG],
      tool_choice: { type: 'tool', name: 'extract_holes' },
      messages: [{ role: 'user', content: userMessage }],
    })

    // tool_use ブロックを探す
    const toolUse = response.content.find((b) => b.type === 'tool_use' && b.name === 'extract_holes')
    if (!toolUse || toolUse.type !== 'tool_use') {
      throw new Error('LLM が extract_holes ツールを呼び出しませんでした。')
    }

    const input = toolUse.input as { holes: unknown[]; too_short?: boolean }
    if (!Array.isArray(input.holes)) {
      throw new Error('LLM のレスポンス形式が不正です。')
    }

    return { holes: input.holes as HoleCard[], tooShort: input.too_short === true }
  }

  try {
    return await attempt()
  } catch (e) {
    console.error('LLM 1st attempt failed:', e)
    try {
      return await attempt()
    } catch (e2) {
      console.error('LLM 2nd attempt failed:', e2)
      throw new AppError('LLM_ERROR', 'AI解析に失敗しました。手動で穴カードを作成してください。', 500)
    }
  }
}

// 充足余力スコアを取得してFulfillmentレベルマップを返す
async function getFulfillmentMap(
  supabase: ReturnType<typeof createClient>,
  centerId: string,
): Promise<Map<string, Fulfillment>> {
  const { data, error } = await supabase
    .from('center_capacity')
    .select('job_group_code, member_count, employed_count, capacity_score')
    .eq('center_id', centerId)
    .order('fiscal_year', { ascending: false })

  const map = new Map<string, Fulfillment>()
  if (error || !data) return map

  // 同じ職群は最新年度のみ使う（ORDER BY fiscal_year DESC なので先頭が最新）
  for (const row of data as CenterCapacityRow[]) {
    if (!map.has(row.job_group_code)) {
      map.set(row.job_group_code, toFulfillmentLevel(row.capacity_score))
    }
  }
  return map
}

// 入力の情報量チェック（単純なヒューリスティック）
function isInputTooShort(rawText: string): boolean {
  const trimmed = rawText.trim()
  // 空白のみ、または10文字未満
  if (trimmed.length < 10) return true
  return false
}

app.post('/', async (c) => {
  // バリデーション
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    throw new AppError('INVALID_INPUT', 'リクエストボディが不正です。', 400)
  }

  const parsed = ExtractRequestSchema.safeParse(body)
  if (!parsed.success) {
    const message = parsed.error.errors[0]?.message ?? 'リクエストパラメータが不正です。'
    throw new AppError('INVALID_INPUT', message, 400)
  }

  const { center_id, raw_text, client_type } = parsed.data

  // 空白のみチェック
  if (!raw_text.trim()) {
    throw new AppError('INPUT_TOO_SHORT', '情報が不足しています。作業場所・頻度・目的を追記してください。', 400)
  }
  if (isInputTooShort(raw_text)) {
    throw new AppError('INPUT_TOO_SHORT', '情報が不足しています。作業場所・頻度・目的を追記してください。', 400)
  }

  const supabase = createClient(c.env.SUPABASE_URL, c.env.SUPABASE_SERVICE_ROLE_KEY)

  // センター存在確認
  const { data: center, error: centerError } = await supabase
    .from('center')
    .select('id, name')
    .eq('id', center_id)
    .single()

  if (centerError || !center) {
    throw new AppError('NOT_FOUND', '指定されたセンターが見つかりません。', 404)
  }

  // 単価表取得（prompt caching に組み込む）
  const { data: unitPricesRaw } = await supabase
    .from('unit_price')
    .select('work_type, price_min, price_max, unit')
    .eq('center_id', center_id)

  const unitPrices: UnitPriceRow[] = (unitPricesRaw ?? []) as UnitPriceRow[]

  // Request レコード作成（LLM 呼び出し前に INSERT）
  const { data: requestRecord, error: requestError } = await supabase
    .from('request')
    .insert({ center_id, raw_text, client_type })
    .select('id')
    .single()

  if (requestError || !requestRecord) {
    throw new AppError('INTERNAL_ERROR', 'リクエストの保存に失敗しました。', 500)
  }

  const request_id = requestRecord.id as string

  // Anthropic API 呼び出し（unit price 付き system prompt + too_short 対応）
  const anthropic = new Anthropic({ apiKey: c.env.ANTHROPIC_API_KEY })
  const result = await callAnthropicWithRetry(
    anthropic,
    raw_text,
    client_type,
    (center as { name: string }).name,
    unitPrices,
  )

  // LLM が too_short と判定、または holes が空の場合
  if (result.tooShort || result.holes.length === 0) {
    throw new AppError('INPUT_TOO_SHORT', '情報が不足しています。作業場所・頻度・目的を追記してください。', 400)
  }

  let holes = result.holes

  // 10件超の処理
  const warnings: string[] = []
  if (holes.length > 10) {
    holes = holes.slice(0, 10)
    warnings.push('穴が10件を超えたため、上位10件のみ提示しています。粒度が細かすぎる可能性があります。')
  }

  // 充足可能性を付与
  const fulfillmentMap = await getFulfillmentMap(supabase, center_id)
  const holesWithFulfillment = holes.map((h) => ({
    ...h,
    fulfillment: fulfillmentMap.get(h.job_group_code as JobGroupCode) ?? ('判定不可' as Fulfillment),
    site_check_required: h.site_check_required ?? h.safety_risk === '高',
    skill_tags: h.skill_tags ?? [],
  }))

  return c.json(
    successResponse({
      request_id,
      holes: holesWithFulfillment,
      warnings,
    }),
    200,
  )
})

export { app as holesExtractRoute }
