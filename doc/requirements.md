# 要件定義書: ANA — シルバー人材センター向け「穴づくり」支援ツール

都知事杯オープンデータ・ハッカソン2026 提出用プロトタイプ

---

## 1. システム概要

シルバー人材センターの事務局職員が使う業務支援ツール。発注元からの自由文（メール・電話メモ等）をAIが外部委託可能な作業単位「穴」に分解し、職群・リスク・充足可能性を付与した「穴カード」として提示する。未充足の穴は地域データとして蓄積・可視化する。

### システムの目的

- 発注側の「頼めるかどうかわからない」不安を解消し、就業開拓工数を削減する
- ホワイトカラー会員向け事務系職種の開拓を支援する
- 未充足ニーズを都内マップとして可視化し、行政への政策根拠を提供する

---

## 2. 利用者・スコープ

### 利用者

| 利用者 | 説明 |
|---|---|
| センター事務局職員 | 主利用者。受注対応・マッチング・就業開拓を兼務 |
| 行政担当者（参照のみ） | 未充足マップの閲覧 |

### 第1版スコープ（対象外を含む）

**対象**
- 発注元の自由文入力 → 穴カード生成（機能A）
- 請負適合性・安全リスク自動判定（機能B）
- 職群別充足可能性推定（機能C）
- 発注元向け依頼書ドラフト生成（機能D）
- 未充足穴の地図可視化（機能E）

**対象外**
- 会員個人とのマッチング実行
- 賃金・配分金の計算
- 会員本人向けUI
- 発注元向けUI（事務局が代理入力）
- 認証・RLS（将来実装）

---

## 3. 機能要件

### 機能A: 穴の切り出し（コア）

| 項目 | 内容 |
|---|---|
| 入力 | 発注元の自由文（メール本文・電話メモ・業務説明）+ センターID |
| 処理 | Anthropic API（tool use）で作業単位に分解 |
| 出力 | 穴カード配列（最大10件） |
| エラー | 入力不足時はメッセージ返却。10件超は上位10件のみ提示し警告 |

穴カードに付与する属性:

| 属性 | 型 | 説明 |
|---|---|---|
| タイトル | string | 作業内容の短い見出し |
| 作業内容 | string | 詳細説明 |
| 職群コード | enum | 技術 / 技能 / 事務 / 管理 / 折衝外交 / 一般作業 / サービス |
| 必要スキルタグ | string[] | 資格・スキルのタグ列 |
| 時間帯 | string | 想定就業時間帯 |
| 頻度 | string | 週次・月次など |
| 所要時間 | number | 1回あたりの時間（分） |
| 単価下限・上限 | number | センター単価表を参照 |
| 請負適合 | enum | 適合 / 要検討 / 不適合 |
| 請負判定理由 | string | 必須（説明可能性） |
| 安全リスク | enum | 低 / 中 / 高 |
| リスク判定理由 | string | 必須（説明可能性） |
| 充足可能性 | enum | 高 / 中 / 低 / 判定不可 |
| 状態 | enum | 未充足 / 充足 / 取下げ |

### 機能B: 請負適合性・安全リスク判定

**請負不適合検出ルール（いずれかに該当で不適合）**
- 常時の指揮命令が必要
- 発注者の従業員と一体で作業する
- 発注者のシフトに組み込まれる

**安全リスク検出ルール**

| リスク区分 | 該当条件 |
|---|---|
| 高 | 高所作業・機械操作・重量物取扱い・対人介助・屋外長時間（熱中症） |
| 中 | 上記に準ずる軽度な条件 |
| 低 | 上記に非該当 |

- 不適合の穴カードは赤色表示し、依頼書生成をブロックする
- 高リスクの穴は受注前現場確認を必須フラグとする

### 機能C: 充足可能性の推定

- 充足余力スコア = 会員数 ÷ 就業実人員（暫定指標、UIに明示）
- 職群別・センター別に算出
- 対象センターのデータが存在しない場合は「判定不可」と表示（近隣センターで代替しない）

### 機能D: 発注元向け依頼書ドラフト生成

- 確定した穴カードから依頼内容書をMarkdown/テキストで出力
- 含む内容: 作業範囲・回数・見積レンジ・注意事項
- 不適合フラグのある穴を含む依頼ではブロック

### 機能E: 未充足の穴マップ

- 埋まらなかった穴・充足困難判定の穴を蓄積
- 都内区市町村単位でヒートマップ表示
- 職群フィルタで絞り込み可能
- 市区町村コードでJOIN（PostGIS不使用）

---

## 4. 非機能要件

| 項目 | 要件 |
|---|---|
| 説明可能性 | 全AI判定に理由文必須。事務局が判定を上書き可能、上書きログを保存 |
| 個人情報 | 会員個人データを一切扱わない。発注元連絡先も第1版では非保持 |
| 法的免責 | 請負適合判定はUIに「参考情報・法的助言ではない」旨を常時表示 |
| パフォーマンス | 1センター月数百件を想定。厳格なSLA設定なし |
| セキュリティ | AnthropicキーとSupabase service roleキーはWorkers側のみ保持 |
| 認証 | 第1版は未実装（将来対応） |
| LLMエラー | リトライ1回後、手入力フォームにフォールバックし業務を止めない |
| DB停止対策 | Supabase自動一時停止防止のため定期クエリcronを設定 |

---

## 5. API エンドポイント一覧

| メソッド | パス | 説明 |
|---|---|---|
| POST | `/api/holes/extract` | 自由文 + center_id → 穴カード配列（LLM呼び出し） |
| POST | `/api/holes` | 事務局が編集・確定した穴カードを保存 |
| GET | `/api/centers/:id/capacity` | 職群別充足余力スコアを返す |
| POST | `/api/requests/:id/document` | 確定穴 → 発注元向け依頼書テキスト生成 |
| GET | `/api/holes/unfilled` | 未充足の穴を地図表示用に返す（クエリ: job_group, area） |

---

## 6. ER図

```mermaid
erDiagram
    Center {
        uuid id PK
        string name "センター名称"
        string city_code "市区町村コード"
        float lat "緯度"
        float lng "経度"
    }

    JobGroup {
        string code PK "技術/技能/事務/管理/折衝外交/一般作業/サービス"
        string name "職群名称"
        string description "職群定義文"
    }

    CenterCapacity {
        uuid id PK
        uuid center_id FK
        string job_group_code FK
        int fiscal_year "年度"
        int member_count "会員数"
        int employed_count "就業実人員"
        decimal contract_amount "契約金額"
        float capacity_score "余力スコア(算出値)"
    }

    UnitPrice {
        uuid id PK
        uuid center_id FK
        string work_type "作業種別"
        decimal price_min "単価下限"
        decimal price_max "単価上限"
        string unit "時間/作業"
    }

    Request {
        uuid id PK
        uuid center_id FK
        text raw_text "発注元の自由文（原文）"
        string client_type "発注元種別(企業/施設/団体/自治体)"
        timestamp created_at "作成日時"
    }

    Hole {
        uuid id PK
        uuid request_id FK
        string job_group_code FK
        string title "タイトル"
        text description "作業内容"
        string time_slot "時間帯"
        string frequency "頻度"
        int duration_minutes "所要時間(分)"
        decimal price_min "単価下限"
        decimal price_max "単価上限"
        string contract_fit "適合/要検討/不適合"
        text contract_fit_reason "請負判定理由(必須)"
        string safety_risk "低/中/高"
        text safety_risk_reason "リスク判定理由(必須)"
        string fulfillment "高/中/低/判定不可"
        string status "未充足/充足/取下げ"
        boolean site_check_required "現場確認必須フラグ"
    }

    SkillTag {
        uuid id PK
        string name "スキル・資格名"
    }

    HoleSkillTag {
        uuid hole_id FK
        uuid skill_tag_id FK
    }

    OverrideLog {
        uuid id PK
        uuid hole_id FK
        string field_name "上書きされたフィールド名"
        string before_value "変更前の値"
        string after_value "変更後の値"
        string changed_by "変更者(事務局)"
        timestamp changed_at "変更日時"
    }

    Center ||--o{ CenterCapacity : "has"
    Center ||--o{ UnitPrice : "has"
    Center ||--o{ Request : "receives"
    JobGroup ||--o{ CenterCapacity : "categorizes"
    JobGroup ||--o{ Hole : "classifies"
    Request ||--o{ Hole : "generates"
    Hole ||--o{ HoleSkillTag : "has"
    SkillTag ||--o{ HoleSkillTag : "tagged_in"
    Hole ||--o{ OverrideLog : "audit_trail"
```

---

## 7. テーブル定義補足

### SkillTag（スキルタグマスタ）
穴カードに付与するスキル・資格タグを正規化管理する。LLM出力のタグは既存マスタと突き合わせ、なければ新規登録する。

### HoleSkillTag（穴×スキルタグ 中間テーブル）
穴カードと複数スキルタグの多対多関係を管理する。

### OverrideLog（上書きログ）
事務局がAI判定を手動上書きした際の変更履歴を保存する。説明可能性・監査対応のための必須テーブル。

---

## 8. 受け入れ条件（第1版）

| # | 条件 |
|---|---|
| 1 | 発注元メール文を貼り付けると3件以上の穴カードが職群付きで生成される |
| 2 | 「毎日9時から17時まで受付に座ってほしい」を請負不適合と判定し、理由を表示する |
| 3 | 「3メートル以上の高所での剪定」を高リスクと判定し、警告を出す |
| 4 | 少なくとも1センター分の職群別充足余力が実データから算出され穴カードに反映される |
| 5 | 確定した穴から発注元向け依頼書がワンクリックで生成される |
| 6 | 未充足の穴が地図上に表示される |
| 7 | デモ動画で入力から依頼書出力まで60秒以内に完了する |

---

## 9. 技術スタック

| 層 | 採用技術 |
|---|---|
| フロントエンド | React + Vite + Tailwind CSS |
| APIサーバー | Cloudflare Workers（Hono） |
| ホスティング | Cloudflare Pages |
| データベース | Supabase（PostgreSQL） |
| LLM | Anthropic API（tool use + prompt caching） |
| 地図 | MapLibre GL JS + 区市町村境界GeoJSON |
| 前処理 | Python（pandas）- 統計CSV整形・Supabase投入 |

### アーキテクチャ方針

```
ブラウザ (React/Vite, Cloudflare Pages)
    ↓ fetch（APIキーは一切持たせない）
Cloudflare Workers (Hono)  ← Anthropicキー / Supabase service roleキーはここに閉じる
    ├→ Anthropic API      （tool use で穴カード生成）
    └→ Supabase           （supabase-js = PostgREST 経由のHTTPアクセス）
```

---

## 10. 制約・前提事項

| 項目 | 内容 |
|---|---|
| 対象センター | 第1版は都内3センターに限定 |
| 職群分類 | 事業統計の実際の分類と一致するか着手前に要確認 |
| 単価登録 | 各センター公表の作業単価表から3〜5種類を手動登録 |
| 地図粒度 | 区市町村単位（町丁目は扱わない） |
| 認証 | 第1版は未実装。service roleキーをWorkers側のみに保持する構成で代替 |
| DB停止 | Supabase無料プランの自動一時停止に注意。提出前に対策を決定すること |
