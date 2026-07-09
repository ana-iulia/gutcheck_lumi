import os
from collections import Counter, defaultdict

from langchain_openai import ChatOpenAI
from repository.symptom_repository import SymptomRepository
from domain.symptom_log import SymptomLog
from domain.trend_narration import TrendNarration
from dotenv import load_dotenv

load_dotenv(override=True)

MODEL = "gpt-4o-mini"

TREND_PROMPT = """
You are Lumi, a gentle health companion.
Below is a user's recent symptom history, from newest to oldest.
Each entry shows date, symptoms logged, and severity (1=mild, 5=severe).

History:
{history}

Your task: write a warm, personal 2-3 sentence narration that compares their more
recent logs to their earlier ones in this same list.
- Name what's new, what's changed, or what's shifted in severity between the
  earlier entries and the most recent ones, not just what's frequent overall.
- If something has eased up, say so warmly. If something new has appeared or
  gotten more frequent, name that gently.
- Never diagnose. Always invite, never conclude.
- End by asking whether anything was different recently, in a warm, open way,
  for example around food, sleep, stress, or routine, so the user has a
  concrete prompt to answer, not a vague "how are you feeling" question.

Also return a short highlights list (e.g. ["fatigue ↑", "sleep ↓", "headaches stable"]).

Respond in this exact JSON format:
{{
  "narration": "...",
  "highlights": ["...", "..."]
}}
"""

NIGHT_REFLECTION_PROMPT = """
You are Lumi, a gentle health companion writing a short evening journal entry for a user.
Here is today's symptom log:
{today}

And here is how today compares to their recent average:
{comparison}

Write 1-2 warm, personal sentences — like a diary entry from a caring friend who noticed.
Never diagnose. Keep it under 40 words.
"""


class PatternDetective:
    """
    Analyses a user's symptom history and produces plain-language narrations.
    Depends on: SymptomRepository (data), LLM (narration).
    """

    def __init__(self, repo: SymptomRepository):
        self._repo = repo
        self._llm = None
        if os.getenv("OPENAI_API_KEY") and os.getenv("OPENAI_API_KEY") != "your_key_here":
            self._llm = ChatOpenAI(temperature=0.4, model_name=MODEL)

    def _fallback_trend_narration(self, history: list) -> TrendNarration:
        symptom_counts = Counter(s for log in history for s in log.symptoms)
        if not symptom_counts:
            return TrendNarration(
                user_id="",
                narration="I can see your logs, but I need a little more history before I can spot a clear pattern. Keep logging and I’ll keep an eye out for changes.",
                highlights=[],
            )

        top_symptom, top_count = symptom_counts.most_common(1)[0]
        recent_symptoms = Counter(s for log in history[:14] for s in log.symptoms)
        older_symptoms = Counter(s for log in history[14:28] for s in log.symptoms)
        recent_severities = [log.severity for log in history[:14] if log.severity]
        older_severities = [log.severity for log in history[14:28] if log.severity]

        new_symptoms = [s for s in recent_symptoms if s not in older_symptoms]
        eased_symptoms = [s for s in older_symptoms if s not in recent_symptoms]

        highlights = [f"{top_symptom} in {top_count} logs"]
        narration = f"{top_symptom.title()} shows up most often in your recent logs."

        if new_symptoms:
            narration += f" {new_symptoms[0].title()} is new compared to your earlier logs."
            highlights.append(f"{new_symptoms[0]} new")
        elif eased_symptoms:
            narration += f" {eased_symptoms[0].title()} hasn't shown up recently, which is good to see."
            highlights.append(f"{eased_symptoms[0]} eased")

        if recent_severities and older_severities:
            avg_recent = sum(recent_severities) / len(recent_severities)
            avg_older = sum(older_severities) / len(older_severities)
            if avg_recent > avg_older + 0.5:
                narration += " Severity has also crept up compared to before."
                highlights.append("severity trending up")
            elif avg_recent < avg_older - 0.5:
                narration += " Severity looks lower than it was before, too."
                highlights.append("severity trending down")

        narration += " Was anything different recently, like food, sleep, stress or routine?"
        return TrendNarration(user_id="", narration=narration, highlights=highlights[:3])

    def narrate_trends(self, user_id: str) -> TrendNarration:
        """Lumi's pattern detective: notices trends across the last 30 logs."""
        import json
        history = self._repo.get_history(user_id, limit=30)
        if not history:
            return TrendNarration(
                user_id=user_id,
                narration="I haven't seen enough data yet to notice patterns. Keep logging and I'll start to see what's happening. Would you like to add today's entry?",
                highlights=[],
            )

        history_text = "\n".join(
            f"- {log.created_at[:10]}: {', '.join(log.symptoms)} (severity {log.severity})"
            for log in history
        )
        if self._llm is None:
            fallback = self._fallback_trend_narration(history)
            fallback.user_id = user_id
            return fallback

        prompt = TREND_PROMPT.format(history=history_text)
        try:
            response = self._llm.invoke(prompt)
        except Exception:
            fallback = self._fallback_trend_narration(history)
            fallback.user_id = user_id
            return fallback

        try:
            parsed = json.loads(response.content)
            narration = parsed.get("narration", response.content)
            highlights = parsed.get("highlights", [])
        except json.JSONDecodeError:
            narration = response.content
            highlights = []

        return TrendNarration(user_id=user_id, narration=narration, highlights=highlights)

    def night_reflection(self, user_id: str) -> str:
        """A short nightly journal entry based on today's logs vs recent average."""
        history = self._repo.get_history(user_id, limit=14)
        if not history:
            return "No logs found for today. Would you like to add an entry before you sleep?"

        today = history[0]
        today_text = f"{', '.join(today.symptoms)} — severity {today.severity}"

        recent_symptoms: dict[str, int] = {}
        for log in history[1:]:
            for s in log.symptoms:
                recent_symptoms[s] = recent_symptoms.get(s, 0) + 1
        common = [s for s, c in recent_symptoms.items() if c >= 3]
        comparison = (
            f"Recently common symptoms: {', '.join(common)}" if common
            else "No strong recent patterns yet."
        )

        prompt = NIGHT_REFLECTION_PROMPT.format(today=today_text, comparison=comparison)
        response = self._llm.invoke(prompt)
        return response.content

    def get_proactive_insights(self, user_id: str) -> list[dict]:
        """
        Surface proactive insight cards for the home dashboard.
        Each insight is a dict with:
          - message: the observation text (warm, personal)
          - cta: call-to-action label e.g. "Would you like to explore this pattern?"
          - type: "day_pattern" | "frequency" | "severity_trend"

        Uses pure data analysis (no LLM) for speed — these appear on dashboard load.
        Returns up to 3 insights. Returns [] if not enough data.
        """
        history = self._repo.get_history(user_id, limit=90)
        if len(history) < 7:
            return []

        insights = []

        # --- Pattern 1: symptom clusters on a specific weekday ---
        day_symptoms: dict[int, list[str]] = defaultdict(list)
        for log in history:
            if not log.created_at:
                continue
            try:
                from datetime import datetime
                weekday = datetime.fromisoformat(log.created_at[:19]).weekday()
                day_symptoms[weekday].extend(log.symptoms)
            except ValueError:
                continue

        day_names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
        for weekday, symptoms in day_symptoms.items():
            top = Counter(symptoms).most_common(1)
            total_logs_on_day = sum(1 for log in history if log.created_at and
                                    datetime.fromisoformat(log.created_at[:19]).weekday() == weekday)
            if top and total_logs_on_day >= 3 and top[0][1] >= total_logs_on_day * 0.6:
                symptom_name = top[0][0]
                insights.append({
                    "message": f"Looking back over the last few months... you reported {symptom_name} nearly every {day_names[weekday]}.",
                    "cta": "Would you like to see why?",
                    "type": "day_pattern",
                })
                break  # one day-pattern insight is enough

        # --- Pattern 2: most frequent symptom overall ---
        all_symptoms = [s for log in history for s in log.symptoms]
        if all_symptoms:
            most_common, count = Counter(all_symptoms).most_common(1)[0]
            if count >= 5:
                insights.append({
                    "message": f"I've noticed {most_common} has appeared in {count} of your recent logs.",
                    "cta": "Would you like to explore this pattern?",
                    "type": "frequency",
                })

        # --- Pattern 3: rising severity in the last 2 weeks vs prior 2 weeks ---
        recent = [log.severity for log in history[:14] if log.severity]
        older = [log.severity for log in history[14:28] if log.severity]
        if recent and older:
            avg_recent = sum(recent) / len(recent)
            avg_older = sum(older) / len(older)
            if avg_recent > avg_older + 0.5:
                insights.append({
                    "message": "Your symptom severity has been a little higher these past two weeks compared to before.",
                    "cta": "Want me to show you what's changed?",
                    "type": "severity_trend",
                })
            elif avg_recent < avg_older - 0.5:
                insights.append({
                    "message": "Something seems to be improving — your symptom severity has been lower these past two weeks. 🌙",
                    "cta": "Would you like to see what's been different?",
                    "type": "severity_trend",
                })

        return insights[:3]
