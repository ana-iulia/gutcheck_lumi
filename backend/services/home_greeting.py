import random
from datetime import datetime, timezone
from repository.symptom_repository import SymptomRepository
from domain.home_greeting import HomeGreeting


# ---------------------------------------------------------------------------
# Predefined message pool
# Grouped by tone. Chosen by rotation + random so repeats are rare.
# {streak} and {name} are optional placeholders filled at runtime.
# ---------------------------------------------------------------------------

PREDEFINED: dict[str, list[tuple[str, str]]] = {
    "encouraging": [
        ("You showed up. That matters. 🌙", "Tracking is an act of self-care."),
        ("Every entry you make is data someone like you has never had before.", "Keep going."),
        ("Small signals. Big picture. You're building both.", ""),
        ("You don't have to have answers. Lumi is here to help you find them.", ""),
        ("Your body is always sending signals. You're learning to listen. 🌙", ""),
        ("Awareness is the first step. You're already here.", ""),
        ("The fact that you're paying attention? That's already powerful.", ""),
        ("You're not alone in this. Thousands of women are logging alongside you.", ""),
    ],
    "reflective": [
        ("How are you feeling right now — not just today, but this week?", "Take a moment before you log."),
        ("Sometimes patterns only become visible when we look back.", "Lumi is looking with you. 🌙"),
        ("What does your body most need you to notice today?", ""),
        ("Rest is data too.", "Low-energy days are worth logging."),
        ("You've been doing this for a while now. That consistency is rare.", ""),
    ],
    "celebratory": [
        ("🌙 {streak} days in a row. That's real commitment.", "Your consistency is building a picture."),
        ("Look how far your data goes back. You've given Lumi a lot to work with. 🌙", ""),
        ("You've logged {streak} times. That's {streak} moments of self-awareness.", ""),
        ("Your streak is showing. Keep the momentum. 🌙", ""),
    ],
    "gentle": [
        ("No pressure to have logged yesterday. You're here now. 🌙", ""),
        ("Even a one-word log is enough. What's present for you today?", ""),
        ("Some days are harder than others. Lumi sees that too.", ""),
        ("There's no right way to track. Just your way.", ""),
        ("Missed a few days? That's okay. Pick up where you left off. 🌙", ""),
    ],
    "time_of_day": {  # type: ignore[assignment]  # special sub-dict, not a list
        "morning": [
            ("Good morning. 🌞 A new day to notice what your body is telling you.", ""),
            ("Morning. How did you sleep? It's worth noting before the day takes over.", ""),
            ("The morning is a good moment to check in. How are you feeling right now?", ""),
        ],
        "evening": [
            ("Good evening. 🌙 Before the day fades — how did your body feel today?", ""),
            ("Evening check-in. Lumi's here whenever you're ready.", ""),
            ("The day is nearly done. Take a moment for yourself. 🌙", ""),
        ],
        "night": [
            ("Still awake? 🌙 Even a quick log before sleep can reveal a lot over time.", ""),
            ("Night logging counts. Rest well after. 🌙", ""),
        ],
    },
}


def _current_time_of_day() -> str:
    hour = datetime.now(timezone.utc).hour
    if 5 <= hour < 12:
        return "morning"
    if 12 <= hour < 18:
        return "evening"  # "afternoon" mapped to evening pool
    if 18 <= hour < 22:
        return "evening"
    return "night"


def _get_streak(history: list) -> int:
    """Count consecutive days with at least one log, from today backwards."""
    if not history:
        return 0
    from datetime import date, timedelta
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


class HomeGreetingService:
    """
    Produces the top-of-home greeting card.

    Strategy (in priority order):
    1. Time-of-day message (always shown as part of the mix)
    2. Celebratory if streak >= 3
    3. Gentle if last log was > 3 days ago
    4. Random from encouraging / reflective pool (weighted 70/30)
    """

    def __init__(self, repo: SymptomRepository):
        self._repo = repo
        # Track last shown index per tone to avoid immediate repeats
        self._last_indices: dict[str, int] = {}

    def _pick(self, pool: list[tuple[str, str]], key: str) -> tuple[str, str]:
        """Pick from a pool, avoiding the last shown index."""
        last = self._last_indices.get(key, -1)
        candidates = [i for i in range(len(pool)) if i != last]
        idx = random.choice(candidates) if candidates else 0
        self._last_indices[key] = idx
        return pool[idx]

    def get_greeting(self, user_id: str) -> HomeGreeting:
        history = self._repo.get_history(user_id, limit=30)
        streak = _get_streak(history)
        time_of_day = _current_time_of_day()

        # Determine tone
        if streak >= 7:
            tone = "celebratory"
        elif history and streak == 0:
            # Has history but missed days — be gentle
            tone = "gentle"
        elif streak >= 3:
            tone = "celebratory"
        else:
            tone = random.choices(["encouraging", "reflective"], weights=[70, 30])[0]

        # Pick message
        if tone == "celebratory":
            headline, subtext = self._pick(PREDEFINED["celebratory"], "celebratory")
            headline = headline.replace("{streak}", str(streak))
            subtext = subtext.replace("{streak}", str(streak))
        else:
            headline, subtext = self._pick(PREDEFINED[tone], tone)

        # Blend in a time-of-day subtext override if subtext is empty
        if not subtext:
            tod_pool = PREDEFINED["time_of_day"][time_of_day]  # type: ignore[index]
            tod_headline, _ = self._pick(tod_pool, f"tod_{time_of_day}")
            # Use time-of-day as subtext only if the main headline doesn't already reference time
            if time_of_day not in headline.lower() and "morning" not in headline.lower() and "evening" not in headline.lower():
                subtext = tod_headline

        return HomeGreeting(headline=headline, subtext=subtext, tone=tone)
