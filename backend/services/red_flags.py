from datetime import datetime, timezone
from repository.symptom_repository import SymptomRepository

# Rule identifiers. Never shown to the user or named as a condition — only used
# internally to detect a "new episode" so the prompt doesn't repeat itself.
RULE_BLOOD = "blood_2_days_14"
RULE_HABIT_CHANGE = "habit_change_21_days"
RULE_WEIGHT_FATIGUE = "weight_and_fatigue"
RULE_DARK_STOOL = "dark_stool"

HABIT_CHANGE_SYMPTOM = "changed_bowel_habit"


def _parse(dt_str: str) -> datetime:
    dt = datetime.fromisoformat(dt_str.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


class RedFlagService:
    """
    Implements the four server-side red-flag rules from CLAUDE.md. Runs on every
    symptom save. Never diagnoses or names a condition — callers only learn
    whether *a* rule matched, never which one.
    """

    def __init__(self, repo: SymptomRepository):
        self._repo = repo

    def check(self, user_id: str) -> str | None:
        history = self._repo.get_history(user_id, limit=90)
        if not history:
            return None

        now = datetime.now(timezone.utc)

        # Rule: blood logged on 2+ distinct days within the last 14 days.
        blood_days = {
            _parse(log.created_at).date()
            for log in history
            if "blood" in log.symptoms and (now - _parse(log.created_at)).days <= 14
        }
        if len(blood_days) >= 2:
            return RULE_BLOOD

        # Rule: dark or black stool logged once.
        for log in history:
            colour = (log.stool_colour or "").lower()
            notes = (log.notes or "").lower()
            if "black" in colour or "dark" in colour or "black" in notes:
                return RULE_DARK_STOOL

        # Rule: a changed bowel habit persisting 21+ days (first-to-last logged
        # occurrence spans 21+ days, so it isn't just two unrelated blips).
        habit_dates = sorted(
            _parse(log.created_at) for log in history if HABIT_CHANGE_SYMPTOM in log.symptoms
        )
        if len(habit_dates) >= 2 and (habit_dates[-1] - habit_dates[0]).days >= 21:
            return RULE_HABIT_CHANGE

        # Rule: unexplained weight change and fatigue together, within the same
        # week of each other.
        weight_dates = [_parse(log.created_at) for log in history if "weight" in log.symptoms]
        fatigue_dates = [_parse(log.created_at) for log in history if "fatigue" in log.symptoms]
        for wd in weight_dates:
            for fd in fatigue_dates:
                if abs((wd - fd).days) <= 7:
                    return RULE_WEIGHT_FATIGUE

        return None
