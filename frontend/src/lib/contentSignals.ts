import type { AnswerFirstMetrics } from "@/types/aiseo";

export interface ContentSignal {
  key: string;
  label: string;
  /** What was found, e.g. "2 of 9 headings". */
  value: string;
  /** What passing needs, shown only when the check fails. */
  target: string;
  pass: boolean;
}

/**
 * The answer-ready content checks as a checklist. Pass rules mirror
 * `_answer_first_points` in app/services/auditor.py, so a ✓ here means full points there.
 */
export function contentSignals(af: AnswerFirstMetrics): ContentSignal[] {
  const questions = af.question_headings.length;
  const headingTotal = af.h2_h3_count;
  const avg = Math.round(af.avg_paragraph_words ?? 0);
  const facts = af.quotable_fact_count ?? 0;
  return [
    {
      key: "questions",
      label: "Question-style headings",
      value: headingTotal > 0 ? `${questions} of ${headingTotal}` : `${questions}`,
      target: "a quarter of headings",
      pass: af.question_heading_ratio >= 0.25,
    },
    {
      key: "structure",
      label: "Tables or lists",
      value: `${af.table_count} table${af.table_count === 1 ? "" : "s"}, ${af.list_count} list${af.list_count === 1 ? "" : "s"}`,
      target: "1 table or 2 lists",
      pass: af.table_count > 0 || af.list_count >= 2,
    },
    {
      key: "pricing",
      label: "Pricing in the HTML",
      value: af.has_pricing_signals ? "Found" : "Not found",
      target: "visible prices",
      pass: af.has_pricing_signals,
    },
    {
      key: "concise",
      label: "Short direct answers",
      value: avg > 0 ? `${avg} words per paragraph` : "No paragraphs",
      target: "10–65 words",
      pass: avg >= 10 && avg <= 65,
    },
    {
      key: "facts",
      label: "Quotable facts",
      value: `${facts}`,
      target: "2 or more",
      pass: facts >= 2,
    },
  ];
}
