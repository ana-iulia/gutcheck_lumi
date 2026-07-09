import json
import os
from langchain_openai import ChatOpenAI
from dotenv import load_dotenv

load_dotenv(override=True)

MODEL = "gpt-4o-mini"

# The one canonical, English vocabulary every symptom is stored under, no matter
# what language or input mode (tap, snap, say) it was logged in. This keeps
# trends, patterns and the GP report identical regardless of source.
SYMPTOM_VOCAB = [
    "stool", "blood", "pain", "bloating", "nausea",
    "fatigue", "weight", "stress", "mood", "medication", "other",
]

EXTRACT_PROMPT = """
A user is describing how their gut is feeling today, in a message that may be
written in any language. Classify what they describe into this fixed set of
English symptom ids, and only these:
{vocab}

Rules:
- "stool" means they described their stool / bowel movement itself (type, colour, look).
- "blood" means blood in stool or from the bowel.
- "weight" means a change in body weight (gain or loss), not stool weight.
- "medication" means they mention taking or wanting to log a medication.
- "mood" means they describe an emotional state (separate from "stress").
- Use "other" only if something is clearly a symptom worth logging but doesn't fit
  any of the above.
- If the message contains no loggable symptom at all (e.g. it's a greeting, a
  question, or off-topic), return an empty list.
- Never invent a symptom the user did not describe.

User's message (any language):
{message}

Respond with exactly this JSON and nothing else:
{{"symptoms": ["id1", "id2"]}}
"""


class SymptomExtractor:
    """
    Turns a user's free-text chat message, in any language, into the same
    canonical English symptom ids used by the tap grid — so a symptom logged
    by voice/chat in Tagalog behaves identically downstream (trends, patterns,
    GP report) to one logged by tapping a cell in English.
    """

    def __init__(self):
        self._llm = None
        if os.getenv("OPENAI_API_KEY") and os.getenv("OPENAI_API_KEY") != "your_key_here":
            self._llm = ChatOpenAI(temperature=0, model_name=MODEL)

    def extract(self, message: str) -> list[str]:
        if not message or not message.strip():
            return []
        if self._llm is None:
            return self._fallback(message)

        prompt = EXTRACT_PROMPT.format(vocab=", ".join(SYMPTOM_VOCAB), message=message)
        try:
            response = self._llm.invoke(prompt)
            parsed = json.loads(response.content)
            symptoms = parsed.get("symptoms", [])
            return [s for s in symptoms if s in SYMPTOM_VOCAB]
        except Exception:
            return self._fallback(message)

    @staticmethod
    def _fallback(message: str) -> list[str]:
        """English-only keyword fallback, used only if no LLM is configured."""
        t = message.lower()
        out = []
        if "blood" in t:
            out.append("blood")
        if "pain" in t or "cramp" in t:
            out.append("pain")
        if "bloat" in t:
            out.append("bloating")
        if "fatigue" in t or "tired" in t:
            out.append("fatigue")
        if "nausea" in t or "sick" in t:
            out.append("nausea")
        if "stress" in t:
            out.append("stress")
        if "stool" in t or "poo" in t:
            out.append("stool")
        if "weight" in t:
            out.append("weight")
        return out
