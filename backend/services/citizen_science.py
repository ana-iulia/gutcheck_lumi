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

    def get_impact(self) -> dict:
        """
        Headline stats shown on the Citizen Science panel.
        Example: "1,532 women contributed data this week."
        """
        return self._repo.get_community_impact()

    def get_patterns(self, symptoms: list[str], ethnicity: str, gender: str) -> CommunityInsight:
        """
        Compare a user's symptoms against their demographic cohort.
        Returns a CommunityInsight with count + percentage match.
        """
        return self._repo.get_patterns(symptoms, ethnicity, gender)
