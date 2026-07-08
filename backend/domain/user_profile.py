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

    @property
    def demographic_summary(self) -> str:
        return f"{self.gender}, {self.ethnicity}, age {self.age}"
