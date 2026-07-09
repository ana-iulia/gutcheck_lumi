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
    bristol_type: int | None = None
    stool_colour: str | None = None
    input_mode: str = "tap"
    created_at: str = ""
