from dataclasses import dataclass, field


@dataclass
class Badge:
    id: str            # machine key e.g. "week_warrior"
    label: str         # display name e.g. "Week Warrior"
    description: str   # e.g. "Logged 7 days in a row"
    icon: str          # emoji
    unlocked: bool = False


@dataclass
class UserStats:
    """Full gamification state for a user — all computed, nothing stored."""
    user_id: str
    total_logs: int
    streak: int
    points: int
    level_name: str      # "Seed" | "Sprout" | "Bloom" | "Luminary"
    level_number: int    # 1–4
    points_to_next: int  # points needed to reach next level (0 if max)
    badges: list[Badge] = field(default_factory=list)
