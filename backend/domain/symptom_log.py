from dataclasses import dataclass


@dataclass
class SymptomLog:
    """A single symptom check-in submitted by a user."""
    user_id: str
    symptoms: list[str]
    severity: int          # 1–5
    notes: str
    age: int
    ethnicity: str
    gender: str
    created_at: str = ""
