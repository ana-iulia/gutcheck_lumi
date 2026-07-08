"""
analysis/notes_nlp.py

PURPOSE:
    Analyses the free-text `notes` field that users write alongside their logs.
    This is unstructured qualitative data — potentially the richest signal in the app
    because users describe things in their own words that symptom checkboxes miss.

CURRENT STATE:
    Basic keyword frequency extraction using simple tokenisation.
    No external dependencies beyond what's already in requirements.txt.

FUTURE DEVELOPMENT:
    - Use an LLM to extract themes, emotions, and contextual triggers from notes
      e.g. "stress at work", "after eating", "before period"
    - Cluster notes by topic to surface patterns like:
        "38% of notes mention sleep in the same log as fatigue"
    - Feed extracted themes into the RAG knowledge base as new community findings
    - Sentiment analysis to detect distress signals early
    - Named entity extraction (food mentions, life events, medications users name themselves)

PRIVACY NOTE:
    Notes are the most sensitive field. Any NLP analysis must:
    - Only run on aggregated/anonymised data
    - Never store individual notes in any external system
    - Require explicit research consent from users (TODO: add consented_for_research field)
"""

import os
import re
from collections import Counter
from supabase import create_client
from dotenv import load_dotenv

load_dotenv(override=True)

# TODO: Replace with read-only service role key
supabase = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_ANON_KEY"])

STOPWORDS = {
    "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for",
    "of", "with", "is", "was", "i", "my", "me", "had", "have", "it", "this",
    "that", "not", "been", "so", "very", "just", "really", "bit", "lot",
}


def fetch_notes() -> list[str]:
    """Fetch all non-empty notes. TODO: filter by consented_for_research = true."""
    response = supabase.table("symptom_logs").select("notes").execute()
    return [row["notes"] for row in response.data if row.get("notes") and row["notes"].strip()]


def tokenise(text: str) -> list[str]:
    words = re.findall(r"\b[a-z]+\b", text.lower())
    return [w for w in words if w not in STOPWORDS and len(w) > 2]


def run_keyword_report():
    notes = fetch_notes()
    if not notes:
        print("No notes data yet.")
        return

    all_tokens = []
    for note in notes:
        all_tokens.extend(tokenise(note))

    top30 = Counter(all_tokens).most_common(30)

    print(f"\n{'='*60}")
    print(f"  NOTES KEYWORD ANALYSIS — {len(notes)} notes analysed")
    print(f"{'='*60}\n")

    for word, count in top30:
        bar = "▪" * min(count, 40)
        print(f"  {word:<20} {count:>4}  {bar}")

    print()

    # TODO: LLM-based theme extraction
    # Sample 50 notes → ask GPT to identify recurring themes
    # e.g. "stress", "dietary triggers", "sleep related", "hormonal"
    #
    # from openai import OpenAI
    # client = OpenAI()
    # sample = "\n---\n".join(notes[:50])
    # response = client.chat.completions.create(
    #     model="gpt-4o-mini",
    #     messages=[{"role": "user", "content": f"Extract the 10 most common themes from these health notes:\n{sample}"}]
    # )
    # print(response.choices[0].message.content)

    # TODO: Correlate keywords with symptom severity
    # Do notes mentioning "stress" or "work" correlate with higher severity?


if __name__ == "__main__":
    run_keyword_report()
