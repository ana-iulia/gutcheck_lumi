import os
from collections import Counter

from langchain_openai import ChatOpenAI
from repository.symptom_repository import SymptomRepository
from core.rag import LumiRAG
from domain.doctor_summary_result import DoctorSummaryResult
from dotenv import load_dotenv

load_dotenv(override=True)

MODEL = "gpt-4o-mini"

SUMMARY_PROMPT = """
You are Lumi, writing the summary section of a symptom report. This report is
read BY THE GP, about their patient {patient_name} — it is not a message to
the patient themselves.

Below is {patient_ref} symptom history from the past {weeks} weeks.

Symptom History:
{history}

Knowledge base guidance on questions to ask:
{kb_context}

Your task: produce a clear, non-clinical appointment summary written FOR THE
CLINICIAN, describing the patient in the third person.

Return exactly this JSON format:
{{
  "narrative": "2-3 sentence plain-English summary of the symptom pattern, written about {patient_name} in the third person (no diagnosis)",
  "questions": [
    "Question 1 worth discussing at the appointment",
    "Question 2",
    "Question 3"
  ]
}}

Rules:
- Never diagnose or suggest a condition as certain
- ALWAYS write the narrative in the third person, describing {patient_name} (or "the patient" if no name is given) — NEVER address the reader as "you" and NEVER say "your GP" or "your doctor", since the GP is the one reading this
- Frame questions as things worth discussing at the appointment, not things the patient definitely has
- Keep language simple, warm, and dignified — this is about a person, not a case number
"""


class DoctorSummary:
    """
    Generates a GP appointment preparation summary.
    Combines the user's symptom history (repository) with
    relevant GP question guidance from the knowledge base (RAG).
    """

    def __init__(self, repo: SymptomRepository, rag: LumiRAG):
        self._repo = repo
        self._rag = rag
        self._llm = None
        if os.getenv("OPENAI_API_KEY") and os.getenv("OPENAI_API_KEY") != "your_key_here":
            self._llm = ChatOpenAI(temperature=0.2, model_name=MODEL)

    def _fallback_summary(self, history: list, weeks: int, patient_name: str = "") -> DoctorSummaryResult:
        who = patient_name or "The patient"
        symptom_counts = Counter(s for log in history for s in log.symptoms)
        top_symptoms = [symptom for symptom, _ in symptom_counts.most_common(3)]
        narrative = f"{who}'s recent logs show the main patterns being tracked."
        if top_symptoms:
            joined = ', '.join(top_symptoms[:-1]) + (' and ' if len(top_symptoms) > 1 else '') + top_symptoms[-1]
            narrative = f"{who} has most often logged {joined}."
        avg_severity = sum(log.severity for log in history if log.severity) / max(1, sum(1 for log in history if log.severity))
        if avg_severity >= 4:
            narrative += " The overall severity has looked fairly high lately."
        elif avg_severity <= 2:
            narrative += " The overall severity has looked a bit lighter lately."

        questions = [
            "Could these symptoms be related to an iron or thyroid issue?",
            "What pattern in the logs would be most useful to discuss?",
            "Is there anything worth tracking alongside these symptoms before the next appointment?",
        ]
        if top_symptoms:
            questions[1] = f"What might it mean that {top_symptoms[0]} keeps being logged?"

        return DoctorSummaryResult(
            narrative=narrative,
            questions=questions,
            period_weeks=weeks,
        )

    def generate(self, user_id: str, weeks: int = 8, patient_name: str = "") -> DoctorSummaryResult:
        """Generate a doctor appointment summary for the last N weeks of logs,
        written in the third person for the clinician reading it."""
        import json

        history = self._repo.get_history(user_id, limit=weeks * 7)
        if not history:
            return DoctorSummaryResult(
                narrative="No symptom logs found yet for this period.",
                questions=[],
                period_weeks=weeks,
            )

        # Build symptom frequency for KB query
        all_symptoms = [s for log in history for s in log.symptoms]
        top_symptoms = list(dict.fromkeys(all_symptoms))[:5]  # unique, order-preserved
        kb_context = ""
        if self._llm is not None:
            try:
                kb_query = f"GP appointment questions for {', '.join(top_symptoms)}"
                kb_context = self._rag.query_knowledge_base(kb_query)
            except Exception:
                kb_context = ""

        history_text = "\n".join(
            f"- {log.created_at[:10]}: {', '.join(log.symptoms)} (severity {log.severity})"
            for log in history
        )

        name_for_prompt = patient_name or "the patient"
        prompt = SUMMARY_PROMPT.format(
            weeks=weeks,
            history=history_text,
            kb_context=kb_context,
            patient_name=name_for_prompt,
            patient_ref="their" if not patient_name else f"{patient_name}'s",
        )
        if self._llm is None:
            return self._fallback_summary(history, weeks, patient_name)

        try:
            response = self._llm.invoke(prompt)
        except Exception:
            return self._fallback_summary(history, weeks, patient_name)

        try:
            parsed = json.loads(response.content)
            narrative = parsed.get("narrative", response.content)
            questions = parsed.get("questions", [])
        except json.JSONDecodeError:
            narrative = response.content
            questions = []

        return DoctorSummaryResult(
            narrative=narrative,
            questions=questions,
            period_weeks=weeks,
        )
