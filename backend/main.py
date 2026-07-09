import logging
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, field_validator, Field
from core.rag import LumiRAG
from repository.symptom_repository import SymptomRepository
from repository.user_repository import UserRepository
from repository.report_repository import ReportRepository
from services.pattern_detective import PatternDetective
from services.doctor_summary import DoctorSummary
from services.citizen_science import CitizenScience
from services.home_greeting import HomeGreetingService
from services.gamification import GamificationService
from services.red_flags import RedFlagService
from services.symptom_extractor import SymptomExtractor
from services import report_document
from services import email_sender
from domain.symptom_log import SymptomLog as SymptomLogDomain
from domain.user_profile import UserProfile as UserProfileDomain
from domain.report import Report as ReportDomain

logger = logging.getLogger(__name__)

BACKEND_DIR = Path(__file__).resolve().parent
# design_finish/ is the actively developed frontend (static HTML/JS, no build
# step, wired to the real API) — this is what gets deployed. See README.md.
UI_DIR = (BACKEND_DIR.parent / "design_finish").resolve()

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
report_repo = ReportRepository()
pattern_detective = PatternDetective(symptom_repo)
doctor_summary = DoctorSummary(symptom_repo, rag)
citizen_science = CitizenScience(symptom_repo)
home_greeting = HomeGreetingService(symptom_repo)
gamification = GamificationService(symptom_repo)
red_flags = RedFlagService(symptom_repo)
symptom_extractor = SymptomExtractor()


# --- Request / Response Models (API boundary only) ---

class SymptomLogRequest(BaseModel):
    user_id: str
    symptoms: list[str]
    severity: int
    notes: str = ""
    bristol_type: int | None = None
    stool_colour: str | None = None
    input_mode: str = "tap"

    @field_validator("input_mode")
    @classmethod
    def input_mode_valid(cls, v: str) -> str:
        if v not in ("tap", "snap", "say"):
            raise ValueError("input_mode must be tap, snap, or say")
        return v

    @field_validator("bristol_type")
    @classmethod
    def bristol_type_in_range(cls, v: int | None) -> int | None:
        if v is not None and not 1 <= v <= 7:
            raise ValueError("bristol_type must be between 1 and 7")
        return v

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
    smoker: bool = False
    weight: float | None = None
    height_cm: float | None = None
    family_history: bool = False
    gp_name: str = ""
    gp_email: str = ""
    emergency_contact: str = ""


class ChatRequest(BaseModel):
    question: str
    history: list[dict] = []
    demographic: str = ""


class PatternRequest(BaseModel):
    symptoms: list[str]
    ethnicity: str
    gender: str
    age_band: str | None = None


def _parse_age_band(age_band: str | None) -> tuple[int | None, int | None]:
    """Turns '30-39' / '60+' / 'all' / None into a (min_age, max_age) range."""
    if not age_band or age_band == "all":
        return None, None
    if age_band.endswith("+"):
        return int(age_band[:-1]), None
    low, _, high = age_band.partition("-")
    if not high:
        return None, None
    return int(low), int(high)


# --- Endpoints ---

@app.post("/api/symptoms")
def log_symptoms(entry: SymptomLogRequest):
    try:
        profile = user_repo.get(entry.user_id)
    except Exception as e:
        logging.exception("Failed to fetch profile for symptom log: %s", e)
        raise HTTPException(status_code=503, detail="Could not save symptom log. Please try again.")
    if not profile:
        raise HTTPException(status_code=404, detail="Complete your profile before logging symptoms.")

    try:
        # age/ethnicity/gender are snapshotted from the profile server-side, never
        # taken from the client, so community pattern queries can filter symptom_logs
        # directly without a join, and can't be forged by a bad client payload.
        symptom_repo.log(SymptomLogDomain(
            user_id=entry.user_id,
            symptoms=entry.symptoms,
            severity=entry.severity,
            notes=entry.notes,
            age=profile.age,
            ethnicity=profile.ethnicity,
            gender=profile.gender,
            bristol_type=entry.bristol_type,
            stool_colour=entry.stool_colour,
            input_mode=entry.input_mode,
        ))
    except Exception as e:
        logging.exception("Failed to log symptoms: %s", e)
        raise HTTPException(status_code=503, detail="Could not save symptom log. Please try again.")

    red_flag = False
    try:
        rule = red_flags.check(entry.user_id)
        if rule:
            last_rule = profile.red_flag_last_rule
            last_shown = profile.red_flag_last_shown_at
            is_new_episode = (
                last_rule != rule
                or not last_shown
                or (datetime.now(timezone.utc) - datetime.fromisoformat(last_shown.replace("Z", "+00:00"))) > timedelta(days=30)
            )
            if is_new_episode:
                now_iso = datetime.now(timezone.utc).isoformat()
                user_repo.update_red_flag_state(entry.user_id, rule, now_iso)
                red_flag = True
    except Exception as e:
        # Never let a red-flag check failure block saving the log itself.
        logging.exception("Red-flag check failed: %s", e)

    return {"status": "logged", "red_flag": red_flag}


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
            smoker=req.smoker,
            weight=req.weight,
            height_cm=req.height_cm,
            family_history=req.family_history,
            gp_name=req.gp_name,
            gp_email=req.gp_email,
            emergency_contact=req.emergency_contact,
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
    return {
        "user_id": profile.user_id,
        "name": profile.name,
        "age": profile.age,
        "ethnicity": profile.ethnicity,
        "gender": profile.gender,
        "smoker": profile.smoker,
        "weight": profile.weight,
        "height_cm": profile.height_cm,
        "family_history": profile.family_history,
        "gp_name": profile.gp_name,
        "gp_email": profile.gp_email,
        "emergency_contact": profile.emergency_contact,
    }


@app.get("/api/history/{user_id}")
def get_history(user_id: str):
    try:
        logs = symptom_repo.get_history(user_id)
        return [
            {
                "created_at": l.created_at,
                "symptoms": l.symptoms,
                "severity": l.severity,
                "notes": l.notes,
                "bristol_type": l.bristol_type,
                "stool_colour": l.stool_colour,
                "input_mode": l.input_mode,
            }
            for l in logs
        ]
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
        profile = user_repo.get(user_id)
        result = doctor_summary.generate(user_id, weeks, patient_name=profile.name if profile else "")
        return {"narrative": result.narrative, "questions": result.questions, "period_weeks": result.period_weeks}
    except Exception as e:
        logging.exception("Failed to generate summary: %s", e)
        raise HTTPException(status_code=503, detail="Could not generate appointment summary.")


@app.get("/api/red-flag/{user_id}")
def get_red_flag_status(user_id: str):
    """Read-only check, independent of saving a log. Never reveals which rule
    matched or names a condition — just whether the calm prompt should show."""
    try:
        rule = red_flags.check(user_id)
        return {"active": rule is not None}
    except Exception as e:
        logging.exception("Red-flag status check failed: %s", e)
        raise HTTPException(status_code=503, detail="Could not check red-flag status.")


def _period_dates(weeks: int) -> tuple[str, str]:
    end = datetime.now(timezone.utc).date()
    start = end - timedelta(weeks=weeks)
    return start.isoformat(), end.isoformat()


def _build_report_content(user_id: str, weeks: int) -> tuple[report_document.ReportContent, dict]:
    profile = user_repo.get(user_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Complete your profile before generating a report.")

    result = doctor_summary.generate(user_id, weeks, patient_name=profile.name)
    history = symptom_repo.get_history(user_id, limit=weeks * 7)
    start_date, end_date = _period_dates(result.period_weeks or weeks)
    period_label = f"{start_date} to {end_date}"

    content = report_document.build_report_content(
        patient_name=profile.name,
        gender=profile.gender,
        age=profile.age,
        smoker=profile.smoker,
        ethnicity=profile.ethnicity,
        family_history=profile.family_history,
        period_label=period_label,
        narrative=result.narrative,
        questions=result.questions,
        history=history,
    )
    meta = {
        "profile": profile,
        "start_date": start_date,
        "end_date": end_date,
        "period_weeks": result.period_weeks or weeks,
        "narrative": result.narrative,
        "questions": result.questions,
    }
    return content, meta


class ReportRequest(BaseModel):
    user_id: str
    weeks: int = 8


@app.post("/api/report/generate")
def generate_report(req: ReportRequest):
    """Generates the GP summary and persists it, so the community 'generated a
    report' stat reflects real usage and the app can recognise a returning user
    already has one."""
    try:
        content, meta = _build_report_content(req.user_id, req.weeks)
        report_repo.save(ReportDomain(
            user_id=req.user_id,
            period_start=meta["start_date"],
            period_end=meta["end_date"],
            narrative=meta["narrative"],
            questions=meta["questions"],
        ))
        return {
            "narrative": content.narrative,
            "questions": content.questions,
            "period_label": content.period_label,
            "period_weeks": meta["period_weeks"],
            "patient_line": content.patient_line,
        }
    except HTTPException:
        raise
    except Exception as e:
        logging.exception("Failed to generate report: %s", e)
        raise HTTPException(status_code=503, detail="Could not generate your report. Please try again.")


@app.get("/api/report/pdf/{user_id}")
def get_report_pdf(user_id: str, weeks: int = 8):
    try:
        content, _meta = _build_report_content(user_id, weeks)
        pdf_bytes = report_document.render_pdf(content)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": 'attachment; filename="gutcheck-report.pdf"'},
        )
    except HTTPException:
        raise
    except Exception as e:
        logging.exception("Failed to render report PDF: %s", e)
        raise HTTPException(status_code=503, detail="Could not generate the PDF. Please try again.")


@app.post("/api/report/email")
def email_report(req: ReportRequest):
    try:
        content, meta = _build_report_content(req.user_id, req.weeks)
        profile = meta["profile"]
        if not profile.gp_email:
            raise HTTPException(status_code=400, detail="Add your GP's email in Account before sharing.")

        pdf_bytes = report_document.render_pdf(content)
        plain_body, html_body = report_document.render_email_body(content)

        try:
            email_sender.send_report_email(
                to_email=profile.gp_email,
                to_name=profile.gp_name,
                subject=f"GutCheck report for {profile.name or 'your patient'}",
                plain_body=plain_body,
                html_body=html_body,
                pdf_bytes=pdf_bytes,
                pdf_filename="gutcheck-report.pdf",
            )
        except email_sender.EmailNotConfigured as e:
            raise HTTPException(status_code=503, detail=str(e))

        report_id = report_repo.save(ReportDomain(
            user_id=req.user_id,
            period_start=meta["start_date"],
            period_end=meta["end_date"],
            narrative=meta["narrative"],
            questions=meta["questions"],
            gp_shared=True,
        ))
        if report_id:
            report_repo.mark_shared(report_id)

        return {"status": "sent", "gp_email": profile.gp_email, "gp_name": profile.gp_name}
    except HTTPException:
        raise
    except Exception as e:
        logging.exception("Failed to email report: %s", e)
        raise HTTPException(status_code=503, detail="Could not send the report. Please try again.")


@app.get("/api/community-stats")
def get_community_stats(ethnicity: str, gender: str, age_band: str | None = None):
    """Powers the 12-trends-global.html stat cards with real cohort data:
    bloating rate, most common Bristol type share, bloating+fatigue
    co-occurrence, and the % of the cohort who went on to generate a report."""
    try:
        min_age, max_age = _parse_age_band(age_band)
        bloating_pct = symptom_repo.get_patterns(["bloating"], ethnicity, gender, min_age, max_age).percentage
        bristol4_pct = symptom_repo.get_bristol_type_pct(4, ethnicity, gender, min_age, max_age)
        cooccurrence_pct = symptom_repo.get_cooccurrence_pct("bloating", "fatigue", ethnicity, gender, min_age, max_age)
        reported_ids = report_repo.get_reported_user_ids()
        report_rate_pct = symptom_repo.get_report_rate_pct(reported_ids, ethnicity, gender, min_age, max_age)
        return {
            "bloating_pct": bloating_pct,
            "bristol4_pct": bristol4_pct,
            "cooccurrence_pct": cooccurrence_pct,
            "report_rate_pct": report_rate_pct,
        }
    except Exception as e:
        logging.exception("Failed to compute community stats: %s", e)
        raise HTTPException(status_code=503, detail="Could not retrieve community stats.")


@app.post("/api/patterns")
def get_patterns(req: PatternRequest):
    try:
        min_age, max_age = _parse_age_band(req.age_band)
        insight = citizen_science.get_patterns(req.symptoms, req.ethnicity, req.gender, min_age, max_age)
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
def get_community_impact(age_band: str | None = None):
    try:
        min_age, max_age = _parse_age_band(age_band)
        return citizen_science.get_impact(min_age, max_age)
    except Exception as e:
        logging.exception("Failed to fetch community impact: %s", e)
        raise HTTPException(status_code=503, detail="Could not retrieve community impact.")


@app.get("/api/public-config")
def get_public_config():
    return {
        "supabase_url": os.getenv("SUPABASE_URL", ""),
        "supabase_anon_key": os.getenv("SUPABASE_ANON_KEY", ""),
    }


@app.post("/api/chat")
def chat(req: ChatRequest):
    try:
        answer, docs = rag.answer(req.question, req.history, req.demographic)
        sources = list({doc.metadata.get("source", "") for doc in docs})
    except Exception as e:
        logging.exception("Failed to generate chat response: %s", e)
        raise HTTPException(status_code=503, detail="Lumi is unavailable right now. Please try again.")

    try:
        # Classified independently of the reply language — the same canonical
        # English ids the tap grid uses, whatever language the user wrote in.
        extracted_symptoms = symptom_extractor.extract(req.question)
    except Exception as e:
        logging.exception("Symptom extraction failed: %s", e)
        extracted_symptoms = []

    return {"answer": answer, "sources": sources, "extracted_symptoms": extracted_symptoms}


if UI_DIR.exists():
    assets_dir = UI_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="ui-assets")

    # design_finish/ is a flat set of named HTML pages, not a client-routed
    # SPA — there's no index.html shell to fall back to. "/" redirects to the
    # sign-up page; any other path serves that exact file if it exists.
    @app.get("/")
    def serve_root():
        return RedirectResponse(url="/01-register.html")

    @app.get("/{path:path}")
    def serve_page(path: str):
        # Keep API paths handled by API routes only.
        if path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        requested = (UI_DIR / path).resolve()
        if requested.is_file() and str(requested).startswith(str(UI_DIR)):
            return FileResponse(requested)
        raise HTTPException(status_code=404, detail="Not found")
else:
    logger.warning("UI directory not found at %s; only API routes are available.", UI_DIR)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
