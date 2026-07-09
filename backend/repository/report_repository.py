import os
from supabase import create_client, Client
from dotenv import load_dotenv
from domain.report import Report

load_dotenv(override=True)

TABLE = "reports"


class ReportRepository:
    """Owns all Supabase interactions for generated GP reports."""

    def __init__(self):
        url = os.environ["SUPABASE_URL"]
        key = os.environ["SUPABASE_ANON_KEY"]
        self._db: Client = create_client(url, key)

    @staticmethod
    def _is_missing_table_error(error: Exception) -> bool:
        text = str(error)
        return "PGRST205" in text and "reports" in text

    def save(self, report: Report) -> str | None:
        """Persist a generated report. Returns the new row id, or None if the
        reports table doesn't exist yet (pre-migration), so callers can still
        function without report tracking."""
        payload = {
            "user_id": report.user_id,
            "period_start": report.period_start,
            "period_end": report.period_end,
            "narrative": report.narrative,
            "questions": report.questions,
            "language": report.language,
            "gp_shared": report.gp_shared,
        }
        try:
            response = self._db.table(TABLE).insert(payload).execute()
            return response.data[0]["id"] if response.data else None
        except Exception as e:
            if self._is_missing_table_error(e):
                return None
            raise

    def mark_shared(self, report_id: str) -> None:
        try:
            self._db.table(TABLE).update({"gp_shared": True}).eq("id", report_id).execute()
        except Exception as e:
            if not self._is_missing_table_error(e):
                raise

    def has_any_report(self, user_id: str) -> bool:
        try:
            response = self._db.table(TABLE).select("id", count="exact").eq("user_id", user_id).execute()
            return (response.count or 0) > 0
        except Exception as e:
            if self._is_missing_table_error(e):
                return False
            raise

    def get_reported_user_ids(self) -> set[str]:
        """All distinct user_ids that have generated at least one report."""
        try:
            response = self._db.table(TABLE).select("user_id").execute()
            return {row["user_id"] for row in response.data}
        except Exception as e:
            if self._is_missing_table_error(e):
                return set()
            raise
