from dataclasses import dataclass
from dataclasses import field


@dataclass
class UserProfile:
    """Demographic context used to enrich RAG queries and community comparisons."""
    user_id: str
    age: int
    ethnicity: str
    gender: str
    name: str = ""
    focus_areas: list[str] = field(default_factory=list)
    smoker: bool = False
    weight: float | None = None
    height_cm: float | None = None
    family_history: bool = False
    gp_name: str = ""
    gp_email: str = ""
    emergency_contact: str = ""
    red_flag_last_rule: str | None = None
    red_flag_last_shown_at: str | None = None

    @property
    def demographic_summary(self) -> str:
        return f"{self.gender}, {self.ethnicity}, age {self.age}"
