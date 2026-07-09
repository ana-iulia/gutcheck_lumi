from repository.symptom_repository import SymptomRepository
from domain.community_insight import CommunityInsight


class CitizenScience:
    """
    Surfaces community-level stats for the Citizen Science and Community Mirror features.
    Read-only — only queries, never writes.
    Depends on: SymptomRepository only.
    """

    def __init__(self, repo: SymptomRepository):
        self._repo = repo

    def get_impact(self, min_age: int | None = None, max_age: int | None = None) -> dict:
        """
        Headline stats shown on the Citizen Science panel.
        Example: "1,532 women contributed data this week."
        Optionally narrowed to an age band.
        """
        return self._repo.get_community_impact(min_age, max_age)

    def get_patterns(
        self,
        symptoms: list[str],
        ethnicity: str,
        gender: str,
        min_age: int | None = None,
        max_age: int | None = None,
    ) -> CommunityInsight:
        """
        Compare a user's symptoms against their demographic cohort, optionally
        narrowed to an age band.
        Returns a CommunityInsight with count + percentage match.
        """
        return self._repo.get_patterns(symptoms, ethnicity, gender, min_age, max_age)
