"""How the headline AISEO score combines its two halves."""

READINESS_WEIGHT = 0.45
VISIBILITY_WEIGHT = 0.55


def compute_overall_score(readiness_score: int, visibility_score: int) -> int:
    """Blend technical readiness (45%) and AI visibility (55%) into the 0-100 overall score."""
    return round(readiness_score * READINESS_WEIGHT + visibility_score * VISIBILITY_WEIGHT)
