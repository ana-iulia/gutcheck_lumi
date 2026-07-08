import os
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
        return "42703" in text and "column user_profiles." in text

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
        """Create or update a user profile (upsert)."""
        payload = {
            "user_id": profile.user_id,
            "name": profile.name,
            "age": profile.age,
            "ethnicity": profile.ethnicity,
            "gender": profile.gender,
            "focus_areas": profile.focus_areas,
        }
        try:
            self._run_with_retry(lambda: self._db.table(TABLE).upsert(payload).execute())
        except Exception as e:
            # Backward-compatible fallback for older DB schema without new columns.
            if not self._is_missing_column_error(e):
                raise
            legacy_payload = {
                "user_id": profile.user_id,
                "age": profile.age,
                "ethnicity": profile.ethnicity,
                "gender": profile.gender,
            }
            self._run_with_retry(lambda: self._db.table(TABLE).upsert(legacy_payload).execute())

    def get(self, user_id: str) -> UserProfile | None:
        """Return the profile for a user, or None if not found."""
        try:
            response = self._run_with_retry(
                lambda: (
                    self._db.table(TABLE)
                    .select("user_id, name, age, ethnicity, gender, focus_areas")
                    .eq("user_id", user_id)
                    .limit(1)
                    .execute()
                )
            )
        except Exception as e:
            if not self._is_missing_column_error(e):
                raise
            response = self._run_with_retry(
                lambda: (
                    self._db.table(TABLE)
                    .select("user_id, age, ethnicity, gender")
                    .eq("user_id", user_id)
                    .limit(1)
                    .execute()
                )
            )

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
        )

    def delete(self, user_id: str) -> None:
        """Remove a user profile (GDPR right to erasure)."""
        self._db.table(TABLE).delete().eq("user_id", user_id).execute()
