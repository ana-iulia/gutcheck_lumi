from dataclasses import dataclass


@dataclass
class CommunityInsight:
    """Aggregated stats comparing a user's symptoms to their demographic cohort."""
    total_community: int
    similar_symptom_reports: int
    symptoms: list[str]

    @property
    def percentage(self) -> float:
        if self.total_community == 0:
            return 0.0
        return round((self.similar_symptom_reports / self.total_community) * 100, 1)
