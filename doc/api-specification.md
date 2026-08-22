# API仕様書: ANA — シルバー人材センター向け「穴づくり」支援ツール

---

## 共通仕様

### ベースURL
```
https://<workers-subdomain>.workers.dev
```

### リクエストヘッダー

| ヘッダー | 値 | 必須 |
|---|---|---|
| Content-Type | application/json | POST時必須 |

### レスポンス共通形式

**成功時**
```json
{
  "data": { ... },
  "error": null
}
```

**エラー時**
```json
{
  "data": null,
  "error": {
    "code": "ERROR_CODE",
    "message": "エラーメッセージ"
  }
}
```

### エラーコード一覧

| HTTPステータス | code | 説明 |
|---|---|---|
| 400 | INVALID_INPUT | リクエストパラメータ不正 |
| 400 | INPUT_TOO_SHORT | 入力文が短すぎる（作業として成立しない） |
| 404 | NOT_FOUND | 指定されたリソースが存在しない |
| 422 | UNFIT_CONTRACT | 請負不適合の穴が含まれており処理できない |
| 500 | LLM_ERROR | LLM APIエラー（リトライ後も失敗） |
| 500 | INTERNAL_ERROR | 内部サーバーエラー |

---

## エンドポイント一覧

| # | メソッド | パス | 機能 |
|---|---|---|---|
| 1 | POST | `/api/holes/extract` | 自由文から穴カードを生成（LLM呼び出し） |
| 2 | POST | `/api/holes` | 確定した穴カードを保存 |
| 3 | PATCH | `/api/holes/:id` | 穴カードを更新（上書きログ記録） |
| 4 | GET | `/api/centers/:id/capacity` | センターの職群別充足余力スコアを取得 |
| 5 | POST | `/api/requests/:id/document` | 確定した穴から依頼書テキストを生成 |
| 6 | GET | `/api/holes/unfilled` | 未充足の穴を地図表示用に取得 |

---

## 1. POST /api/holes/extract

### 概要
発注元の自由文と center_id を受け取り、Anthropic API（tool use）を呼び出して穴カード配列を返す。穴は最大10件。

### リクエスト

```json
{
  "center_id": "uuid",
  "raw_text": "発注元からの自由文（メール本文・電話メモ等）",
  "client_type": "企業 | 施設 | 団体 | 自治体"
}
```

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| center_id | string (uuid) | 必須 | センターID |
| raw_text | string | 必須 | 発注元の自由文。50文字以上を推奨 |
| client_type | string (enum) | 必須 | 企業 / 施設 / 団体 / 自治体 |

### レスポンス 200 OK

```json
{
  "data": {
    "request_id": "uuid",
    "holes": [
      {
        "title": "受付・来客対応",
        "description": "月・水・金の9〜12時に受付窓口で来訪者の案内と電話応対を行う",
        "job_group_code": "事務",
        "skill_tags": ["PC操作", "電話応対"],
        "time_slot": "09:00〜12:00",
        "frequency": "週3回（月水金）",
        "duration_minutes": 180,
        "price_min": 1000,
        "price_max": 1200,
        "price_unit": "時間",
        "contract_fit": "要検討",
        "contract_fit_reason": "来訪者に随時対応するため、常時の指揮命令関係が生じる可能性があります。業務範囲を事前に明確化することを推奨します。",
        "safety_risk": "低",
        "safety_risk_reason": "室内での受付業務であり、身体的リスクは低いと判定しました。",
        "fulfillment": "高",
        "site_check_required": false
      }
    ],
    "warnings": [
      "穴が10件を超えたため、上位10件のみ提示しています。粒度が細かすぎる可能性があります。"
    ]
  },
  "error": null
}
```

| フィールド | 型 | 説明 |
|---|---|---|
| request_id | string (uuid) | 生成されたRequestレコードのID |
| holes | array | 穴カードオブジェクトの配列（最大10件） |
| holes[].job_group_code | string (enum) | 技術 / 技能 / 事務 / 管理 / 折衝外交 / 一般作業 / サービス / 未分類 |
| holes[].contract_fit | string (enum) | 適合 / 要検討 / 不適合 |
| holes[].contract_fit_reason | string | 必須。判定根拠（1〜2文） |
| holes[].safety_risk | string (enum) | 低 / 中 / 高 |
| holes[].safety_risk_reason | string | 必須。判定根拠（1〜2文） |
| holes[].fulfillment | string (enum) | 高 / 中 / 低 / 判定不可 |
| holes[].site_check_required | boolean | 安全リスク「高」の場合は true |
| warnings | array | 警告メッセージの配列（なければ空配列） |

### エラーレスポンス

**400 INPUT_TOO_SHORT**
```json
{
  "data": null,
  "error": {
    "code": "INPUT_TOO_SHORT",
    "message": "情報が不足しています。作業場所・頻度・目的を追記してください。"
  }
}
```

**500 LLM_ERROR**
```json
{
  "data": null,
  "error": {
    "code": "LLM_ERROR",
    "message": "AI解析に失敗しました。手動で穴カードを作成してください。"
  }
}
```

### Anthropic API tool use スキーマ

Workers内部でAnthropicに渡すtoolの定義：

```json
{
  "name": "extract_holes",
  "description": "発注元の自由文から外部委託可能な作業単位（穴）を切り出す",
  "input_schema": {
    "type": "object",
    "properties": {
      "holes": {
        "type": "array",
        "maxItems": 10,
        "items": {
          "type": "object",
          "required": [
            "title", "description", "job_group_code",
            "contract_fit", "contract_fit_reason",
            "safety_risk", "safety_risk_reason"
          ],
          "properties": {
            "title": { "type": "string" },
            "description": { "type": "string" },
            "job_group_code": {
              "type": "string",
              "enum": ["技術", "技能", "事務", "管理", "折衝外交", "一般作業", "サービス", "未分類"]
            },
            "skill_tags": { "type": "array", "items": { "type": "string" } },
            "time_slot": { "type": "string" },
            "frequency": { "type": "string" },
            "duration_minutes": { "type": "integer" },
            "price_min": { "type": "number" },
            "price_max": { "type": "number" },
            "price_unit": { "type": "string", "enum": ["時間", "作業"] },
            "contract_fit": {
              "type": "string",
              "enum": ["適合", "要検討", "不適合"]
            },
            "contract_fit_reason": { "type": "string" },
            "safety_risk": {
              "type": "string",
              "enum": ["低", "中", "高"]
            },
            "safety_risk_reason": { "type": "string" },
            "site_check_required": { "type": "boolean" }
          }
        }
      }
    },
    "required": ["holes"]
  }
}
```

---

## 2. POST /api/holes

### 概要
事務局が内容を確認・編集した穴カードをDBに保存する。

### リクエスト

```json
{
  "request_id": "uuid",
  "holes": [
    {
      "title": "受付・来客対応",
      "description": "月・水・金の9〜12時に受付窓口で来訪者の案内と電話応対を行う",
      "job_group_code": "事務",
      "skill_tags": ["PC操作", "電話応対"],
      "time_slot": "09:00〜12:00",
      "frequency": "週3回（月水金）",
      "duration_minutes": 180,
      "price_min": 1000,
      "price_max": 1200,
      "price_unit": "時間",
      "contract_fit": "要検討",
      "contract_fit_reason": "常時の応対のため指揮命令関係が生じる可能性があります。",
      "safety_risk": "低",
      "safety_risk_reason": "室内業務であり身体的リスクは低いです。",
      "status": "未充足"
    }
  ]
}
```

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| request_id | string (uuid) | 必須 | 対応するRequestのID |
| holes | array | 必須 | 穴カードオブジェクトの配列 |
| holes[].status | string (enum) | 必須 | 未充足 / 充足 / 取下げ |

### レスポンス 201 Created

```json
{
  "data": {
    "saved_count": 1,
    "hole_ids": ["uuid-1"]
  },
  "error": null
}
```

---

## 3. PATCH /api/holes/:id

### 概要
穴カードを更新する。AI判定フィールド（contract_fit / safety_risk）を変更した場合は上書き理由を必須とし、OverrideLogに記録する。

### パスパラメータ

| パラメータ | 型 | 説明 |
|---|---|---|
| id | string (uuid) | 穴カードID |

### リクエスト

```json
{
  "title": "受付・来客対応（修正版）",
  "contract_fit": "不適合",
  "contract_fit_override_reason": "現地確認の結果、常駐シフトへの組み込みが判明したため",
  "safety_risk": "中",
  "safety_risk_override_reason": "長時間立ち仕事による腰部負担が確認されたため",
  "status": "取下げ"
}
```

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| contract_fit_override_reason | string | contract_fit変更時必須 | 10文字以上 |
| safety_risk_override_reason | string | safety_risk変更時必須 | 10文字以上 |

### レスポンス 200 OK

```json
{
  "data": {
    "id": "uuid",
    "updated_fields": ["contract_fit", "safety_risk", "status"],
    "override_logs_created": 2
  },
  "error": null
}
```

---

## 4. GET /api/centers/:id/capacity

### 概要
指定センターの職群別充足余力スコアを返す。充足余力スコア = 会員数 ÷ 就業実人員。

### パスパラメータ

| パラメータ | 型 | 説明 |
|---|---|---|
| id | string (uuid) | センターID |

### クエリパラメータ

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| fiscal_year | integer | 任意 | 年度（省略時は最新年度） |

### レスポンス 200 OK

```json
{
  "data": {
    "center_id": "uuid",
    "center_name": "○○シルバー人材センター",
    "fiscal_year": 2024,
    "capacities": [
      {
        "job_group_code": "事務",
        "member_count": 120,
        "employed_count": 45,
        "capacity_score": 2.67,
        "fulfillment_level": "高"
      },
      {
        "job_group_code": "技術",
        "member_count": 30,
        "employed_count": 28,
        "capacity_score": 1.07,
        "fulfillment_level": "低"
      }
    ],
    "note": "充足余力スコアは公開統計からの推定値です。因果を主張するものではありません。"
  },
  "error": null
}
```

| フィールド | 型 | 説明 |
|---|---|---|
| capacities[].capacity_score | number | 会員数 ÷ 就業実人員（小数第2位まで） |
| capacities[].fulfillment_level | string (enum) | 高（2.0以上）/ 中（1.2〜1.99）/ 低（1.2未満）/ 判定不可 |

### エラーレスポンス

**404 NOT_FOUND**（センターが存在しない、またはデータがない）
```json
{
  "data": null,
  "error": {
    "code": "NOT_FOUND",
    "message": "指定されたセンターの統計データが見つかりません。"
  }
}
```

---

## 5. POST /api/requests/:id/document

### 概要
指定したRequestに紐づく確定済み穴カードから、発注元向け依頼書テキスト（Markdown形式）を生成する。

### パスパラメータ

| パラメータ | 型 | 説明 |
|---|---|---|
| id | string (uuid) | RequestのID |

### リクエスト

リクエストボディなし（Content-Type不要）

### レスポンス 200 OK

```json
{
  "data": {
    "document": "# 業務依頼内容書\n\n## 作業名: 受付・来客対応\n\n..."
  },
  "error": null
}
```

| フィールド | 型 | 説明 |
|---|---|---|
| document | string | Markdown形式の依頼書テキスト |

### エラーレスポンス

**422 UNFIT_CONTRACT**（請負不適合の穴が確定済みに含まれる場合）
```json
{
  "data": null,
  "error": {
    "code": "UNFIT_CONTRACT",
    "message": "請負不適合と判定された穴カードが含まれています。依頼書を生成できません。対象穴を取下げるか、判定を見直してください。",
    "unfit_hole_ids": ["uuid-2"]
  }
}
```

**400 INVALID_INPUT**（確定済み穴が0件）
```json
{
  "data": null,
  "error": {
    "code": "INVALID_INPUT",
    "message": "確定済みの穴カードが存在しません。"
  }
}
```

---

## 6. GET /api/holes/unfilled

### 概要
未充足・充足困難と判定された穴を区市町村単位で集計して返す。地図ヒートマップ用。

### クエリパラメータ

| パラメータ | 型 | 必須 | 説明 |
|---|---|---|---|
| job_group | string | 任意 | 職群コードでフィルタ（省略時は全職群） |
| area | string | 任意 | 市区町村コード（JIS X 0402準拠）でフィルタ |
| period_months | integer | 任意 | 過去N ヶ月のデータ（省略時は全期間） |

### レスポンス 200 OK

```json
{
  "data": {
    "summary": [
      {
        "city_code": "13101",
        "city_name": "千代田区",
        "total_count": 12,
        "by_job_group": {
          "事務": 5,
          "技術": 3,
          "サービス": 2,
          "一般作業": 2
        }
      },
      {
        "city_code": "13102",
        "city_name": "中央区",
        "total_count": 7,
        "by_job_group": {
          "事務": 4,
          "技能": 3
        }
      }
    ],
    "total_unfilled": 19,
    "generated_at": "2026-08-22T14:30:00Z"
  },
  "error": null
}
```

| フィールド | 型 | 説明 |
|---|---|---|
| summary | array | 区市町村単位の集計データ |
| summary[].city_code | string | 市区町村コード（JIS X 0402） |
| summary[].total_count | integer | 未充足穴の総件数 |
| summary[].by_job_group | object | 職群別件数（存在する職群のみ） |
| total_unfilled | integer | 全エリアの未充足穴総件数 |

---

## 内部処理メモ（Workers実装ガイド）

### Anthropic API 呼び出し方針

- **tool use（function calling）** でスキーマを固定する
- `job_group_code`・`contract_fit`・`safety_risk` はenumで縛り、想定外値を排除する
- `contract_fit_reason`・`safety_risk_reason` を required にする（説明可能性要件）
- 職群定義文・請負適合判定基準・単価表は毎回同一 → **prompt caching** を適用する
- リトライ: 1回のみ。2回目失敗でLLM_ERRORを返す

### Supabase アクセス方針

- `supabase-js`（PostgREST）経由でアクセスする。直接pg接続は不可
- service roleキーはWorkers環境変数にのみ格納し、フロントに露出させない
- 充足余力スコアはSupabase内SQLで算出（`member_count / employed_count`）
- 未充足マップの集計はSQLの GROUP BY city_code で処理。PostGISは使用しない
