import logging
import os
import re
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

    @staticmethod
    def _is_missing_column_error(error: Exception) -> bool:
        text = str(error)
        return ("42703" in text and "column symptom_logs." in text) or (
            "PGRST204" in text and "symptom_logs" in text
        )

    @staticmethod
    def _missing_column_name(error: Exception) -> str | None:
        """Pulls the specific missing column out of a PostgREST/Postgres error
        so callers can drop only that one field and keep saving/reading
        everything else, instead of collapsing to a fixed legacy field set."""
        text = str(error)
        m = re.search(r"Could not find the '(\w+)' column", text)
        if m:
            return m.group(1)
        m = re.search(r"column symptom_logs\.(\w+) does not exist", text)
        if m:
            return m.group(1)
        return None

    def log(self, entry: SymptomLog) -> None:
        """Persist a symptom check-in. If the live schema is missing some of
        these columns (migration not run yet), drops only the specific
        missing ones and retries."""
        payload = {
            "user_id": entry.user_id,
            "symptoms": entry.symptoms,
            "severity": entry.severity,
            "notes": entry.notes,
            "age": entry.age,
            "ethnicity": entry.ethnicity,
            "gender": entry.gender,
            "bristol_type": entry.bristol_type,
            "stool_colour": entry.stool_colour,
            "input_mode": entry.input_mode,
        }
        while True:
            try:
                self._run_with_retry(lambda p=payload: self._db.table(TABLE).insert(p).execute())
                return
            except Exception as e:
                col = self._missing_column_name(e)
                if col and col in payload and len(payload) > 1:
                    logging.warning(
                        "symptom_logs.%s does not exist yet — dropping it from this log. "
                        "Run supabase/add_onboarding_columns.sql to fix.", col
                    )
                    del payload[col]
                    continue
                raise

    def get_history(self, user_id: str, limit: int = 30) -> list[SymptomLog]:
        """Return the most recent logs for a user, newest first."""
        columns = [
            "created_at", "symptoms", "severity", "notes", "age", "ethnicity", "gender",
            "bristol_type", "stool_colour", "input_mode",
        ]
        while True:
            try:
                select_str = ", ".join(columns)
                response = self._run_with_retry(
                    lambda s=select_str: (
                        self._db.table(TABLE)
                        .select(s)
                        .eq("user_id", user_id)
                        .order("created_at", desc=True)
                        .limit(limit)
                        .execute()
                    )
                )
                break
            except Exception as e:
                col = self._missing_column_name(e)
                if col and col in columns and len(columns) > 1:
                    columns.remove(col)
                    continue
                raise
        return [
            SymptomLog(
                user_id=user_id,
                symptoms=row["symptoms"],
                severity=row["severity"],
                notes=row.get("notes", ""),
                age=row.get("age", 0),
                ethnicity=row.get("ethnicity", ""),
                gender=row.get("gender", ""),
                bristol_type=row.get("bristol_type"),
                stool_colour=row.get("stool_colour"),
                input_mode=row.get("input_mode", "tap"),
                created_at=row["created_at"],
            )
            for row in response.data
        ]

    @staticmethod
    def _apply_age_band(query, min_age: int | None, max_age: int | None):
        if min_age is not None:
            query = query.gte("age", min_age)
        if max_age is not None:
            query = query.lte("age", max_age)
        return query

    def get_patterns(
        self,
        symptoms: list[str],
        ethnicity: str,
        gender: str,
        min_age: int | None = None,
        max_age: int | None = None,
    ) -> CommunityInsight:
        """Compare symptoms against the demographic cohort, optionally narrowed to an age band."""
        total_response = self._run_with_retry(
            lambda: (
                self._apply_age_band(
                    self._db.table(TABLE)
                    .select("user_id", count="exact")
                    .eq("ethnicity", ethnicity)
                    .eq("gender", gender),
                    min_age,
                    max_age,
                ).execute()
            )
        )
        total = total_response.count or 0

        match_response = self._run_with_retry(
            lambda: (
                self._apply_age_band(
                    self._db.table(TABLE)
                    .select("user_id", count="exact")
                    .eq("ethnicity", ethnicity)
                    .eq("gender", gender)
                    .overlaps("symptoms", symptoms),
                    min_age,
                    max_age,
                ).execute()
            )
        )
        matches = match_response.count or 0

        return CommunityInsight(
            total_community=total,
            similar_symptom_reports=matches,
            symptoms=symptoms,
        )

    def get_community_impact(self, min_age: int | None = None, max_age: int | None = None) -> dict:
        """Headline contributor count for the Citizen Science panel, optionally narrowed to an age band."""
        response = self._run_with_retry(
            lambda: self._apply_age_band(
                self._db.table(TABLE).select("user_id", count="exact"), min_age, max_age
            ).execute()
        )
        return {"total_contributors": response.count or 0}

    def get_cooccurrence_pct(
        self,
        symptom_a: str,
        symptom_b: str,
        ethnicity: str,
        gender: str,
        min_age: int | None = None,
        max_age: int | None = None,
    ) -> float:
        """% of logs containing symptom_a that also contain symptom_b, in the same check-in."""
        total_response = self._run_with_retry(
            lambda: self._apply_age_band(
                self._db.table(TABLE)
                .select("user_id", count="exact")
                .eq("ethnicity", ethnicity)
                .eq("gender", gender)
                .contains("symptoms", [symptom_a]),
                min_age,
                max_age,
            ).execute()
        )
        total = total_response.count or 0
        if not total:
            return 0.0

        both_response = self._run_with_retry(
            lambda: self._apply_age_band(
                self._db.table(TABLE)
                .select("user_id", count="exact")
                .eq("ethnicity", ethnicity)
                .eq("gender", gender)
                .contains("symptoms", [symptom_a, symptom_b]),
                min_age,
                max_age,
            ).execute()
        )
        both = both_response.count or 0
        return round(both / total * 100, 1)

    def get_bristol_type_pct(
        self,
        bristol_type: int,
        ethnicity: str,
        gender: str,
        min_age: int | None = None,
        max_age: int | None = None,
    ) -> float:
        """% of logs with a bristol_type recorded that match the given type."""
        try:
            total_response = self._run_with_retry(
                lambda: self._apply_age_band(
                    self._db.table(TABLE)
                    .select("user_id", count="exact")
                    .eq("ethnicity", ethnicity)
                    .eq("gender", gender)
                    .not_.is_("bristol_type", "null"),
                    min_age,
                    max_age,
                ).execute()
            )
            total = total_response.count or 0
            if not total:
                return 0.0

            match_response = self._run_with_retry(
                lambda: self._apply_age_band(
                    self._db.table(TABLE)
                    .select("user_id", count="exact")
                    .eq("ethnicity", ethnicity)
                    .eq("gender", gender)
                    .eq("bristol_type", bristol_type),
                    min_age,
                    max_age,
                ).execute()
            )
            match = match_response.count or 0
            return round(match / total * 100, 1)
        except Exception as e:
            if not self._is_missing_column_error(e):
                raise
            return 0.0

    def get_report_rate_pct(
        self,
        reported_user_ids: set[str],
        ethnicity: str,
        gender: str,
        min_age: int | None = None,
        max_age: int | None = None,
        min_log_days: int = 14,
    ) -> float:
        """
        % of the cohort (users with at least min_log_days distinct logging days) who
        also appear in reported_user_ids (users who have generated a GP report).
        """
        response = self._run_with_retry(
            lambda: self._apply_age_band(
                self._db.table(TABLE)
                .select("user_id, created_at")
                .eq("ethnicity", ethnicity)
                .eq("gender", gender),
                min_age,
                max_age,
            ).execute()
        )
        days_by_user: dict[str, set[str]] = {}
        for row in response.data:
            days_by_user.setdefault(row["user_id"], set()).add(row["created_at"][:10])

        cohort = {uid for uid, days in days_by_user.items() if len(days) >= min_log_days}
        if not cohort:
            return 0.0
        reported_in_cohort = cohort & reported_user_ids
        return round(len(reported_in_cohort) / len(cohort) * 100, 1)
