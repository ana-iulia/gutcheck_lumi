from datetime import datetime, date, timedelta, timezone
from repository.symptom_repository import SymptomRepository
from domain.user_stats import UserStats, Badge


# ---------------------------------------------------------------------------
# Levels — based on total points
# ---------------------------------------------------------------------------
LEVELS = [
    (0,   1, "Seed",     "🌱"),
    (100, 2, "Sprout",   "🌿"),
    (300, 3, "Bloom",    "🌸"),
    (700, 4, "Luminary", "🌙"),
]

# ---------------------------------------------------------------------------
# Badge definitions
# Each badge: (id, label, description, icon, unlock_fn)
# unlock_fn receives (total_logs, streak, max_streak, notes_count, history)
# ---------------------------------------------------------------------------
BADGE_DEFINITIONS = [
    (
        "first_step",
        "First Step",
        "Logged for the first time",
        "👣",
        lambda total, streak, max_streak, notes, h: total >= 1,
    ),
    (
        "consistent",
        "Consistent",
        "Reached 10 total logs",
        "✅",
        lambda total, streak, max_streak, notes, h: total >= 10,
    ),
    (
        "dedicated",
        "Dedicated",
        "Reached 50 total logs",
        "🔥",
        lambda total, streak, max_streak, notes, h: total >= 50,
    ),
    (
        "pioneer",
        "Pioneer",
        "Reached 100 total logs",
        "🏆",
        lambda total, streak, max_streak, notes, h: total >= 100,
    ),
    (
        "week_warrior",
        "Week Warrior",
        "Logged 7 days in a row",
        "⚡",
        lambda total, streak, max_streak, notes, h: max_streak >= 7,
    ),
    (
        "fortnight",
        "Fortnight",
        "Logged 14 days in a row",
        "🌕",
        lambda total, streak, max_streak, notes, h: max_streak >= 14,
    ),
    (
        "monthly",
        "Monthly",
        "Logged 30 days in a row",
        "💫",
        lambda total, streak, max_streak, notes, h: max_streak >= 30,
    ),
    (
        "storyteller",
        "Storyteller",
        "Added notes to 5 or more logs",
        "📝",
        lambda total, streak, max_streak, notes, h: notes >= 5,
    ),
    (
        "detail_oriented",
        "Detail Oriented",
        "Added notes to 20 or more logs",
        "🔬",
        lambda total, streak, max_streak, notes, h: notes >= 20,
    ),
]


def _calculate_streak(history: list) -> int:
    """Current streak — consecutive days ending today."""
    if not history:
        return 0
    logged_dates = set()
    for log in history:
        if log.created_at:
            try:
                logged_dates.add(datetime.fromisoformat(log.created_at[:10]).date())
            except ValueError:
                pass
    streak = 0
    check = date.today()
    while check in logged_dates:
        streak += 1
        check -= timedelta(days=1)
    return streak


def _calculate_max_streak(history: list) -> int:
    """Longest streak ever recorded."""
    if not history:
        return 0
    logged_dates = sorted({
        datetime.fromisoformat(log.created_at[:10]).date()
        for log in history if log.created_at
    })
    if not logged_dates:
        return 0
    max_streak = current = 1
    for i in range(1, len(logged_dates)):
        if (logged_dates[i] - logged_dates[i - 1]).days == 1:
            current += 1
            max_streak = max(max_streak, current)
        else:
            current = 1
    return max_streak


def _calculate_points(history: list) -> int:
    """
    Points breakdown:
    +10  per log
    +5   if severity was provided
    +5   if notes were written
    +20  bonus when streak hits 7 (once per streak week)
    """
    points = 0
    streak_weeks_bonus = _calculate_max_streak(history) // 7
    for log in history:
        points += 10
        if log.severity and log.severity > 0:
            points += 5
        if log.notes and log.notes.strip():
            points += 5
    points += streak_weeks_bonus * 20
    return points


def _get_level(points: int) -> tuple[int, str, str, int]:
    """Returns (level_number, level_name, icon, points_to_next)."""
    current = LEVELS[0]
    for threshold, number, name, icon in LEVELS:
        if points >= threshold:
            current = (threshold, number, name, icon)
    threshold, number, name, icon = current
    # Find next level
    next_levels = [(t, n, nm, ic) for t, n, nm, ic in LEVELS if t > threshold]
    points_to_next = (next_levels[0][0] - points) if next_levels else 0
    return number, name, icon, points_to_next


class GamificationService:
    """
    Computes gamification state from existing symptom log history.
    Stateless — no extra DB table required.
    """

    def __init__(self, repo: SymptomRepository):
        self._repo = repo

    def get_stats(self, user_id: str) -> UserStats:
        history = self._repo.get_history(user_id, limit=200)

        total_logs = len(history)
        streak = _calculate_streak(history)
        max_streak = _calculate_max_streak(history)
        notes_count = sum(1 for log in history if log.notes and log.notes.strip())
        points = _calculate_points(history)
        level_number, level_name, level_icon, points_to_next = _get_level(points)

        badges = [
            Badge(
                id=bid,
                label=label,
                description=desc,
                icon=icon,
                unlocked=fn(total_logs, streak, max_streak, notes_count, history),
            )
            for bid, label, desc, icon, fn in BADGE_DEFINITIONS
        ]

        return UserStats(
            user_id=user_id,
            total_logs=total_logs,
            streak=streak,
            points=points,
            level_name=f"{level_icon} {level_name}",
            level_number=level_number,
            points_to_next=points_to_next,
            badges=badges,
        )
