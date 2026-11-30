"""Generated GEO fix artifacts and Answer-First rewrite models."""

from __future__ import annotations

from pydantic import BaseModel, Field


class AnswerFirstRewrite(BaseModel):
    """Concrete H2/H3 Q&A block suggested for the site."""

    question: str
    current_gap: str
    suggested_h2: str
    suggested_answer: str
    why_it_works: str


class GeneratedFixes(BaseModel):
    """Ready-to-deploy technical & content artifacts for GEO."""

    llms_txt: str
    json_ld_organization: str
    json_ld_product_or_app: str
    json_ld_faq: str
    robots_txt_snippet: str
    answer_first_rewrites: list[AnswerFirstRewrite] = Field(default_factory=list)
    notes: dict[str, list[str]] = Field(
        default_factory=dict,
        description=(
            "Per-fix 'before you paste' notes, keyed by GeneratedFixes field name, for anything "
            "the generator could not take from the page (instead of writing placeholders)."
        ),
    )
