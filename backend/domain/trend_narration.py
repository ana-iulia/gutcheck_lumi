from dataclasses import dataclass, field


@dataclass
class TrendNarration:
    """Lumi's plain-language narration of the user's symptom trends."""
    user_id: str
    narration: str
    highlights: list[str] = field(default_factory=list)  # e.g. ["fatigue ↑", "sleep ↓"]
