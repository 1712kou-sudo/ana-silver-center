"""
scripts/import_capacity.py

東京都シルバー人材センター事業統計 CSV を読み込み、
Supabase の center_capacity テーブルに投入するスクリプト。

使い方:
    pip install pandas supabase python-dotenv
    python scripts/import_capacity.py --csv path/to/statistics.csv --center-id <UUID> --year 2024

CSV フォーマット (東京都オープンデータ想定):
    センター名,会員数_技術,就業実人員_技術,会員数_技能,就業実人員_技能,...

環境変数 (.env または環境):
    SUPABASE_URL=https://<project>.supabase.co
    SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

import pandas as pd
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv()

# ================================================================
# 職群コードマッピング
# 統計CSV の列名 → job_group.code (7職群 enum)
# 実際の統計分類名に合わせて調整すること
# ================================================================
JOB_GROUP_MAP: dict[str, str] = {
    "技術":     "技術",
    "技能":     "技能",
    "事務":     "事務",
    "管理":     "管理",
    "折衝外交": "折衝外交",
    "一般作業": "一般作業",
    "サービス": "サービス",
    # 統計CSV で別名が使われている場合のエイリアス
    "事務・管理": "管理",
    "販売":      "折衝外交",
    "軽作業":    "一般作業",
    "介護・福祉": "サービス",
}

ALL_JOB_GROUP_CODES = list(JOB_GROUP_MAP.values())


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="CSV → Supabase center_capacity 投入")
    parser.add_argument("--csv", required=True, help="統計CSVファイルのパス")
    parser.add_argument("--center-id", required=True, help="対象センターのUUID")
    parser.add_argument("--year", type=int, required=True, help="年度 (例: 2024)")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="DBへの書き込みを行わず、変換結果のみ表示する",
    )
    return parser.parse_args()


def load_supabase() -> Client:
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        print(
            "ERROR: SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY を環境変数に設定してください",
            file=sys.stderr,
        )
        sys.exit(1)
    return create_client(url, key)


def read_csv(csv_path: str) -> pd.DataFrame:
    """
    統計CSVを読み込む。
    先頭行がヘッダーであることを想定。文字コードは UTF-8 または Shift-JIS を自動検出。
    """
    path = Path(csv_path)
    if not path.exists():
        print(f"ERROR: ファイルが見つかりません: {csv_path}", file=sys.stderr)
        sys.exit(1)

    for encoding in ("utf-8", "utf-8-sig", "shift-jis", "cp932"):
        try:
            df = pd.read_csv(path, encoding=encoding)
            print(f"CSV読み込み成功 (encoding={encoding}), {len(df)} 行")
            return df
        except UnicodeDecodeError:
            continue

    print("ERROR: CSVのエンコーディングを特定できませんでした", file=sys.stderr)
    sys.exit(1)


def extract_capacity_rows(
    df: pd.DataFrame,
    center_id: str,
    fiscal_year: int,
) -> list[dict]:
    """
    DataFrameから center_capacity 投入用レコードを生成する。

    想定CSVフォーマット（縦持ち or 横持ち）:
      パターンA (縦持ち):
        columns: センター名, 職群, 会員数, 就業実人員, 契約金額
      パターンB (横持ち):
        columns: センター名, 会員数_技術, 就業実人員_技術, 会員数_技能, ...
    """
    rows: list[dict] = []

    # --- パターンA: 縦持ち ---
    if {"職群", "会員数", "就業実人員"}.issubset(df.columns):
        for _, row in df.iterrows():
            raw_code = str(row["職群"]).strip()
            code = JOB_GROUP_MAP.get(raw_code)
            if code is None:
                print(f"  WARN: 未知の職群コード '{raw_code}' をスキップします")
                continue
            rows.append(
                _build_row(
                    center_id=center_id,
                    fiscal_year=fiscal_year,
                    job_group_code=code,
                    member_count=int(row["会員数"]),
                    employed_count=int(row["就業実人員"]),
                    contract_amount=row.get("契約金額"),
                )
            )
        return rows

    # --- パターンB: 横持ち ---
    # 列名: 会員数_技術, 就業実人員_技術 ...
    for raw_code, code in JOB_GROUP_MAP.items():
        col_member = f"会員数_{raw_code}"
        col_employed = f"就業実人員_{raw_code}"
        col_contract = f"契約金額_{raw_code}"

        if col_member not in df.columns or col_employed not in df.columns:
            continue

        # 先頭行のみ使用（センター1件分を想定）
        row = df.iloc[0]
        rows.append(
            _build_row(
                center_id=center_id,
                fiscal_year=fiscal_year,
                job_group_code=code,
                member_count=int(row[col_member]),
                employed_count=int(row[col_employed]),
                contract_amount=row.get(col_contract),
            )
        )

    if not rows:
        print(
            "ERROR: CSVから職群データを抽出できませんでした。"
            "列名を確認し JOB_GROUP_MAP を調整してください。",
            file=sys.stderr,
        )
        print(f"  検出された列: {list(df.columns)}", file=sys.stderr)
        sys.exit(1)

    return rows


def _build_row(
    *,
    center_id: str,
    fiscal_year: int,
    job_group_code: str,
    member_count: int,
    employed_count: int,
    contract_amount,
) -> dict:
    row: dict = {
        "center_id": center_id,
        "job_group_code": job_group_code,
        "fiscal_year": fiscal_year,
        "member_count": member_count,
        "employed_count": employed_count,
    }
    if contract_amount is not None and not pd.isna(contract_amount):
        row["contract_amount"] = float(contract_amount)
    # capacity_score は GENERATED カラムのため送信しない
    return row


def upsert_rows(client: Client, rows: list[dict]) -> None:
    """
    center_capacity に UPSERT する。
    UNIQUE(center_id, job_group_code, fiscal_year) の制約により重複は上書き。
    """
    result = (
        client.table("center_capacity")
        .upsert(rows, on_conflict="center_id,job_group_code,fiscal_year")
        .execute()
    )
    print(f"UPSERT 完了: {len(result.data)} 件")


def verify(client: Client, center_id: str, fiscal_year: int) -> None:
    """投入結果を SELECT して capacity_score を確認する。"""
    result = (
        client.table("center_capacity")
        .select("job_group_code, member_count, employed_count, capacity_score")
        .eq("center_id", center_id)
        .eq("fiscal_year", fiscal_year)
        .execute()
    )
    print("\n--- 投入結果の確認 ---")
    print(f"{'職群':<12} {'会員数':>6} {'就業人員':>8} {'余力スコア':>10}")
    print("-" * 42)
    for r in result.data:
        score = r["capacity_score"]
        score_str = f"{score:.2f}" if score is not None else "NULL (employed=0)"
        print(
            f"{r['job_group_code']:<12} "
            f"{r['member_count']:>6} "
            f"{r['employed_count']:>8} "
            f"{score_str:>10}"
        )


def main() -> None:
    args = parse_args()

    df = read_csv(args.csv)
    rows = extract_capacity_rows(df, args.center_id, args.year)

    print(f"\n変換結果: {len(rows)} 件")
    for r in rows:
        print(
            f"  {r['job_group_code']:<12} "
            f"会員={r['member_count']:>4} "
            f"就業={r['employed_count']:>4}"
        )

    if args.dry_run:
        print("\n[dry-run] DBへの書き込みをスキップしました。")
        return

    client = load_supabase()
    upsert_rows(client, rows)
    verify(client, args.center_id, args.year)


if __name__ == "__main__":
    main()
