import os
import time
from supabase import create_client, Client
from dotenv import load_dotenv
from domain.models import SymptomLog, CommunityInsight

load_dotenv(override=True)

TABLE = "symptom_logs"


class SymptomRepository:
    """
    Owns all Supabase interactions for symptom data.
    No other class in the app should talk directly to the database.
    """

    def __init__(self):
        url = os.environ["SUPABASE_URL"]
        key = os.environ["SUPABASE_ANON_KEY"]
        self._db: Client = create_client(url, key)

    @staticmethod
    def _is_transient_disconnect(error: Exception) -> bool:
        text = str(error)
        return "Server disconnected" in text or "RemoteProtocolError" in text

    def _run_with_retry(self, fn, retries: int = 2):
        last_error: Exception | None = None
        for attempt in range(retries + 1):
            try:
                return fn()
            except Exception as e:
                last_error = e
                if not self._is_transient_disconnect(e) or attempt == retries:
                    raise
                time.sleep(0.15 * (attempt + 1))
        if last_error:
            raise last_error

    def log(self, entry: SymptomLog) -> None:
        """Persist a symptom check-in."""
        self._run_with_retry(
            lambda: self._db.table(TABLE).insert({
                "user_id": entry.user_id,
                "symptoms": entry.symptoms,
                "severity": entry.severity,
                "notes": entry.notes,
                "age": entry.age,
                "ethnicity": entry.ethnicity,
                "gender": entry.gender,
            }).execute()
        )

    def get_history(self, user_id: str, limit: int = 30) -> list[SymptomLog]:
        """Return the most recent logs for a user, newest first."""
        response = self._run_with_retry(
            lambda: (
                self._db.table(TABLE)
                .select("created_at, symptoms, severity, notes, age, ethnicity, gender")
                .eq("user_id", user_id)
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
            )
        )
        return [
            SymptomLog(
                user_id=user_id,
                symptoms=row["symptoms"],
                severity=row["severity"],
                notes=row.get("notes", ""),
                age=row.get("age", 0),
                ethnicity=row.get("ethnicity", ""),
                gender=row.get("gender", ""),
                created_at=row["created_at"],
            )
            for row in response.data
        ]

    def get_patterns(self, symptoms: list[str], ethnicity: str, gender: str) -> CommunityInsight:
        """Compare symptoms against the demographic cohort."""
        total_response = self._run_with_retry(
            lambda: (
                self._db.table(TABLE)
                .select("user_id", count="exact")
                .eq("ethnicity", ethnicity)
                .eq("gender", gender)
                .execute()
            )
        )
        total = total_response.count or 0

        match_response = self._run_with_retry(
            lambda: (
                self._db.table(TABLE)
                .select("user_id", count="exact")
                .eq("ethnicity", ethnicity)
                .eq("gender", gender)
                .overlaps("symptoms", symptoms)
                .execute()
            )
        )
        matches = match_response.count or 0

        return CommunityInsight(
            total_community=total,
            similar_symptom_reports=matches,
            symptoms=symptoms,
        )

    def get_community_impact(self) -> dict:
        """Headline contributor count for the Citizen Science panel."""
        response = self._run_with_retry(
            lambda: self._db.table(TABLE).select("user_id", count="exact").execute()
        )
        return {"total_contributors": response.count or 0}
