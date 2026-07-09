from dataclasses import dataclass, field


@dataclass
class Report:
    """A generated GP appointment summary, persisted so the app can show
    'you already have a report' and the community stats can count real
    report generation rather than a static placeholder."""
    user_id: str
    period_start: str
    period_end: str
    narrative: str
    questions: list[str] = field(default_factory=list)
    language: str = "en"
    gp_shared: bool = False
    id: str | None = None
    created_at: str = ""
