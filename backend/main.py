import logging
import os
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, field_validator, Field
from core.rag import LumiRAG
from repository.symptom_repository import SymptomRepository
from repository.user_repository import UserRepository
from services.pattern_detective import PatternDetective
from services.doctor_summary import DoctorSummary
from services.citizen_science import CitizenScience
from services.home_greeting import HomeGreetingService
from services.gamification import GamificationService
from domain.symptom_log import SymptomLog as SymptomLogDomain
from domain.user_profile import UserProfile as UserProfileDomain

logger = logging.getLogger(__name__)

BACKEND_DIR = Path(__file__).resolve().parent
UI_DIST_DIR = (BACKEND_DIR.parent / "ui" / "dist").resolve()

app = FastAPI(title="Lumi API")


def _cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "*").strip()
    if raw == "*":
        return ["*"]
    return [origin.strip() for origin in raw.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins(),
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Wire up layers (created once at startup) ---
rag = LumiRAG()
symptom_repo = SymptomRepository()
user_repo = UserRepository()
pattern_detective = PatternDetective(symptom_repo)
doctor_summary = DoctorSummary(symptom_repo, rag)
citizen_science = CitizenScience(symptom_repo)
home_greeting = HomeGreetingService(symptom_repo)
gamification = GamificationService(symptom_repo)


# --- Request / Response Models (API boundary only) ---

class SymptomLogRequest(BaseModel):
    user_id: str
    symptoms: list[str]
    severity: int
    notes: str = ""
    age: int
    ethnicity: str
    gender: str

    @field_validator("severity")
    @classmethod
    def severity_in_range(cls, v: int) -> int:
        if not 1 <= v <= 5:
            raise ValueError("severity must be between 1 and 5")
        return v

    @field_validator("symptoms")
    @classmethod
    def symptoms_not_empty(cls, v: list[str]) -> list[str]:
        if not v:
            raise ValueError("symptoms list cannot be empty")
        return v


class UserProfileRequest(BaseModel):
    user_id: str
    name: str = ""
    age: int
    ethnicity: str
    gender: str
    focus_areas: list[str] = Field(default_factory=list)


class ChatRequest(BaseModel):
    question: str
    history: list[dict] = []
    demographic: str = ""


class PatternRequest(BaseModel):
    symptoms: list[str]
    ethnicity: str
    gender: str


# --- Endpoints ---

@app.post("/api/symptoms")
def log_symptoms(entry: SymptomLogRequest):
    try:
        symptom_repo.log(SymptomLogDomain(
            user_id=entry.user_id,
            symptoms=entry.symptoms,
            severity=entry.severity,
            notes=entry.notes,
            age=entry.age,
            ethnicity=entry.ethnicity,
            gender=entry.gender,
        ))
        return {"status": "logged"}
    except Exception as e:
        logging.exception("Failed to log symptoms: %s", e)
        raise HTTPException(status_code=503, detail="Could not save symptom log. Please try again.")


@app.post("/api/profile")
def save_profile(req: UserProfileRequest):
    try:
        user_repo.save(UserProfileDomain(
            user_id=req.user_id,
            name=req.name,
            age=req.age,
            ethnicity=req.ethnicity,
            gender=req.gender,
            focus_areas=req.focus_areas,
        ))
        return {"status": "saved"}
    except Exception as e:
        logging.exception("Failed to save profile: %s", e)
        raise HTTPException(status_code=503, detail="Could not save profile. Please try again.")


@app.get("/api/profile/{user_id}")
def get_profile(user_id: str):
    try:
        profile = user_repo.get(user_id)
    except Exception as e:
        logging.exception("Failed to fetch profile: %s", e)
        raise HTTPException(status_code=503, detail="Could not retrieve profile.")
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found.")
    return {"user_id": profile.user_id, "age": profile.age, "ethnicity": profile.ethnicity, "gender": profile.gender}


@app.get("/api/history/{user_id}")
def get_history(user_id: str):
    try:
        logs = symptom_repo.get_history(user_id)
        return [{"created_at": l.created_at, "symptoms": l.symptoms, "severity": l.severity, "notes": l.notes} for l in logs]
    except Exception as e:
        logging.exception("Failed to fetch history: %s", e)
        raise HTTPException(status_code=503, detail="Could not retrieve history.")


@app.get("/api/trends/{user_id}")
def get_trends(user_id: str):
    try:
        trend = pattern_detective.narrate_trends(user_id)
        return {"narration": trend.narration, "highlights": trend.highlights}
    except Exception as e:
        logging.exception("Failed to generate trends: %s", e)
        raise HTTPException(status_code=503, detail="Could not generate trend analysis.")


@app.get("/api/reflection/{user_id}")
def get_reflection(user_id: str):
    try:
        return {"reflection": pattern_detective.night_reflection(user_id)}
    except Exception as e:
        logging.exception("Failed to generate reflection: %s", e)
        raise HTTPException(status_code=503, detail="Could not generate night reflection.")


@app.get("/api/stats/{user_id}")
def get_stats(user_id: str):
    """
    Gamification stats: streak, points, level, badges.
    All computed from existing logs — no extra DB table needed.
    """
    try:
        stats = gamification.get_stats(user_id)
        return {
            "user_id": stats.user_id,
            "total_logs": stats.total_logs,
            "streak": stats.streak,
            "points": stats.points,
            "level_name": stats.level_name,
            "level_number": stats.level_number,
            "points_to_next": stats.points_to_next,
            "badges": [
                {"id": b.id, "label": b.label, "description": b.description,
                 "icon": b.icon, "unlocked": b.unlocked}
                for b in stats.badges
            ],
        }
    except Exception as e:
        logging.exception("Failed to compute stats: %s", e)
        raise HTTPException(status_code=503, detail="Could not retrieve stats.")


@app.get("/api/greeting/{user_id}")
def get_greeting(user_id: str):
    """
    Home dashboard top greeting card.
    Returns headline, subtext, and tone.
    Rotates through predefined messages — never the same twice in a row.
    """
    try:
        greeting = home_greeting.get_greeting(user_id)
        return {"headline": greeting.headline, "subtext": greeting.subtext, "tone": greeting.tone}
    except Exception as e:
        logging.exception("Failed to generate greeting: %s", e)
        raise HTTPException(status_code=503, detail="Could not generate greeting.")


@app.get("/api/insights/{user_id}")
def get_insights(user_id: str):
    """
    Proactive insight cards for the home dashboard.
    Returns up to 3 pattern observations with a call-to-action each.
    Fast — uses data analysis only, no LLM call.
    """
    try:
        return {"insights": pattern_detective.get_proactive_insights(user_id)}
    except Exception as e:
        logging.exception("Failed to generate insights: %s", e)
        raise HTTPException(status_code=503, detail="Could not generate insights.")


@app.get("/api/summary/{user_id}")
def get_summary(user_id: str, weeks: int = 8):
    try:
        result = doctor_summary.generate(user_id, weeks)
        return {"narrative": result.narrative, "questions": result.questions, "period_weeks": result.period_weeks}
    except Exception as e:
        logging.exception("Failed to generate summary: %s", e)
        raise HTTPException(status_code=503, detail="Could not generate appointment summary.")


@app.post("/api/patterns")
def get_patterns(req: PatternRequest):
    try:
        insight = citizen_science.get_patterns(req.symptoms, req.ethnicity, req.gender)
        return {
            "total_community": insight.total_community,
            "similar_symptom_reports": insight.similar_symptom_reports,
            "percentage": insight.percentage,
            "symptoms": insight.symptoms,
        }
    except Exception as e:
        logging.exception("Failed to fetch community patterns: %s", e)
        raise HTTPException(status_code=503, detail="Could not retrieve community patterns.")


@app.get("/api/community-impact")
def get_community_impact():
    try:
        return citizen_science.get_impact()
    except Exception as e:
        logging.exception("Failed to fetch community impact: %s", e)
        raise HTTPException(status_code=503, detail="Could not retrieve community impact.")


@app.post("/api/chat")
def chat(req: ChatRequest):
    try:
        answer, docs = rag.answer(req.question, req.history, req.demographic)
        sources = list({doc.metadata.get("source", "") for doc in docs})
        return {"answer": answer, "sources": sources}
    except Exception as e:
        logging.exception("Failed to generate chat response: %s", e)
        raise HTTPException(status_code=503, detail="Lumi is unavailable right now. Please try again.")


if UI_DIST_DIR.exists():
    assets_dir = UI_DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="ui-assets")

    @app.get("/")
    def serve_root():
        return FileResponse(UI_DIST_DIR / "index.html")

    @app.get("/{path:path}")
    def serve_spa(path: str):
        # Keep API paths handled by API routes only.
        if path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        requested = (UI_DIST_DIR / path).resolve()
        if requested.is_file() and str(requested).startswith(str(UI_DIST_DIR)):
            return FileResponse(requested)
        return FileResponse(UI_DIST_DIR / "index.html")
else:
    logger.warning("UI build not found at %s; only API routes are available.", UI_DIST_DIR)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
