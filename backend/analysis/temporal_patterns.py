"""
analysis/temporal_patterns.py

PURPOSE:
    Detects time-based patterns in symptom data:
    - Day-of-week clustering (e.g. fatigue peaks on Mondays)
    - Monthly cycles (useful for menstrual-cycle correlation)
    - Seasonal trends (e.g. mood/energy changes in winter months)

CURRENT STATE:
    Prints a day-of-week breakdown for the most common symptoms.
    Useful for validating the Pattern Detective service and seeding demo data.

FUTURE DEVELOPMENT:
    - Correlate with menstrual cycle phase (if user opts in to cycle tracking)
    - Detect seasonal patterns using month-over-month comparison
    - Export time-series data for ML forecasting models
    - Feed "Monday fatigue" type findings back into proactive_insights
      so Lumi can reference real population data, not just individual data
"""

import os
from collections import defaultdict, Counter
from datetime import datetime
from supabase import create_client
from dotenv import load_dotenv

load_dotenv(override=True)

# TODO: Replace with read-only service role key
supabase = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_ANON_KEY"])

DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def fetch_logs_with_dates() -> list[dict]:
    response = supabase.table("symptom_logs").select(
        "symptoms, severity, created_at, ethnicity, gender"
    ).execute()
    return response.data


def run_day_of_week_analysis():
    logs = fetch_logs_with_dates()
    if not logs:
        print("No data yet.")
        return

    # Bucket symptoms by weekday
    day_buckets: dict[int, list[str]] = defaultdict(list)
    for row in logs:
        if not row.get("created_at"):
            continue
        try:
            weekday = datetime.fromisoformat(row["created_at"][:19]).weekday()
            day_buckets[weekday].extend(row.get("symptoms") or [])
        except ValueError:
            continue

    print(f"\n{'='*60}")
    print("  SYMPTOM FREQUENCY BY DAY OF WEEK")
    print(f"{'='*60}\n")

    for day_idx in range(7):
        symptoms = day_buckets.get(day_idx, [])
        if not symptoms:
            print(f"  {DAY_NAMES[day_idx]:<12}  no data")
            continue
        top3 = Counter(symptoms).most_common(3)
        top_str = ",  ".join(f"{s} ({c})" for s, c in top3)
        print(f"  {DAY_NAMES[day_idx]:<12}  {top_str}")

    print()

    # TODO: Monthly cycle analysis
    # Group by (user_id, month) and look for recurring symptom clusters
    # Requires user consent for cycle-phase tracking

    # TODO: Seasonal analysis
    # Compare avg severity in Dec/Jan vs Jun/Jul across all users


def run_severity_trend():
    """Week-over-week average severity — useful for detecting population-level deterioration."""
    logs = fetch_logs_with_dates()
    if not logs:
        return

    week_severity: dict[str, list[int]] = defaultdict(list)
    for row in logs:
        if not row.get("created_at") or not row.get("severity"):
            continue
        try:
            dt = datetime.fromisoformat(row["created_at"][:19])
            week_key = f"{dt.year}-W{dt.isocalendar()[1]:02d}"
            week_severity[week_key].append(row["severity"])
        except ValueError:
            continue

    print(f"\n{'='*60}")
    print("  AVERAGE SEVERITY BY WEEK")
    print(f"{'='*60}\n")

    for week in sorted(week_severity.keys()):
        values = week_severity[week]
        avg = round(sum(values) / len(values), 2)
        bar = "█" * int(avg * 4)
        print(f"  {week}  avg={avg}  {bar}")

    # TODO: Alert if avg severity rises significantly week-over-week
    # Could trigger a new community-level insight card for all users


if __name__ == "__main__":
    run_day_of_week_analysis()
    run_severity_trend()
