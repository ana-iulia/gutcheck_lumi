"""
analysis/cohort_report.py

PURPOSE:
    Generates symptom frequency reports broken down by demographic cohort
    (ethnicity, gender, age band). This is the core citizen-science output —
    turning individual logs into community-level evidence.

CURRENT STATE:
    Produces a printed summary table. Ready to run today once data is collected.

FUTURE DEVELOPMENT:
    - Export to PDF for sharing with researchers or funders
    - Schedule weekly via cron job and email to a research mailing list
    - Add statistical significance testing (chi-squared) between cohorts
    - Visualise with matplotlib/seaborn charts
    - Feed findings back into knowledge-base/ as .md files for RAG
"""

import os
from collections import Counter
from supabase import create_client
from dotenv import load_dotenv

load_dotenv(override=True)

# TODO: Use a read-only Supabase service role key here, not the anon key
# This limits risk if the script is ever run in an untrusted environment
supabase = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_ANON_KEY"])


def fetch_all_logs() -> list[dict]:
    """Fetch all logs. For large datasets, paginate with .range()."""
    response = supabase.table("symptom_logs").select(
        "symptoms, severity, ethnicity, gender, age, created_at"
    ).execute()
    return response.data


def age_band(age: int) -> str:
    if age < 30:
        return "under 30"
    if age < 40:
        return "30–39"
    if age < 50:
        return "40–49"
    if age < 60:
        return "50–59"
    return "60+"


def cohort_key(row: dict) -> str:
    band = age_band(row.get("age") or 0)
    return f"{row.get('ethnicity', 'Unknown')} | {row.get('gender', 'Unknown')} | {band}"


def run_report():
    logs = fetch_all_logs()
    if not logs:
        print("No data yet.")
        return

    # Group symptoms by cohort
    cohorts: dict[str, list[str]] = {}
    for row in logs:
        key = cohort_key(row)
        cohorts.setdefault(key, []).extend(row.get("symptoms") or [])

    print(f"\n{'='*60}")
    print(f"  LUMI COHORT SYMPTOM REPORT — {len(logs)} total logs")
    print(f"{'='*60}\n")

    for cohort, symptoms in sorted(cohorts.items(), key=lambda x: -len(x[1])):
        top5 = Counter(symptoms).most_common(5)
        print(f"  {cohort}  ({len(symptoms)} symptom entries)")
        for symptom, count in top5:
            pct = round(count / len(symptoms) * 100)
            print(f"    • {symptom:<25} {count:>4} times  ({pct}%)")
        print()

    # TODO: Add comparison between cohorts — e.g. is fatigue disproportionately
    # reported by South Asian women vs White British women?
    # TODO: Add severity averages per cohort
    # TODO: Write findings to knowledge-base/community_findings/ and re-run ingest.py


if __name__ == "__main__":
    run_report()
