"""
analysis/export.py

PURPOSE:
    Exports anonymised symptom data as CSV for sharing with researchers,
    funders, or public health bodies.

    This is the "citizen science feedback loop" — the data users contribute
    can be turned into evidence that influences research, funding, and policy.

CURRENT STATE:
    Exports a GDPR-safe CSV: no user_id, no notes (free text), no timestamps
    more precise than week. Only demographic + symptom + severity data.

FUTURE DEVELOPMENT:
    - Add a `consented_for_research` boolean to user_profiles table
      and filter to only export consented users' data
    - Generate a "findings summary" PDF alongside the CSV
    - POST to a research data repository API (e.g. UK Data Service, Zenodo)
    - Schedule quarterly exports automatically
    - Show users in the app what their data has contributed to:
      "Your data was included in a dataset shared with 3 research teams."

GDPR NOTES:
    - user_id is excluded — not linkable to individuals
    - notes are excluded — free text may contain identifiable information
    - timestamps are rounded to week — prevents re-identification by timing
    - age is included as a band, not exact age
    - This should still be reviewed by a data protection officer before sharing externally
"""

import os
import csv
from datetime import datetime
from io import StringIO
from supabase import create_client
from dotenv import load_dotenv

load_dotenv(override=True)

# TODO: Replace with read-only service role key
supabase = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_ANON_KEY"])


def age_band(age: int | None) -> str:
    if not age:
        return "unknown"
    if age < 30:
        return "under_30"
    if age < 40:
        return "30_39"
    if age < 50:
        return "40_49"
    if age < 60:
        return "50_59"
    return "60_plus"


def week_of(timestamp: str) -> str:
    """Round timestamp down to ISO week string e.g. 2026-W27"""
    try:
        dt = datetime.fromisoformat(timestamp[:19])
        return f"{dt.year}-W{dt.isocalendar()[1]:02d}"
    except ValueError:
        return "unknown"


def run_export(output_path: str = "lumi_anonymised_export.csv"):
    # TODO: Add .eq("consented_for_research", True) once that field exists
    response = supabase.table("symptom_logs").select(
        "symptoms, severity, ethnicity, gender, age, created_at"
    ).execute()

    rows = response.data
    if not rows:
        print("No data to export.")
        return

    with open(output_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=[
            "week", "age_band", "ethnicity", "gender", "symptoms", "severity"
        ])
        writer.writeheader()
        for row in rows:
            writer.writerow({
                "week": week_of(row.get("created_at", "")),
                "age_band": age_band(row.get("age")),
                "ethnicity": row.get("ethnicity", "unknown"),
                "gender": row.get("gender", "unknown"),
                "symptoms": "|".join(row.get("symptoms") or []),
                "severity": row.get("severity", ""),
            })

    print(f"Exported {len(rows)} rows to {output_path}")
    print("Fields: week, age_band, ethnicity, gender, symptoms (pipe-separated), severity")
    print("Excluded: user_id, notes, exact timestamps")

    # TODO: Print a short summary of what's in the export
    # e.g. "X unique demographic groups, Y unique symptom types, date range Z–Z"


if __name__ == "__main__":
    run_export()
