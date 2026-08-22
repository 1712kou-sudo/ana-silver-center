-- ANA: シルバー人材センター向け「穴づくり」支援ツール
-- Initial Schema Migration

-- 1. Center（センターマスタ）
CREATE TABLE center (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  city_code TEXT NOT NULL,  -- JIS X 0402 市区町村コード
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION
);

-- 2. JobGroup（職群マスタ）
CREATE TABLE job_group (
  code TEXT PRIMARY KEY,  -- 技術/技能/事務/管理/折衝外交/一般作業/サービス
  name TEXT NOT NULL,
  description TEXT
);

-- 3. CenterCapacity（センター職群別統計）
CREATE TABLE center_capacity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  center_id UUID NOT NULL REFERENCES center(id),
  job_group_code TEXT NOT NULL REFERENCES job_group(code),
  fiscal_year INTEGER NOT NULL,
  member_count INTEGER NOT NULL,
  employed_count INTEGER NOT NULL,
  contract_amount NUMERIC,
  -- employed_count=0 の場合は NULL（ゼロ除算ハンドリング）
  capacity_score DOUBLE PRECISION GENERATED ALWAYS AS (
    CASE WHEN employed_count = 0 THEN NULL
         ELSE member_count::float / employed_count END
  ) STORED,
  UNIQUE(center_id, job_group_code, fiscal_year)
);

-- 4. UnitPrice（単価マスタ）
CREATE TABLE unit_price (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  center_id UUID NOT NULL REFERENCES center(id),
  work_type TEXT NOT NULL,
  price_min NUMERIC NOT NULL,
  price_max NUMERIC NOT NULL,
  unit TEXT NOT NULL CHECK (unit IN ('時間', '作業'))
);

-- 5. Request（発注依頼）
CREATE TABLE request (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  center_id UUID NOT NULL REFERENCES center(id),
  raw_text TEXT NOT NULL,
  client_type TEXT NOT NULL CHECK (client_type IN ('企業', '施設', '団体', '自治体')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Hole（穴カード）
CREATE TABLE hole (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES request(id),
  job_group_code TEXT NOT NULL REFERENCES job_group(code),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  time_slot TEXT,
  frequency TEXT,
  duration_minutes INTEGER,
  price_min NUMERIC,
  price_max NUMERIC,
  price_unit TEXT CHECK (price_unit IN ('時間', '作業')),
  contract_fit TEXT NOT NULL CHECK (contract_fit IN ('適合', '要検討', '不適合')),
  contract_fit_reason TEXT NOT NULL,
  safety_risk TEXT NOT NULL CHECK (safety_risk IN ('低', '中', '高')),
  safety_risk_reason TEXT NOT NULL,
  fulfillment TEXT CHECK (fulfillment IN ('高', '中', '低', '判定不可')),
  status TEXT NOT NULL DEFAULT '未充足' CHECK (status IN ('未充足', '充足', '取下げ')),
  site_check_required BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. SkillTag（スキルタグマスタ）
CREATE TABLE skill_tag (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE
);

-- HoleSkillTag（穴×スキルタグ 中間テーブル）
CREATE TABLE hole_skill_tag (
  hole_id UUID NOT NULL REFERENCES hole(id) ON DELETE CASCADE,
  skill_tag_id UUID NOT NULL REFERENCES skill_tag(id),
  PRIMARY KEY (hole_id, skill_tag_id)
);

-- 8. OverrideLog（AI判定上書きログ）
CREATE TABLE override_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hole_id UUID NOT NULL REFERENCES hole(id),
  field_name TEXT NOT NULL,
  before_value TEXT NOT NULL,
  after_value TEXT NOT NULL,
  override_reason TEXT NOT NULL,
  changed_by TEXT NOT NULL DEFAULT '事務局',
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- インデックス
CREATE INDEX idx_hole_request_id ON hole(request_id);
CREATE INDEX idx_hole_status ON hole(status);
CREATE INDEX idx_hole_job_group_code ON hole(job_group_code);
CREATE INDEX idx_center_capacity_center_fiscal ON center_capacity(center_id, fiscal_year);
CREATE INDEX idx_request_center_id ON request(center_id);
