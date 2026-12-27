"""How the headline OpticGEO score combines its two halves."""

READINESS_WEIGHT = 0.45
VISIBILITY_WEIGHT = 0.55


def compute_overall_score(readiness_score: int, visibility_score: int | None) -> int:
    """Blend technical readiness (45%) and AI visibility (55%), or return readiness when visibility is unmeasured."""
    if visibility_score is None:
        return readiness_score
    return round(readiness_score * READINESS_WEIGHT + visibility_score * VISIBILITY_WEIGHT)
