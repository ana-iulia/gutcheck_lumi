from dataclasses import dataclass


@dataclass
class DoctorSummaryResult:
    """Prepared appointment summary generated for the user."""
    narrative: str
    questions: list[str]
    period_weeks: int
