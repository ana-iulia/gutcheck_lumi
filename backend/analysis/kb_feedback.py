"""
analysis/kb_feedback.py

PURPOSE:
    The citizen science feedback loop — takes aggregated findings from the
    symptom log data and writes them back into the knowledge base as .md files,
    then re-runs ingest.py so Lumi can reference real community data in responses.

    This is the ZOE model: participant data improves the tool for everyone.

CURRENT STATE:
    Skeleton with one example finding generator. Needs real data to produce
    meaningful output — run once you have 50+ users.

FUTURE DEVELOPMENT:
    - Run automatically on a weekly schedule
    - Use an LLM to write the .md content in Lumi's tone (not clinical language)
    - Add a findings log so you don't duplicate entries
    - Show users in the app: "Because of data from 1,532 women, Lumi now knows..."
    - Submit anonymised findings to public health dashboards or research APIs

HOW IT CONNECTS:
    1. This script runs → writes knowledge-base/community_findings/finding_XXX.md
    2. ingest.py re-runs → new chunk embedded in ChromaDB
    3. RAG retrieves it → Lumi says "In our community data, we've seen..."
"""

import os
import subprocess
from pathlib import Path
from collections import Counter
from supabase import create_client
from dotenv import load_dotenv

load_dotenv(override=True)

# TODO: Replace with read-only service role key
supabase = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_ANON_KEY"])

FINDINGS_DIR = Path(__file__).parent.parent / "knowledge-base" / "community_findings"
FINDINGS_DIR.mkdir(exist_ok=True)


def fetch_logs() -> list[dict]:
    response = supabase.table("symptom_logs").select(
        "symptoms, severity, ethnicity, gender, age, created_at"
    ).execute()
    return response.data


def generate_top_symptom_finding(logs: list[dict]) -> str:
    """
    Example finding: most common symptom combination in South Asian women.
    TODO: make this dynamic — detect any statistically notable pattern,
    not just a hardcoded cohort.
    """
    cohort = [
        row for row in logs
        if row.get("ethnicity", "").lower() in ("south asian", "indian", "pakistani", "bangladeshi")
        and row.get("gender", "").lower() == "female"
    ]
    if len(cohort) < 10:
        return ""

    all_symptoms = [s for row in cohort for s in (row.get("symptoms") or [])]
    top5 = Counter(all_symptoms).most_common(5)
    top_list = "\n".join(f"- {s} (reported {c} times)" for s, c in top5)

    return f"""# Community Finding: Top Symptoms in South Asian Women

## What the data shows
Based on {len(cohort)} logs from South Asian women in the Lumi community,
the most frequently reported symptoms are:

{top_list}

## What this means
These patterns reflect lived experiences from real users, not clinical studies.
This data can help researchers, clinicians, and policymakers understand which
symptoms are most prevalent in this population.

## How Lumi uses this
When South Asian women ask about these symptoms, Lumi can reference this
community-level evidence alongside the medical knowledge base.

## When to Seek Help
If you recognise these symptoms in your own experience, it is worth
discussing them with your GP — especially if they are recurring or worsening.
"""


def run():
    logs = fetch_logs()
    if len(logs) < 50:
        print(f"Only {len(logs)} logs — need at least 50 for meaningful findings. Run again later.")
        return

    findings_generated = 0

    finding = generate_top_symptom_finding(logs)
    if finding:
        output_path = FINDINGS_DIR / "south_asian_women_top_symptoms.md"
        output_path.write_text(finding, encoding="utf-8")
        print(f"Written: {output_path}")
        findings_generated += 1

    # TODO: Add more finding generators:
    # - generate_day_of_week_finding(logs)
    # - generate_severity_by_age_finding(logs)
    # - generate_notes_theme_finding(logs)

    if findings_generated > 0:
        print(f"\n{findings_generated} finding(s) written.")
        print("Re-running ingest.py to embed new findings into ChromaDB...")
        subprocess.run(["python", str(Path(__file__).parent.parent / "ingest.py")], check=True)
        print("Done. Lumi can now reference community findings in responses.")
    else:
        print("No new findings generated.")


if __name__ == "__main__":
    run()
