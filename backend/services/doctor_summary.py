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
You are Lumi, preparing a user for a GP appointment.
Below is their symptom history from the past {weeks} weeks.

Symptom History:
{history}

Knowledge base guidance on questions to ask:
{kb_context}

Your task: produce a clear, non-clinical appointment summary.

Return exactly this JSON format:
{{
  "narrative": "2-3 sentence plain-English summary of the symptom pattern (no diagnosis)",
  "questions": [
    "Question 1 the user could ask their doctor",
    "Question 2",
    "Question 3"
  ]
}}

Rules:
- Never diagnose or suggest a condition as certain
- Frame questions as things worth asking, not things the user has
- Keep language simple and empowering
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

    def _fallback_summary(self, history: list, weeks: int) -> DoctorSummaryResult:
        symptom_counts = Counter(s for log in history for s in log.symptoms)
        top_symptoms = [symptom for symptom, _ in symptom_counts.most_common(3)]
        narrative = "Your recent logs show the main patterns you’ve been tracking."
        if top_symptoms:
            narrative = f"Your recent logs most often mention {', '.join(top_symptoms[:-1]) + (' and ' if len(top_symptoms) > 1 else '') + top_symptoms[-1] if top_symptoms else ''}."
        avg_severity = sum(log.severity for log in history if log.severity) / max(1, sum(1 for log in history if log.severity))
        if avg_severity >= 4:
            narrative += " The overall severity looks fairly high lately."
        elif avg_severity <= 2:
            narrative += " The overall severity looks a bit lighter lately."

        questions = [
            "Could these symptoms be related to an iron or thyroid issue?",
            "What pattern in my logs would be most useful to show my GP?",
            "Should I track anything alongside these symptoms before my appointment?",
        ]
        if top_symptoms:
            questions[1] = f"What might it mean that I keep logging {top_symptoms[0]}?"

        return DoctorSummaryResult(
            narrative=narrative,
            questions=questions,
            period_weeks=weeks,
        )

    def generate(self, user_id: str, weeks: int = 8) -> DoctorSummaryResult:
        """Generate a doctor appointment summary for the last N weeks of logs."""
        import json

        history = self._repo.get_history(user_id, limit=weeks * 7)
        if not history:
            return DoctorSummaryResult(
                narrative="No symptom logs found. Start logging daily and Lumi will prepare your summary.",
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

        prompt = SUMMARY_PROMPT.format(
            weeks=weeks,
            history=history_text,
            kb_context=kb_context,
        )
        if self._llm is None:
            return self._fallback_summary(history, weeks)

        try:
            response = self._llm.invoke(prompt)
        except Exception:
            return self._fallback_summary(history, weeks)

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
