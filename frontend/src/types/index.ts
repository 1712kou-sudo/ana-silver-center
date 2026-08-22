export type JobGroupCode = '技術' | '技能' | '事務' | '管理' | '折衝外交' | '一般作業' | 'サービス' | '未分類';
export type ContractFit = '適合' | '要検討' | '不適合';
export type SafetyRisk = '低' | '中' | '高';
export type Fulfillment = '高' | '中' | '低' | '判定不可';
export type HoleStatus = '未充足' | '充足' | '取下げ';
export type ClientType = '企業' | '施設' | '団体' | '自治体';

export interface HoleCard {
  id?: string;
  title: string;
  description: string;
  job_group_code: JobGroupCode;
  skill_tags: string[];
  time_slot?: string;
  frequency?: string;
  duration_minutes?: number;
  price_min?: number;
  price_max?: number;
  price_unit?: '時間' | '作業';
  contract_fit: ContractFit;
  contract_fit_reason: string;
  safety_risk: SafetyRisk;
  safety_risk_reason: string;
  fulfillment?: Fulfillment;
  status?: HoleStatus;
  site_check_required?: boolean;
}

export interface ApiResponse<T> {
  data: T | null;
  error: {
    code: string;
    message: string;
  } | null;
}

export interface Center {
  id: string;
  name: string;
  city_code: string;
}
