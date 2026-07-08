from dataclasses import dataclass


@dataclass
class HomeGreeting:
    """A greeting message shown at the top of the home dashboard."""
    headline: str        # e.g. "Good evening, you showed up again. 🌙"
    subtext: str         # e.g. "That's 6 days in a row."
    tone: str            # "encouraging" | "reflective" | "celebratory" | "gentle"
