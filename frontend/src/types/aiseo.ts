export type Severity = "critical" | "warning" | "pass";
export type CrawlerStatus = "allowed" | "blocked" | "unspecified";
export type Sentiment = "positive" | "neutral" | "negative" | "absent";
export type EngineName = "gemini" | "perplexity" | "openai" | "demo";
export type OutreachStatus = "discovered" | "pitched" | "featured" | "ignored";
/** "answers" = cited by real AI answers; "manual" = added by the user (or kept from simulated data). */
export type OutreachSource = "answers" | "manual";

export interface CrawlerRuleStatus {
  bot_name: string;
  owner: string;
  status: CrawlerStatus;
  matched_rule: string;
  purpose?: "search" | "training";
  blocked_paths?: string[];
}

export interface RenderDiffResult {
  checked: boolean;
  engine: string;
  raw_word_count: number;
  rendered_word_count: number;
  hidden_word_count: number;
  hidden_pct: number;
  pricing_hidden_in_js: boolean;
  error?: string | null;
}

export interface PageCheck {
  area: "Search" | "Accessibility" | "Mobile" | "Sharing";
  label: string;
  state: "found" | "review" | "na";
  detail: string;
  fix: string;
}

export interface RenderCheck {
  page_checks?: PageCheck[];
  status_code: number | null;
  final_url: string;
  fetch_error: string | null;
  ssr_extractable: boolean;
  detected_spa_shell: boolean;
  meta_title: string;
  meta_description: string;
  canonical_url: string;
  js_diff?: RenderDiffResult;
}

export interface LlmsTxtCheck {
  exists: boolean;
  url: string;
  line_count: number;
  has_h1: boolean;
  has_links: boolean;
  preview: string;
}

export interface SitemapCheck {
  /** False on reports made before the sitemap check existed. */
  checked: boolean;
  exists: boolean;
  url: string;
  source: "robots.txt" | "default location" | "";
  listed_in_robots: boolean;
  is_index: boolean;
  url_count: number;
  count_is_partial: boolean;
  has_lastmod: boolean;
  error?: string | null;
}

export interface SchemaCheck {
  found_types: string[];
  block_count: number;
  missing_recommended: string[];
  parse_errors: number;
  raw_blocks: Record<string, unknown>[];
}

export interface AnswerFirstMetrics {
  word_count: number;
  h1_count: number;
  h2_h3_count: number;
  question_headings: string[];
  question_heading_ratio: number;
  table_count: number;
  list_count: number;
  avg_paragraph_words: number;
  has_pricing_signals: boolean;
  quotable_fact_count?: number;
}

export interface AuditFinding {
  category: "crawlers" | "rendering" | "schema" | "llms_txt" | "content";
  severity: Severity;
  title: string;
  detail: string;
  recommendation: string;
}

export interface ScoreComponent {
  category: AuditFinding["category"];
  label: string;
  earned: number;
  max_points: number;
  summary: string;
}

export interface TechnicalAuditResult {
  readiness_score: number;
  render_check: RenderCheck;
  crawler_statuses: CrawlerRuleStatus[];
  llms_txt: LlmsTxtCheck;
  sitemap?: SitemapCheck;
  schema_check: SchemaCheck;
  answer_first: AnswerFirstMetrics;
  findings: AuditFinding[];
  /** Points per readiness area; sums to readiness_score. */
  score_breakdown?: ScoreComponent[];
}

export interface CitedSource {
  title: string;
  url: string;
  domain: string;
}

export interface PromptProbeResult {
  prompt: string;
  engine: EngineName;
  mode: string;
  raw_answer: string;
  brand_mentioned: boolean;
  brand_rank: number | null;
  sentiment: Sentiment;
  accuracy_notes: string;
  mentioned_brands: string[];
  competitors_mentioned: string[];
  cited_sources: CitedSource[];
  web_search_queries: string[];
  cached?: boolean;
  error?: string | null;
  /** How many times this question was asked (AI answers vary between asks). */
  runs?: number;
  /** How many of those answers mentioned the brand. */
  mentioned_runs?: number | null;
}

export interface EngineSummary {
  engine: EngineName;
  mode: string;
  model_used: string;
  visibility_score: number | null;
  mention_rate_pct: number;
  avg_rank: number | null;
  prompt_count: number;
}

export interface CompetitorShare {
  name: string;
  is_target_brand: boolean;
  mentions: number;
  share_pct: number;
}

export interface DomainCount {
  domain: string;
  count: number;
}

export interface VisibilityResult {
  mode: string;
  model_used: string;
  engines_used: EngineName[];
  engine_breakdown: EngineSummary[];
  visibility_score: number | null;
  mention_rate_pct: number;
  avg_rank: number | null;
  competitor_shares: CompetitorShare[];
  top_citation_domains: DomainCount[];
  top_citation_urls: CitedSource[];
  prompt_results: PromptProbeResult[];
}

export interface AnswerFirstRewrite {
  question: string;
  current_gap: string;
  suggested_h2: string;
  suggested_answer: string;
  why_it_works: string;
}

export interface GeneratedFixes {
  llms_txt: string;
  json_ld_organization: string;
  json_ld_product_or_app: string;
  json_ld_faq: string;
  robots_txt_snippet: string;
  answer_first_rewrites: AnswerFirstRewrite[];
  /** "Before you paste" notes per fix key, for facts the page didn't provide. */
  notes?: Partial<Record<string, string[]>>;
}

export interface ScanReport {
  id: string;
  created_at: string;
  url: string;
  brand_name: string;
  industry: string;
  competitors: string[];
  overall_score: number;
  technical_audit: TechnicalAuditResult;
  visibility: VisibilityResult;
  fixes: GeneratedFixes;
}

export interface ScanSummary {
  id: string;
  created_at: string;
  url: string;
  brand_name: string;
  overall_score: number;
  readiness_score: number;
  visibility_score: number | null;
  mode: string;
}

export interface GraphNode {
  id: string;
  label: string;
  kind: "brand" | "competitor" | "prompt" | "domain";
  status: "target" | "mentioned" | "absent" | "neutral";
  weight: number;
  metadata: Record<string, unknown>;
}

export interface GraphLink {
  source: string;
  target: string;
  kind: "cites" | "recommends" | "supports";
  weight: number;
}

export interface GraphPayload {
  scan_id: string;
  brand_name: string;
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface ScanRequestPayload {
  url: string;
  brand_name: string;
  industry: string;
  competitors: string[];
  prompts: string[];
  engines: Array<"gemini" | "perplexity" | "openai">;
  check_js_diff: boolean;
  use_cache: boolean;
  gemini_api_key: string | null;
  perplexity_api_key: string | null;
  openai_api_key: string | null;
  allow_demo_fallback: boolean;
}

export interface HealthStatus {
  email_ready?: boolean;
  billing_ready?: boolean;
  status: string;
  gemini_configured: boolean;
  gemini_model: string;
  perplexity_configured: boolean;
  perplexity_model: string;
  openai_configured: boolean;
  openai_model: string;
}

export interface OutreachTarget {
  id: string;
  brand_name: string;
  domain: string;
  url: string;
  title: string;
  status: OutreachStatus;
  notes: string;
  citation_count: number;
  last_scan_id: string;
  updated_at: string;
  source: OutreachSource;
}

export interface BrandTrendPoint {
  scan_id: string;
  created_at: string;
  url: string;
  overall_score: number;
  readiness_score: number;
  visibility_score: number | null;
  mention_rate_pct: number;
  mode: string;
}

export type ActionCategory = ScoreComponent["category"];
export type FixKey =
  | "robots_txt_snippet"
  | "llms_txt"
  | "json_ld_organization"
  | "json_ld_product_or_app"
  | "json_ld_faq"
  | "answer_first_rewrites";

export interface ActionItem {
  category: ActionCategory;
  title: string;
  why: string;
  steps: string[];
  effort: string;
  readiness_points: number;
  overall_points: number;
  fix_keys: FixKey[];
  earned_at_scan: number;
  max_points: number;
  done: boolean;
  verified: ScoreComponent | null;
  verified_at: string | null;
  status: "todo" | "done" | "improved" | "verified";
}

export interface ActionPlan {
  scan_id: string;
  can_verify: boolean;
  readiness_score: number;
  verified_readiness_score: number;
  estimated_overall_score: number;
  overall_score: number;
  items: ActionItem[];
}

export interface VerifyResponse {
  plan: ActionPlan;
  results: Array<{ category: ActionCategory; before: number; after: ScoreComponent }>;
  fetch_error: string | null;
  checked_at: string;
}

export type PlanTier = "free" | "starter" | "growth" | "agency";

export interface UserProfile {
  subscription_open?: boolean;
  id: string;
  email: string;
  name: string;
  plan_tier: PlanTier;
  scans_used_this_month: number;
  monthly_scan_quota: number;
  probes_used_this_month?: number;
  monthly_probe_quota?: number;
  scheduled_brands?: number;
  max_brands?: number;
  /** First day of next UTC month (ISO date), when monthly counts reset. */
  usage_resets_at?: string;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: UserProfile;
}

export interface BillingPlan {
  billing_ready?: boolean;
  tier: PlanTier;
  monthly_price_usd: number;
  annual_price_usd: number;
  max_brands: number;
  max_prompts_per_scan: number;
  monthly_scan_quota: number;
  monthly_probe_quota: number;
  allowed_engines: EngineName[];
  allow_js_diff: boolean;
  allow_pdf_export: boolean;
  allow_outreach: boolean;
  allow_byok: boolean;
}

export interface QuickAuditResponse {
  page_checks?: PageCheck[];
  url: string;
  final_url: string;
  readiness_score: number;
  score_breakdown: ScoreComponent[];
  bots: Array<{ name: string; allowed: boolean; purpose?: "search" | "training" }>;
  has_llms_txt: boolean;
  jsonld_types: string[];
  price_visible_in_html: boolean;
  title: string;
  h1: string;
  top_issues: Array<{ code?: string; label: string; severity: "bad" | "warn"; points_lost: number }>;
}
