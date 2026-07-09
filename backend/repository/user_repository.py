import logging
import os
import re
import time
from supabase import create_client, Client
from dotenv import load_dotenv
from domain.user_profile import UserProfile

load_dotenv(override=True)

TABLE = "user_profiles"


class UserRepository:
    """
    Owns all Supabase interactions for user profile data.
    Keeps demographic info normalised — stored once, not repeated per symptom log.
    """

    def __init__(self):
        url = os.environ["SUPABASE_URL"]
        key = os.environ["SUPABASE_ANON_KEY"]
        self._db: Client = create_client(url, key)

    @staticmethod
    def _is_missing_column_error(error: Exception) -> bool:
        text = str(error)
        if "42703" in text and "column user_profiles." in text:
            return True
        # PostgREST schema-cache error for a column that doesn't exist yet, e.g.
        # {"code": "PGRST204", "message": "Could not find the 'x' column of 'user_profiles'..."}
        return "PGRST204" in text and "user_profiles" in text

    @staticmethod
    def _missing_column_name(error: Exception) -> str | None:
        """Pulls the specific missing column out of a PostgREST/Postgres error,
        e.g. "Could not find the 'gp_name' column of 'user_profiles'..." or
        "column user_profiles.gp_name does not exist". Lets save()/get() drop
        only that one field and keep everything else that DOES exist, instead
        of collapsing to a fixed legacy field set that could drop columns
        (like name, focus_areas) that were never actually missing."""
        text = str(error)
        m = re.search(r"Could not find the '(\w+)' column", text)
        if m:
            return m.group(1)
        m = re.search(r"column user_profiles\.(\w+) does not exist", text)
        if m:
            return m.group(1)
        return None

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

    def save(self, profile: UserProfile) -> None:
        """Create or update a user profile (upsert). If the live schema is
        missing some of these columns (migration not run yet), drops only the
        specific missing ones and retries, so every column that DOES exist
        still gets saved — a fixed "legacy" fallback would silently lose
        columns (like name) that were never actually missing."""
        payload = {
            "user_id": profile.user_id,
            "name": profile.name,
            "age": profile.age,
            "ethnicity": profile.ethnicity,
            "gender": profile.gender,
            "focus_areas": profile.focus_areas,
            "smoker": profile.smoker,
            "weight": profile.weight,
            "height_cm": profile.height_cm,
            "family_history": profile.family_history,
            "gp_name": profile.gp_name,
            "gp_email": profile.gp_email,
            "emergency_contact": profile.emergency_contact,
            "red_flag_last_rule": profile.red_flag_last_rule,
            "red_flag_last_shown_at": profile.red_flag_last_shown_at,
        }
        while True:
            try:
                self._run_with_retry(lambda p=payload: self._db.table(TABLE).upsert(p).execute())
                return
            except Exception as e:
                col = self._missing_column_name(e)
                if col and col in payload and len(payload) > 1:
                    logging.warning(
                        "user_profiles.%s does not exist yet — dropping it from this save. "
                        "Run supabase/add_onboarding_columns.sql to fix.", col
                    )
                    del payload[col]
                    continue
                raise

    def get(self, user_id: str) -> UserProfile | None:
        """Return the profile for a user, or None if not found. Same
        drop-only-the-missing-column retry as save(), so a partially-migrated
        schema still returns every field that DOES exist."""
        columns = [
            "user_id", "name", "age", "ethnicity", "gender", "focus_areas",
            "smoker", "weight", "height_cm", "family_history", "gp_name", "gp_email",
            "emergency_contact", "red_flag_last_rule", "red_flag_last_shown_at",
        ]
        while True:
            try:
                select_str = ", ".join(columns)
                response = self._run_with_retry(
                    lambda s=select_str: (
                        self._db.table(TABLE)
                        .select(s)
                        .eq("user_id", user_id)
                        .limit(1)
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

        if not response.data:
            return None
        row = response.data[0]
        return UserProfile(
            user_id=row["user_id"],
            name=row.get("name", ""),
            age=row["age"],
            ethnicity=row["ethnicity"],
            gender=row["gender"],
            focus_areas=row.get("focus_areas", []) or [],
            smoker=bool(row.get("smoker", False)),
            weight=row.get("weight"),
            height_cm=row.get("height_cm"),
            family_history=bool(row.get("family_history", False)),
            gp_name=row.get("gp_name", "") or "",
            gp_email=row.get("gp_email", "") or "",
            emergency_contact=row.get("emergency_contact", "") or "",
            red_flag_last_rule=row.get("red_flag_last_rule"),
            red_flag_last_shown_at=row.get("red_flag_last_shown_at"),
        )

    def update_red_flag_state(self, user_id: str, rule: str, shown_at: str) -> None:
        """Record that the red-flag prompt was just shown for this rule, so the
        same episode doesn't re-trigger it. Silently no-ops on older schemas."""
        try:
            self._db.table(TABLE).update(
                {"red_flag_last_rule": rule, "red_flag_last_shown_at": shown_at}
            ).eq("user_id", user_id).execute()
        except Exception as e:
            if not self._is_missing_column_error(e):
                raise

    def delete(self, user_id: str) -> None:
        """Remove a user profile (GDPR right to erasure)."""
        self._db.table(TABLE).delete().eq("user_id", user_id).execute()
