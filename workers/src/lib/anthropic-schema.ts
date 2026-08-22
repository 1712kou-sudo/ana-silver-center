import type Anthropic from '@anthropic-ai/sdk'

// doc/api-specification.md の tool use スキーマそのまま
export const EXTRACT_HOLES_TOOL = {
  name: 'extract_holes',
  description: '発注元の自由文から外部委託可能な作業単位（穴）を切り出す',
  input_schema: {
    type: 'object' as const,
    properties: {
      holes: {
        type: 'array',
        maxItems: 10,
        items: {
          type: 'object',
          required: [
            'title', 'description', 'job_group_code',
            'contract_fit', 'contract_fit_reason',
            'safety_risk', 'safety_risk_reason',
          ],
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            job_group_code: {
              type: 'string',
              enum: ['技術', '技能', '事務', '管理', '折衝外交', '一般作業', 'サービス', '未分類'],
            },
            skill_tags: { type: 'array', items: { type: 'string' } },
            time_slot: { type: 'string' },
            frequency: { type: 'string' },
            duration_minutes: { type: 'integer' },
            price_min: { type: 'number' },
            price_max: { type: 'number' },
            price_unit: { type: 'string', enum: ['時間', '作業'] },
            contract_fit: { type: 'string', enum: ['適合', '要検討', '不適合'] },
            contract_fit_reason: { type: 'string' },
            safety_risk: { type: 'string', enum: ['低', '中', '高'] },
            safety_risk_reason: { type: 'string' },
            site_check_required: { type: 'boolean' },
          },
        },
      },
    },
    required: ['holes'],
  },
}

// ================================================================
// too_short フィールドをツールスキーマに追加したバージョン
// (input が短すぎて穴を切り出せない場合の通知用)
// ================================================================
export const EXTRACT_HOLES_TOOL_WITH_SHORT_FLAG = {
  ...EXTRACT_HOLES_TOOL,
  input_schema: {
    ...EXTRACT_HOLES_TOOL.input_schema,
    properties: {
      ...EXTRACT_HOLES_TOOL.input_schema.properties,
      too_short: {
        type: 'boolean' as const,
        description: '入力文が作業として成立しないほど情報不足の場合 true。その場合 holes は空配列にすること。',
      },
    },
  },
}

// ================================================================
// prompt caching 用 system プロンプト
// ================================================================

export type UnitPriceRow = {
  work_type: string
  price_min: number
  price_max: number
  unit: string
}

const SYSTEM_BASE = `あなたはシルバー人材センターの就業開拓支援AIです。
以下の職群定義・判定基準に従い、発注元の自由文から外部委託可能な作業単位「穴」を切り出してください。

【職群定義】
技術: 機械・電気・情報・土木等の専門技術を要する業務（電気工事、システム開発、CAD設計など）
技能: 庭木剪定・大工・左官等の熟練技能を要する業務（植木職人、大工仕事、調理など）
事務: 一般事務・受付・データ入力・経理補助等
管理: 施設管理・会計管理・財務アドバイス・ISO管理等
折衝外交: 営業訪問・交渉・渉外・広報等の対外的業務
一般作業: 清掃・荷物仕分け・草刈り・軽量物搬送等の軽作業
サービス: 介助補助・話し相手・育児支援・傾聴・ガイド等の対人サービス

【請負不適合の判定基準】
以下のいずれかに該当する場合は contract_fit = "不適合" とする:
1. 常時の指揮命令が必要な業務（「毎日9時から17時まで座っていてほしい」「シフトに入ってほしい」等）
2. 発注者の従業員と一体で作業する業務（「うちのスタッフと一緒に」「チームの一員として」等）
3. 発注者のシフトに組み込まれる業務（「シフト表に入れたい」「代わりに入ってほしい」等）

上記に準ずる曖昧な場合は "要検討" とする。
明確に独立した業務委託として成立する場合は "適合" とする。

【安全リスク判定基準】
高: 高所作業（2m以上）・機械操作（フォークリフト等）・重量物取扱い（20kg以上）・対人介助（入浴・移乗）・屋外長時間（熱中症リスク、夏場6時間以上）
中: 上記に準ずる軽度な条件（低所での脚立作業、軽量機械補助、短時間屋外等）
低: 室内作業・軽作業・事務・受付等の上記に非該当

【重要ルール】
- contract_fit_reason と safety_risk_reason は必ず1〜2文で具体的な根拠を説明すること
- 穴は最大10件まで（超える場合は重要度の高いものを優先）
- 入力文が短すぎて作業内容・場所・頻度が読み取れない場合は too_short = true とし holes を空配列にすること
- site_check_required は safety_risk = "高" の場合に true とすること`

/**
 * センター単価表をシステムプロンプトに組み込み、prompt caching 用ブロックを返す。
 * 単価表が変わらない限りキャッシュが有効になる（5分間）。
 */
export function buildSystemPromptBlocks(
  unitPrices: UnitPriceRow[],
): Anthropic.Messages.TextBlockParam[] {
  const priceSection =
    unitPrices.length > 0
      ? '\n\n【センター単価表】\n' +
        unitPrices.map((p) => `- ${p.work_type}: ${p.price_min}〜${p.price_max}円/${p.unit}`).join('\n')
      : ''

  return [
    {
      type: 'text',
      text: SYSTEM_BASE + priceSection,
      cache_control: { type: 'ephemeral' },
    },
  ]
}

/** 後方互換: 単価表なしの固定プロンプトブロック */
export const SYSTEM_PROMPT_BLOCKS: Anthropic.Messages.TextBlockParam[] = buildSystemPromptBlocks([])
