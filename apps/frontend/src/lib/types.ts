/** Ciclo de vida de la Empresa (ADR-0016). */
export type CompanyStatus = "trial" | "active" | "grace" | "suspended" | "terminated";

export type UserRole = "superadmin" | "company_admin" | "admin" | "manager" | "collaborator";
export type CareerLevel = "L1" | "L2" | "L3" | "L4a" | "L4b";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  org_id: string;
  career_level: CareerLevel | null;
  job_title?: string | null;
  /** Reportes directos del usuario (para ocultar "Mi equipo" si es 0). */
  reports_count?: number;
  /** Tour de features post-primer-login (Release TASK 6). false = mostrar el tour. */
  has_seen_onboarding?: boolean;
  /** Lo provee el backend cuando el motor de assessment exista (B2-02/B2-03).
   * Si viene `false`, el SessionGate manda al onboarding. `undefined` = no
   * forzar (usuarios actuales no se ven afectados). */
  has_completed_onboarding?: boolean;
  /** Distinto de `has_completed_onboarding` (ese es sobre el assessment
   * inicial): esto es sobre CONTENIDO — true = todavía no recibió ninguna
   * asignación de su organización/empresa y solo puede ver la dimensión
   * Onboarding ("ON"). El SessionGate manda a /onboarding/modulos mientras
   * sea true. Se recomputa en cada /me, no es un flag persistente. */
  content_restricted_to_onboarding?: boolean;
  /** Consentimiento granular (TASK 5 v2). `null` = pendiente → el SessionGate
   * manda a /consentimiento antes del onboarding. `undefined` = aún no cargado. */
  consent_manager?: boolean | null;
  consent_hr?: boolean | null;
  /** Estado de acceso de la Empresa (ADR-0016, de /auth/me). Ya es el estado
   * EFECTIVO: una gracia vencida llega como "suspended". `undefined` = aún no cargado. */
  company_status?: CompanyStatus;
  /** Fin de la gracia (ISO) cuando `company_status === "grace"`. */
  grace_ends_at?: string | null;
}

/** /api/v1/auth/me = User + org_name. */
export interface Me extends User {
  org_name: string;
}

/** Lo que las API routes de Next devuelven al cliente (sin refresh token). */
export interface AuthResult {
  user: User;
  accessToken: string;
}

export interface InviteInfo {
  email: string;
  role: UserRole;
  org_name: string;
  status: "pending" | "accepted" | "revoked" | "expired";
}

export interface Org {
  // CE-06: billing/tier/licencias viven en Company; la org es solo operativa.
  id: string;
  name: string;
  slug: string;
  country: string | null;
  is_active: boolean;
  created_at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  career_level: CareerLevel | null;
  is_active: boolean;
  /** Pre-provisioning: cuenta ya configurada, la persona aún no aceptó la invitación. */
  is_invited: boolean;
  last_login_at: string | null;
  last_active_at: string | null;
  manager_id: string | null;
  created_at: string;
}

export interface PaginatedUsers {
  items: AdminUser[];
  total: number;
  page: number;
  page_size: number;
}

export interface Invitation {
  id: string;
  email: string;
  role: UserRole;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

// ─────────────── Catálogo PMM (career paths) ───────────────

export interface CareerPath {
  id: string;
  code: "P1" | "P2" | "P3" | "P4" | "P5" | "P6";
  name: string;
  description: string | null;
  order_index: number;
}

// ─────────────── Manager & RRHH (B4-B) ───────────────
// career_level se tipa string|null (el enum de usuario ahora incluye L1..L6).

type DimensionCodeKey = "P1" | "P2" | "P3" | "P4" | "P5" | "P6";

export interface Enrollment {
  id: string;
  user_id: string;
  career_path_id: string;
  career_path_code: DimensionCodeKey;
  career_path_name: string;
  assigned_by_user_id: string | null;
  assigned_by_name: string | null;
  source: "manual" | "auto";
  is_active: boolean;
  enrolled_at: string;
  completed_at: string | null;
}

export interface TeamMember {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  career_level: string | null;
  job_title: string | null;
  last_active_at: string | null;
  is_inactive: boolean;
  courses_in_progress: number;
  courses_completed: number;
  total_watch_minutes: number;
  active_enrollments: number;
  /** Módulos asignados (ModuleAssignment) vencidos / por vencer, sin completar. */
  assignments_overdue: number;
  assignments_due_soon: number;
  next_assignment_due_at: string | null;
  badges_unlocked_count: number;
  /** Career-path (P1..P6) de su actividad más reciente; null = sin actividad. */
  current_focus_dimension: string | null;
  /** Notificación para el manager: completó el 100% del contenido asignado
   * (módulos sueltos + su ruta custom resuelta). No depende del feedback del
   * manager ni del assessment. */
  completed_assigned_content: boolean;
}

export interface TeamResponse {
  items: TeamMember[];
  total: number;
  inactive_count: number;
}

export interface CourseProgressDetail {
  course_slug: string;
  course_title: string;
  career_level: string;
  competency_code: string | null;
  watch_pct: number;
  is_completed: boolean;
  last_played_at: string;
}

export interface TeamMemberDimensionState {
  state?: string;
  state_label?: string;
  source?: ResultSource;
  suggested_next_step?: string | null;
  recaida_detected?: boolean;
}

export interface TeamMemberDetail extends TeamMember {
  enrollments: Enrollment[];
  courses_in_progress_list: CourseProgressDetail[];
  courses_completed_list: CourseProgressDetail[];
  // Estados del assessment por dimensión (manager ve estados, NO respuestas).
  assessment_states: Record<string, TeamMemberDimensionState>;
}

export interface DimensionMetric {
  completion_rate: number;
  active_users: number;
  total_courses_started: number;
}

export interface TopPerformer {
  user_id: string;
  full_name: string;
  courses_completed: number;
}

export interface OrgBreakdown {
  org_id: string;
  org_name: string;
  total_users: number;
  active_users: number;
  adoption_rate: number;
  /** Módulos asignados vs completados de la organización. */
  assigned_total: number;
  assigned_completed: number;
  /** null = sin módulos asignados. */
  assigned_completion_rate: number | null;
  inactive_users: number;
}

export interface OrgMetrics {
  total_licenses: number;
  active_licenses: number;
  adoption_rate: number;
  avg_watch_minutes_per_user: number;
  total_courses_completed: number;
  completion_rate_global: number;
  by_dimension: Record<DimensionCodeKey, DimensionMetric>;
  by_career_level: Record<string, number>;
  top_performers: TopPerformer[];
  inactive_users_count: number;
  inactivity: InactivityBuckets;
  by_org: OrgBreakdown[];
  // Dashboard v2
  assigned_total: number;
  assigned_completed: number;
  /** null = no hay módulos asignados en el alcance. */
  assigned_completion_rate: number | null;
  /** Misma métrica en los 21 días previos (null = sin base de comparación). */
  previous: PreviousPeriod | null;
  licenses: LicenseUsage | null;
}

export interface PreviousPeriod {
  adoption_rate: number;
  active_users: number;
  inactive_users_count: number;
}

export interface LicenseOrgUsage {
  org_id: string;
  org_name: string;
  quota: number;
  used: number;
}

export interface LicenseUsage {
  scope: "company" | "org";
  /** 0 = sin cupo definido. */
  total: number;
  used: number;
  pending_invites: number;
  by_org: LicenseOrgUsage[];
}

// ─────────────── Insights RRHH v2 (GET /admin/org/insights) ───────────────

export interface AssignmentOrgCompliance {
  org_id: string;
  org_name: string;
  total: number;
  completed: number;
  overdue: number;
  due_soon: number;
  open: number;
}

export interface AssignmentCompliance {
  total: number;
  completed: number;
  overdue: number;
  due_soon: number;
  open: number;
  users_with_overdue: number;
  /** Una entrada por organización del alcance. */
  by_org: AssignmentOrgCompliance[];
}

export interface AccountProgress {
  user_id: string;
  full_name: string;
  email: string;
  org_id: string;
  org_name: string;
  manager_id: string | null;
  manager_name: string | null;
  /** null = nunca ingresó. */
  last_login_at: string | null;
  /** Sin actividad en más de 21 días (o nunca). */
  is_inactive: boolean;
  /** Total de módulos completados (mismo número que ve el colaborador en su perfil). */
  modules_completed: number;
  modules_assigned: number;
  /** De los asignados, cuántos completó. */
  modules_assigned_completed: number;
}

export interface AssessmentStateCount {
  state_label: string;
  count: number;
}

export interface DimensionAssessment {
  code: AssessmentDimensionCode;
  n: number;
  suppressed: boolean;
  states: AssessmentStateCount[];
}

export interface AssessmentOverview {
  total_users: number;
  with_results: number;
  min_group: number;
  dimensions: DimensionAssessment[];
}

export interface ManagerEngagementRow {
  user_id: string;
  full_name: string;
  org_id: string;
  org_name: string;
  /** Reportes directos con licencia, de cualquier rol. */
  team_size: number;
  /** Reportes con actividad en la ventana (mismo conjunto que `team_size`). */
  team_active: number;
  /** Reportes distintos cuyo avance consultó el manager en la ventana. */
  reviewed_members: number;
  /** Módulos que asignó en la ventana. */
  assignments_made: number;
  last_login_at: string | null;
  status: "engaged" | "no_follow_up" | "no_team";
}

export interface ManagerEngagement {
  window_days: number;
  managers_with_team: number;
  engaged: number;
  /** null = ningún manager con equipo. */
  engagement_rate: number | null;
  managers: ManagerEngagementRow[];
}

export interface OrgInsights {
  assignments: AssignmentCompliance;
  accounts: AccountProgress[];
  assessment: AssessmentOverview;
  managers: ManagerEngagement;
}

// ─────────────── Home colaborador (B3-04) ───────────────

export interface HomeNextStep {
  course_id: string;
  course_slug: string;
  course_title: string;
  dimension_code: DimensionCodeKey;
  career_level: string;
  duration_seconds: number;
  watch_pct: number;
  last_played_at: string;
}

export interface HomeRecentActivity {
  course_id: string;
  course_slug: string;
  course_title: string;
  dimension_code: DimensionCodeKey;
  is_completed: boolean;
  last_played_at: string;
  completed_at: string | null;
}

export interface HomeStats {
  courses_in_progress: number;
  courses_completed: number;
  total_watch_minutes: number;
  month_watch_minutes: number;
  streak_days: number;
}

export interface HomeDashboard {
  next_step: HomeNextStep | null;
  active_enrollments: Enrollment[];
  recent_activity: HomeRecentActivity[];
  stats: HomeStats;
}

// ─────────────── Widgets dashboard v1 (B4-E) ───────────────

export interface StreakDay {
  date: string;
  minutes: number;
  has_activity: boolean;
}

export interface WeeklyMinutesBar {
  week_start: string;
  minutes: number;
}

export interface MeWidgets {
  streak: StreakDay[];
  weekly_minutes: WeeklyMinutesBar[];
}

export interface TeamActivityCell {
  user_id: string;
  user_full_name: string;
  date: string;
  minutes: number;
}

export interface InactivityBuckets {
  active_7d: number;
  d8_21: number;
  d22_30: number;
  gt_30: number;
  never_active: number;
}

export interface TeamOrgComparison {
  team_size: number;
  org_size: number;
  team_adoption: number;
  org_adoption: number;
  team_avg_completed: number;
  org_avg_completed: number;
}

/** Fila del ranking "Actividad del equipo" — ordenado por módulos completados. */
export interface TeamPerformer {
  user_id: string;
  full_name: string;
  courses_completed: number;
  /** Días DISTINTOS con actividad en la ventana de 30 días (no es racha). */
  days_active: number;
}

export interface ManagerWidgets {
  team_activity: TeamActivityCell[];
  inactivity_buckets: InactivityBuckets;
  comparison: TeamOrgComparison | null;
  top_performers: TeamPerformer[];
}

export interface AdoptionMonthPoint {
  month: string;
  active_users: number;
  /** Usuarios existentes a fin de ese mes (denominador del %). */
  total_users: number;
}

export interface OnboardingFunnel {
  invited: number;
  accepted: number;
  first_login: number;
  first_course: number;
  first_completion: number;
}

export interface MonthlyWatchPoint {
  month: string;
  /** Bloques completados (nombre de wire histórico). */
  minutes: number;
  per_active_user: number;
}

export interface OrgWidgets {
  adoption_curve: AdoptionMonthPoint[];
  onboarding_funnel: OnboardingFunnel;
  monthly_watch: MonthlyWatchPoint[];
}

export type TeamSort = "name" | "last_active" | "completion";

export interface TeamFilters {
  page?: number;
  page_size?: number;
  sort?: TeamSort;
  inactive_only?: boolean;
}

// ─────────────── Assessment engine (B2-02/B2-03) ───────────────

export type AssessmentDimensionCode = "P1" | "P2" | "P3" | "P4" | "P5" | "P6A" | "P6B";
export type SessionKind = "onboarding_short" | "dimension_detail";
export type ResultSource = "preliminary" | "confirmed";
export type AssessmentResponseType =
  | "likert_1_5"
  | "likert_1_7"
  | "likert_0_4"
  | "multiple_choice";

export interface AssessmentItemOption {
  id: string;
  order_index: number;
  label: string;
  value: number;
}

export interface AssessmentItem {
  id: string;
  item_code: string;
  dimension_code: AssessmentDimensionCode;
  sub_scale: string | null;
  sub_domain: string | null;
  response_type: AssessmentResponseType;
  scale_min: number | null;
  scale_max: number | null;
  prompt: string;
  order_index: number;
  options: AssessmentItemOption[] | null;
}

export interface AssessmentSession {
  id: string;
  kind: SessionKind;
  target_dimension: AssessmentDimensionCode | null;
  status: "in_progress" | "completed" | "expired" | "abandoned";
  started_at: string;
  expires_at: string;
  completed_at: string | null;
  next_item: AssessmentItem | null;
  total_items: number;
  answered_items: number;
}

export interface DimensionResult {
  dimension_code: AssessmentDimensionCode;
  source: ResultSource;
  state_code: string;
  state_label: string;
  sub_scores: Record<string, unknown>;
  requires_user_confirmation: boolean;
  user_confirmed_at: string | null;
  recaida_detected: boolean;
  suggested_next_step: string | null;
  derived_at: string;
  next_retake_eligible_at: string;
}

export interface FinalizeResult {
  session_id: string;
  results: DimensionResult[];
}

// ─────────────── Learning Units / Módulos (Fase 1, B-02) ───────────────
// Espejo de apps/backend/src/hg/modules/learning_units/schemas.py — solo el
// lado consumer (feed/detail/attempts/submit). El CMS admin es Fase 2.

export interface CitationOut {
  text: string;
  source: string;
  year: number;
  doi_or_url: string;
  tier: "meta_analysis" | "rct" | "observational" | "expert_opinion";
}

interface BlockBase {
  id: string;
  position: number;
  required: boolean;
}

/** Capa visual opcional del mentor (Sprint UI Identidad · TASK 12). */
export interface Chapter {
  start_sec: number;
  label: string;
}
export interface HeroStat {
  value: string;
  label: string;
  source: string | null;
}
export interface ChecklistItem {
  title: string;
  detail: string | null;
}
export type NarrativeTone = "active" | "contemplative" | "analytical" | "warm";

// Tags de presentación por bloque (plantillas sociales). Espejo de
// `BlockPresentation` del backend; todo opcional — sin tags el bloque se ve como
// siempre (backward compat).
export type TemplateKind =
  | "editorial"
  | "stat"
  | "quote"
  | "tip"
  | "steps"
  | "interactive"
  | "video"
  | "announce"
  | "data"
  | "contrast"
  | "recap"
  | "model";
export type PresentationFormat = "story" | "feed" | "wide" | "portrait" | "li-infographic";
export type PresentationTone = "cream" | "green" | "charcoal" | "dimension";
export type PresentationAccent = "auto" | "green" | "amber" | "orange";
export type PresentationMotif = "mosaic" | "pencil" | "quote" | "none";
export type EmphasisLevel = "calm" | "bold";
export interface BlockPresentation {
  template?: TemplateKind | null;
  format?: PresentationFormat | null;
  tone?: PresentationTone | null;
  accent?: PresentationAccent | null;
  motif?: PresentationMotif | null;
  emphasis_level?: EmphasisLevel | null;
  pull_quote?: { text: string; attribution?: string | null } | null;
  cta?: { label: string; href?: string | null } | null;
  // W3-06 · contrast (≤ 30 / ≤ 160), recap (2–4 de ≤ 24, `emphasis` = índice) y
  // model (≤ 40, ≤ 400, 0–4 marcas). Sin los campos que pide, la plantilla cae a Editorial.
  left_label?: string | null;
  left?: string | null;
  right_label?: string | null;
  right?: string | null;
  items?: string[] | null;
  emphasis?: number | null;
  speaker?: string | null;
  text?: string | null;
  marks?: string[] | null;
}

export interface VideoBlock extends BlockBase {
  block_type: "video_intro" | "video_teaching" | "video_closing";
  video_url: string;
  poster_url: string | null;
  duration_seconds: number;
  subtitle_url: string | null;
  transcript_text: string | null;
  eyebrow_label: string | null;
  chapters: Chapter[] | null;
}

export interface TextBlock extends BlockBase {
  block_type: "text_context" | "text_evidence" | "text_solution" | "text_reflection";
  variant: "context" | "evidence" | "solution" | "reflection";
  eyebrow: string;
  body: string;
  citation: CitationOut | null;
  applies_to: string[] | null;
  requires_evidence_block_id: string | null;
  hero_stat: HeroStat | null;
  checklist_items: ChecklistItem[] | null;
  /** Tags de presentación (plantillas sociales). Ausente/null = look clásico. */
  presentation?: BlockPresentation | null;
}

export interface QuizOptionOut {
  id: string;
  position: number;
  text: string;
}

interface QuizQuestionBase {
  id: string;
  position: number;
  prompt: string;
}

export interface QuizQuestionSingleChoice extends QuizQuestionBase {
  question_type: "single_choice";
  options: QuizOptionOut[];
}

export interface QuizQuestionMultipleChoice extends QuizQuestionBase {
  question_type: "multiple_choice";
  options: QuizOptionOut[];
  scoring: "all_or_nothing" | "partial";
}

export interface QuizQuestionTrueFalse extends QuizQuestionBase {
  question_type: "true_false";
  // correct_answer NO se expone acá — solo en el feedback post-submit.
}

export interface OrderingItemOut {
  id: string;
  text: string;
}

export interface QuizQuestionOrdering extends QuizQuestionBase {
  question_type: "ordering";
  items: OrderingItemOut[]; // shuffled por el backend, sin correct_position
}

export interface MatchingItemOut {
  /** No siempre es un UUID válido: los distractors llevan sufijo -L/-R
   * (ver router.py::_build_matching_items) para que nunca puedan enviarse
   * como un par real al submit — QuizMatching.tsx debe filtrarlos. */
  id: string;
  text: string;
}

export interface QuizQuestionMatching extends QuizQuestionBase {
  question_type: "matching";
  left_items: MatchingItemOut[];
  right_items: MatchingItemOut[];
}

export interface QuizQuestionFillBlank extends QuizQuestionBase {
  question_type: "fill_blank";
  blanks_count: number;
}

export type QuizQuestion =
  | QuizQuestionSingleChoice
  | QuizQuestionMultipleChoice
  | QuizQuestionTrueFalse
  | QuizQuestionOrdering
  | QuizQuestionMatching
  | QuizQuestionFillBlank;

export interface QuizBlock extends BlockBase {
  block_type: "quiz_recall";
  eyebrow: string;
  questions: QuizQuestion[];
}

export interface ReflectionBlock extends BlockBase {
  block_type: "reflection_write";
  eyebrow: string;
  prompt: string;
  min_chars: number;
  max_chars: number;
  example: string | null;
}

// ─────────────── Dinámicas (ADR-0019) ───────────────
// Espejo de `learning_units/interactive.py`: una `config` por tipo.

interface DynamicConfigBase {
  eyebrow?: string;
}

export type BreathPattern = "box" | "double_sigh" | "slow";
export type RespiroConfig = DynamicConfigBase &
  (
    | { kind: "breath"; pattern: BreathPattern; cycles: number }
    | { kind: "contemplation"; question: string; seconds: number; audio_url?: string }
    | { kind: "grounding"; steps: string[] }
    | { kind: "rehearsal"; steps: { title: string; prompt: string }[] }
  );

/** `answer` es el índice del grupo correcto. */
export interface SortCard {
  text: string;
  answer: number;
  explanation: string;
}
export interface SortCardsConfig extends DynamicConfigBase {
  labels: string[];
  cards: SortCard[];
}

interface GameConfigBase extends DynamicConfigBase {
  title: string;
  timed: boolean;
}
export type SortGameConfig = GameConfigBase & { mechanic: "sort"; categories: string[]; cards: SortCard[] };
export interface AssociateRound {
  clues: string[];
  answer: string;
  accept_variants: string[];
  hint?: string;
}
export interface AssociatePair {
  left: string;
  right: string;
}
export type BridgeGameConfig = GameConfigBase & { mechanic: "associate"; rounds: AssociateRound[] };
export type PairsGameConfig = GameConfigBase & { mechanic: "associate"; pairs: AssociatePair[] };
export type AllocateGameConfig = GameConfigBase & {
  mechanic: "allocate";
  total: number;
  options: string[];
  reference: { values: number[]; source: string };
};
export type GameConfig = SortGameConfig | BridgeGameConfig | PairsGameConfig | AllocateGameConfig;

export interface DialogueConfig extends DynamicConfigBase {
  character: string;
  turns: { line: string; replies: { text: string; reaction: string; note: string }[] }[];
}
export interface ReframeConfig extends DynamicConfigBase {
  sentence: string;
  flagged_words: string[];
  tags: string[];
  example?: string;
}
export interface TeachBackConfig extends DynamicConfigBase {
  prompt: string;
  max_chars: number;
  key_ideas: string[];
  model_answer: string;
}

export interface CommitmentConfig extends DynamicConfigBase {
  if_options: string[];
  then_options: string[];
  allow_custom: boolean;
}
export interface PredictRevealConfig extends DynamicConfigBase {
  question: string;
  value: number;
  explanation: string;
  citation: CitationOut;
}
export interface ScenarioConfig extends DynamicConfigBase {
  situation: string;
  character?: string;
  options: { text: string; consequence: string }[];
}
export interface PerspectiveConfig extends DynamicConfigBase {
  message: string;
  from: string;
  emotions: string[];
  max_pick: number;
  lesson: string;
}
export interface SpectrumConfig extends DynamicConfigBase {
  question: string;
  left: string;
  right: string;
  note?: string;
}

export type DynamicBlockType =
  | "commitment"
  | "predict_reveal"
  | "scenario"
  | "sort_cards"
  | "reframe"
  | "dialogue"
  | "perspective"
  | "spectrum"
  | "teach_back"
  | "respiro"
  | "game";

export interface InteractiveBlock extends BlockBase {
  block_type: DynamicBlockType;
  /** Ya validada por el backend; `null` si lo guardado no es válido. */
  config: object | null;
}

export type InteractivePayload = Record<string, unknown>;

export interface InteractiveSubmitOut {
  payload: InteractivePayload;
  block_completed: boolean;
}

/** Última respuesta propia a una dinámica. */
export interface InteractiveLast {
  payload: InteractivePayload;
  answered_at: string;
}

export type Block = VideoBlock | TextBlock | QuizBlock | ReflectionBlock | InteractiveBlock;

export interface LearningUnitDetail {
  id: string;
  slug: string;
  title: string;
  dimension_code: string;
  pillar_code: string | null;
  unit_number: number | null;
  competency_code: string | null;
  level_code: string;
  mentor_id: string | null;
  published_at: string | null;
  estimated_duration_seconds: number | null;
  narrative_tone: NarrativeTone | null;
  keywords: string[] | null;
  /** Despedida de Hugie (UR-05): admite `{nombre}` y un acento `==…==`. */
  closing_message?: string | null;
  /** Fragmento literal de `title` que va en color de acento. */
  title_emphasis?: string | null;
  blocks: Block[];
}

// ─── Feedback de contenido (UR-05). Anónimo: sin org ni persona. ───

/** Estado completo de la respuesta: `null` = sin elegir. */
export interface ContentFeedbackIn {
  understood: boolean | null;
  useful: boolean | null;
  comment: string | null;
}

export interface ContentFeedbackOut extends ContentFeedbackIn {
  updated_at: string;
}

export interface ContentFeedbackSummaryItem {
  unit_id: string;
  slug: string;
  title: string;
  dimension_code: string;
  level_code: string;
  pillar_code: string | null;
  unit_number: number | null;
  responses: number;
  understood_yes: number;
  understood_no: number;
  useful_yes: number;
  useful_no: number;
  comments: { text: string; date: string }[];
}

export type LearningUnitAttemptStatus = "not_started" | "in_progress" | "completed";

export interface LearningUnitFeedItem {
  id: string;
  slug: string;
  title: string;
  dimension_code: string;
  pillar_code: string | null;
  unit_number: number | null;
  level_code: string;
  estimated_duration_seconds: number | null;
  blocks_count: number;
  attempt_status: LearningUnitAttemptStatus;
  poster_url: string | null;
  video_url: string | null;
  /** Skills de la unit (columna `keywords`) — fuente del toggle Dimensión/Skill. */
  keywords: string[] | null;
  /** Orden estricto: todavía no se puede abrir (ver `lock_reason`). */
  locked?: boolean;
  lock_reason?: LockReason | null;
}

/** Por qué una unit está bloqueada: `order` = falta completar una anterior de tu
 * nivel; `level` = es de un nivel superior al tuyo (sube al reevaluarte);
 * `scope` = dimensión fuera de tu ruta (inscripciones). */
export type LockReason = "order" | "level" | "scope";

export interface LearningUnitFeed {
  hero: LearningUnitFeedItem | null;
  next: LearningUnitFeedItem[];
}

export interface BlockProgressOut {
  unit_block_id: string;
  status: "started" | "completed";
  submitted_at: string | null;
}

export interface LearningUnitAttempt {
  id: string;
  unit_id: string;
  started_at: string | null;
  completed_at: string | null;
  block_progress: BlockProgressOut[];
}

// ─── Quiz submit (discriminado por question_type, un shape por tipo) ───

export interface QuizSubmitSingleChoice {
  question_id: string;
  question_type: "single_choice";
  selected_option_ids: string[];
}

export interface QuizSubmitMultipleChoice {
  question_id: string;
  question_type: "multiple_choice";
  selected_option_ids: string[];
}

export interface QuizSubmitTrueFalse {
  question_id: string;
  question_type: "true_false";
  boolean_answer: boolean;
}

export interface QuizSubmitOrdering {
  question_id: string;
  question_type: "ordering";
  ordering: string[];
}

export interface QuizSubmitMatching {
  question_id: string;
  question_type: "matching";
  /** Tuplas [left_id, right_id] — SOLO ids de pares reales (UUID puro), los
   * distractors (id con sufijo -L/-R) nunca deben incluirse acá. */
  matching: [string, string][];
}

export interface QuizSubmitFillBlank {
  question_id: string;
  question_type: "fill_blank";
  fill_blank_answers: string[];
}

export type QuizSubmitPayload =
  | QuizSubmitSingleChoice
  | QuizSubmitMultipleChoice
  | QuizSubmitTrueFalse
  | QuizSubmitOrdering
  | QuizSubmitMatching
  | QuizSubmitFillBlank;

export interface QuizSubmitResult {
  question_id: string;
  is_correct: boolean;
  explanation: string | null;
  correct_answer: Record<string, unknown> | null;
}

export interface QuizSubmitResponse {
  results: QuizSubmitResult[];
  block_completed: boolean;
}

// ─────────────── Eventos de comunidad (Sprint Tarde · TASK 5) ───────────────

export type CommunityEventType =
  | "live_webinar"
  | "recorded_webinar"
  | "masterclass_live"
  | "masterclass_replay"
  | "material";

export interface CommunityEvent {
  id: string;
  type: CommunityEventType;
  title: string;
  slug: string;
  description: string | null;
  hero_image_url: string | null;
  cta_url: string | null;
  cta_label: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_featured: boolean;
  sort_order: number;
}

export interface CommunityEventInput {
  type: CommunityEventType;
  title: string;
  description?: string | null;
  hero_image_url?: string | null;
  cta_url?: string | null;
  cta_label?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  is_featured?: boolean;
  sort_order?: number;
  is_active?: boolean;
}

// ─────────────── Métricas por usuario · fuente única (Release TASK 2) ───────────────

export interface AssessmentStateSnapshot {
  state: string;
  state_label: string;
  source: string;
}

export interface UserMetrics {
  courses_completed: number;
  courses_in_progress: number;
  total_watch_minutes: number;
  last_assessment_date: string | null;
  badges_unlocked_count: number;
  /** {dimension_code: {state, state_label, source}} — derivado de DimensionResult. */
  assessment_states: Record<string, AssessmentStateSnapshot>;
}

// ─────────────── Radar histórico (Sprint Tarde · TASK 6.3) ───────────────

export interface RadarSnapshotItem {
  dimension_code: string;
  state_code: string;
  derived_at: string;
}

export interface RadarHistory {
  current: RadarSnapshotItem[];
  previous: RadarSnapshotItem[] | null;
  previous_date: string | null;
}

// ─────────────── Badges / Logros (Sprint Tarde · TASK 4) ───────────────

/** Badge del catálogo + estado de desbloqueo del usuario. */
export interface MyBadge {
  code: string;
  name: string;
  description: string;
  /** Ruta del ícono en /public (ej. "/icons/hex-star-128.png"). */
  icon_url: string;
  /** Cómo se desbloquea (para el modal de detalle). */
  unlock_hint: string;
  unlocked: boolean;
  unlocked_at: string | null;
}

/** Evento de "Tu historia" (GET /me/timeline). */
export interface TimelineEvent {
  kind: "diagnostic" | "dimension_started" | "unit_completed" | "badge";
  key: string;
  at: string;
  title: string;
  subtitle: string | null;
  dimension_code: string | null;
  career_path_code: string | null;
  icon_url: string | null;
}

export interface ModuleAssignment {
  id: string;
  user_id: string;
  learning_unit_id: string;
  unit_slug: string;
  unit_title: string;
  /** Todo lo asignable es CP — se usa para agrupar "Paths asignados" por pilar. */
  pillar_code: string | null;
  status: string;
  note: string | null;
  due_date: string | null;
  assigned_at: string;
  assigned_by_user_id: string | null;
  assigned_by_name: string | null;
}

// ─────────────────────────── Feedback del manager (FASE 1.2) ───────────────────────────

export interface BehaviorOut {
  behavior_id: string;
  text: string;
  order_index: number;
  rating: number | null; // 1 sin_demostrar, 2 en_progreso, 3 demostrando
  updated_at: string | null;
  evaluated_by_name: string | null;
}

export interface PillarBehaviors {
  pillar_code: string;
  pillar_name: string;
  is_current: boolean;
  behaviors: BehaviorOut[];
  /** Tips curados (2-4) para que el manager acompañe el pilar. */
  coaching_tips: string[];
}

export interface BehaviorMatrix {
  dimension_code: string;
  dimension_name: string;
  current_pillar_code: string | null;
  pillars: PillarBehaviors[];
  /** Promedio 0-100 de lo calificado — informativo, ya no pondera el score. */
  manager_pct: number | null;
  /** Gate real: true cuando TODOS los comportamientos activos están en
   * "Demostrando" — condición (junto al completion) para el badge de nivel. */
  manager_approved: boolean;
}

/** Feedback de texto libre del manager sobre un pilar. A diferencia de las
 * notas por comportamiento (privadas), el colaborador lo ve en Mi Ruta. */
export interface PillarFeedback {
  pillar_code: string;
  dimension_code: string;
  text: string;
  updated_at: string;
  manager_name: string | null;
}

/** Tip del Plan de Acción: coaching del pilar (el que guía al manager) o idea
 * de un módulo del pilar. */
export interface PillarTip {
  text: string;
  source: "coaching" | "module";
  unit_id: string | null;
  unit_slug: string | null;
  unit_title: string | null;
  block_id: string | null;
}

/** Tips del pilar en curso de UNA dimensión (`GET /me/pillar-tips`). */
export interface DimensionPillarTips {
  dimension_code: string;
  career_path_code: string | null;
  pillar_code: string;
  pillar_name: string;
  tips: PillarTip[];
}

// ─────────────────────────── Rutas customizables (FASE 2.2/2.3) ───────────────────────────

export type CustomPathScope = "company" | "org";

export interface CustomPathItem {
  id: string;
  learning_unit_id: string;
  unit_slug: string;
  unit_title: string;
  order_index: number;
  is_required: boolean;
}

export interface CustomPath {
  id: string;
  name: string;
  description: string | null;
  scope: CustomPathScope;
  company_id: string;
  org_id: string | null;
  org_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  items: CustomPathItem[];
  assigned_member_count: number;
}

export interface ResolvedCustomPath {
  custom_path_id: string | null;
  custom_path_name: string | null;
}

/** Ruta personalizada asignada directamente a un colaborador puntual — ver
 * "Asignar nuevo path" en team/[id]. */
export interface UserCustomPath {
  id: string;
  name: string;
  description: string | null;
}

export interface MyBehaviorEvaluation {
  behavior_id: string;
  dimension_code: string;
  pillar_code: string;
  text: string;
  rating: number;
  updated_at: string;
}

// ─────────────────────────── Onboarding ("capa 0") ───────────────────────────

export interface OnboardingUnit {
  unit_id: string;
  slug: string;
  title: string;
  estimated_minutes: number | null;
  completed: boolean;
}

export interface OnboardingStatus {
  is_restricted: boolean;
  units: OnboardingUnit[];
  completed_count: number;
  total_count: number;
  all_completed: boolean;
}

export interface OrgModule {
  learning_unit_id: string;
  unit_slug: string;
  unit_title: string;
  pillar_code: string | null;
  due_date: string | null;
  note: string | null;
  assigned_at: string;
}

export interface AssignableUnit {
  id: string;
  slug: string;
  title: string;
  dimension_code: string;
  level_code: string;
  pillar_code: string | null;
  /** Skills de la unit (columna `keywords`) — fuente del filtro por Skill. */
  keywords: string[] | null;
}

export interface PathStep {
  unit_id: string;
  slug: string;
  title: string;
  dimension_code: string;
  career_path_code: string;
  level_code: string;
  pillar_code: string | null;
  estimated_minutes: number | null;
  /** El `next_step` nunca viene bloqueado; los `upcoming` pueden estarlo. */
  locked?: boolean;
  lock_reason?: LockReason | null;
  /** Con `pillar_code` arma la ruta canónica (`unitCanonicalPath`); null → cae al slug. */
  unit_number?: number | null;
}

export interface PathDimensionProgress {
  career_path_code: string;
  name: string;
  completed: number;
  total: number;
}

/** Hito de la ruta: dónde se cierra un área o un nivel, y qué insignia da. */
export interface PathMilestone {
  kind: "area" | "level";
  /** Unit de `next_step`/`upcoming` tras la cual se intercala el hito. */
  after_unit_id: string;
  title: string;
  dimension_code: string;
  career_path_code: string;
  pillar_code: string | null;
  level_code: string | null;
  badge_code: string;
  badge_name: string;
  badge_icon_url: string;
  /** Cuántas unidades faltan para llegar. */
  units_remaining: number;
  /** Los badges de nivel también dependen de la evaluación, no solo del contenido. */
  requires_assessment: boolean;
  /** Posición 0-based en la secuencia COMPLETA del nivel — usar esto para
   * ubicar el hito en la barra de progreso (no depende de cuántos pasos
   * traiga `upcoming`; `after_unit_id` sí, y solo sirve para intercalarlo en
   * la lista de próximos pasos cuando esa unit está entre las visibles). */
  sequence_position: number;
}

export interface MyPath {
  current_level: string | null;
  next_step: PathStep | null;
  upcoming: PathStep[];
  completed_this_level: number;
  total_this_level: number;
  dimensions_progress: PathDimensionProgress[];
  milestones: PathMilestone[];
}

export interface SavedTip {
  id: string;
  tip_text: string;
  source: string;
  learning_unit_id: string | null;
  unit_slug: string | null;
  unit_title: string | null;
  block_id: string | null;
  dimension_code: string | null;
  is_completed: boolean;
  completed_at: string | null;
  order_index: number;
  saved_at: string;
}

export type PerspectiveContentType = "blog" | "article" | "business_case" | "whitepaper";

export interface PerspectiveSummary {
  id: string;
  slug: string;
  content_type: PerspectiveContentType;
  title: string;
  subtitle: string | null;
  cover_image_url: string | null;
  dimension_code: string | null;
  author_name: string | null;
  tags: string[];
  published_at: string | null;
  read_minutes_estimated: number | null;
}

export interface PerspectiveMetric {
  label?: string;
  value?: string;
  delta_pct?: number;
}

export interface BusinessCaseExt {
  org_client_name: string | null;
  industry: string | null;
  challenge: string | null;
  solution: string | null;
  metrics: PerspectiveMetric[];
}

export interface WhitepaperExt {
  pdf_url: string | null;
  abstract: string | null;
  download_count: number;
  gated_email_required: boolean;
}

export interface Perspective extends PerspectiveSummary {
  author_avatar_url: string | null;
  body_markdown: string | null;
  updated_at: string;
  created_at: string;
  article?: { read_minutes_estimated: number | null } | null;
  business_case?: BusinessCaseExt | null;
  whitepaper?: WhitepaperExt | null;
}

export interface PerspectiveInput {
  title?: string;
  slug?: string;
  subtitle?: string | null;
  cover_image_url?: string | null;
  dimension_code?: string | null;
  author_name?: string | null;
  author_avatar_url?: string | null;
  tags?: string[];
  body_markdown?: string | null;
  read_minutes_estimated?: number | null;
  // business_case
  org_client_name?: string | null;
  industry?: string | null;
  challenge?: string | null;
  solution?: string | null;
  metrics?: PerspectiveMetric[];
  // whitepaper
  pdf_url?: string | null;
  abstract?: string | null;
  gated_email_required?: boolean | null;
}

// ─────────────────────────── Capa Empresa (TASK 2/3/4/8) ───────────────────────────

export interface Company {
  id: string;
  name: string;
  slug: string;
  tier: string;
  billing_status: string;
  licenses_total: number; // pool
  licenses_used: number;
  org_count: number;
  /** @deprecated (ADR-0016) usar `status`. */
  is_active: boolean;
  created_at: string;
  status: CompanyStatus;
  status_changed_at: string;
  grace_ends_at: string | null;
  grace_days: number;
}

/** Vista previa de una transición (dry-run) — espejo de `LifecyclePreviewOut`. */
export interface LifecyclePreview {
  company_id: string;
  from_status: CompanyStatus;
  to_status: CompanyStatus;
  active_users_by_role: Record<string, number>;
  active_users_total: number;
  pending_invitations: number;
  admins: number;
  grace_ends_at: string | null;
}

export interface CompanyStatusChange {
  to_status: CompanyStatus;
  reason?: string | null;
  dry_run?: boolean;
  confirm_slug?: string | null;
}

export interface CompanyStatusChangeResult {
  applied: boolean;
  preview: LifecyclePreview;
  company: Company;
}

export interface CompanyLifecycleEvent {
  id: string;
  event_type: string;
  from_status: CompanyStatus | null;
  to_status: CompanyStatus | null;
  actor_user_id: string | null;
  actor_name: string | null;
  reason: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface CompanyLifecycleEventsPage {
  items: CompanyLifecycleEvent[];
  total: number;
}

/** Códigos de error 403 del enforcement de empresa (ADR-0016). */
export type CompanyAccessCode = "company_read_only" | "company_suspended" | "company_terminated";

export interface CompanyOrg {
  // CE-06: la org es la unidad operativa; el pool vive en la Empresa.
  // CE-07: cada org tiene un cupo (license_quota) del pool.
  id: string;
  name: string;
  slug: string;
  country: string | null;
  user_count: number;
  license_quota: number;
}

export interface MemberDimensionState {
  state: string;
  state_label: string;
  source: string;
}

export interface CompanyMember {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  org_id: string;
  org_name: string;
  manager_id: string | null;
  manager_name: string | null;
  is_active: boolean;
  /** Invitado sin aceptar. `invite_status`: staged (sin correo enviado) | sent | expired. */
  is_invited: boolean;
  invite_status: "staged" | "sent" | "expired" | null;
  last_active_at: string | null;
  modules_completed: number;
  modules_in_progress: number;
  /** Units asignadas (sueltas + ruta) y cuántas de ellas completó. */
  modules_assigned: number;
  modules_assigned_completed: number;
  // Estado de consentimiento (docx §6.2): reemplaza el "sin datos" genérico.
  consent_status: "pending" | "declined" | "authorized_no_activity" | "data_available";
  dimension_states: Record<string, MemberDimensionState>;
}

export interface Area {
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export interface PillarAccess {
  code: string;
  name: string;
  enabled: boolean;
}

export interface DimensionAccess {
  /** Código de dimensión (CP, PR, RE, SA, PI, ES). */
  code: string;
  enabled: boolean;
  /** Pilares (sub-categorías) del catálogo dentro de la dimensión. */
  pillars: PillarAccess[];
}

export interface CompanyAccess {
  company_id: string;
  area_codes: string[];
  /** Dimensiones habilitadas. */
  dimension_codes: string[];
  /** Pilares deshabilitados, como "<DIM>:<PILAR>" (p. ej. "CP:P3"). */
  disabled_pillars: string[];
  dimensions: DimensionAccess[];
}

export interface BulkImportRow {
  fila: number;
  email: string;
  estado: "creado" | "actualizado" | "error";
  motivo: string | null;
  /** Fila aplicada con un problema secundario (p.ej. no se pudo enlazar el manager). */
  aviso: string | null;
}

export interface BulkImportOrgRow {
  fila: number;
  organizacion: string;
  estado: "creada" | "actualizada" | "sin_cambios" | "error";
  motivo: string | null;
}

export interface BulkImportModuleRow {
  fila: number;
  organizacion: string;
  modulo: string;
  estado: "asignado" | "sin_cambios" | "error";
  motivo: string | null;
}

export interface BulkImportResponse {
  total: number;
  creados: number;
  actualizados: number;
  errores: number;
  filas: BulkImportRow[];
  organizaciones: BulkImportOrgRow[];
  modulos: BulkImportModuleRow[];
  advertencias: string[];
  /** true = vista previa: no se escribió nada ni se mandó ningún correo. */
  solo_validar: boolean;
  invitaciones_enviadas: number;
  /** Uso proyectado de licencias (LC-06). Solo informa; el envío lo frena el 409. */
  licencias?: LicenseProjection | null;
}

/** Uso proyectado de licencias = activos + invitados vigentes + por invitar vs pool. */
export interface LicenseProjection {
  active: number;
  invited: number;
  to_invite: number;
  pool: number;
  overage: number;
}

export interface SendInvitationsResponse {
  enviadas: number;
  omitidas: number;
  /** Invitados que no entraron en esta llamada (tope por llamada). */
  pendientes: number;
  errores: Record<string, string>;
}

// ─────────────────────────── Progresión por dimensión (TASK 6) ───────────────────────────

export interface LevelProgress {
  level_code: string;
  name: string;
  completion_pct: number;
  unlock_threshold: number;
  earned: boolean;
}

export interface DimensionProgression {
  dimension_code: string;
  current_level_code: string | null;
  current_level_name: string | null;
  current_completion_pct: number;
  current_unlock_threshold: number;
  /** false = el % es solo aprendizaje (vista del manager sin consentimiento). */
  includes_assessment?: boolean;
  levels: LevelProgress[];
}

// ─────────────────────────── Soporte (ADR-0015) ───────────────────────────

export type SupportCategory = "bug" | "question" | "access" | "suggestion" | "other";
export type SupportStatus =
  | "new"
  | "triaged"
  | "needs_info"
  | "answered"
  | "fix_proposed"
  | "resolved"
  | "wontfix";
export type SupportSeverity = "low" | "medium" | "high";

/** Evento visible para el usuario (sin notas internas ni datos técnicos). */
export interface SupportEvent {
  id: string;
  event_type: string;
  actor_kind: "user" | "admin" | "ai" | "system";
  body: string | null;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  code: string;
  subject: string;
  body: string;
  category: SupportCategory;
  status: SupportStatus;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

/** Metadatos de un adjunto; el contenido se baja con apiDownloadSupportAttachment. */
export interface SupportAttachment {
  id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
}

export interface SupportTicketDetail extends SupportTicket {
  events: SupportEvent[];
  attachments: SupportAttachment[];
}

export interface SupportTicketList {
  items: SupportTicket[];
  total: number;
}

export interface SupportTicketCreate {
  subject: string;
  body: string;
  category: SupportCategory;
  page_url?: string;
  locale?: string;
}

export interface PublicSupportTicketCreate {
  name: string;
  email: string;
  subject: string;
  body: string;
  category: SupportCategory;
  page_url?: string;
  locale?: string;
  /** Honeypot: siempre vacío en un humano. */
  website?: string;
}

export interface AdminSupportEvent extends SupportEvent {
  actor_user_id: string | null;
  data: Record<string, unknown> | null;
  is_internal: boolean;
}

export interface AdminSupportTicket {
  id: string;
  code: string;
  org_id: string | null;
  user_id: string | null;
  reporter_email: string;
  reporter_name: string | null;
  subject: string;
  body: string;
  category: SupportCategory;
  severity: SupportSeverity;
  status: SupportStatus;
  source: "app" | "public";
  page_url: string | null;
  user_agent: string | null;
  app_version: string | null;
  reporter_role: string | null;
  locale: string | null;
  first_response_at: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminSupportTicketDetail extends AdminSupportTicket {
  events: AdminSupportEvent[];
  attachments: SupportAttachment[];
  org_name: string | null;
}

export interface AdminSupportTicketList {
  items: AdminSupportTicket[];
  total: number;
}

export interface AdminSupportTicketPatch {
  status?: SupportStatus;
  category?: SupportCategory;
  severity?: SupportSeverity;
}

// ─────────────────────────── Preferencias de notificación (NT-01/NT-02) ───────────────────────────

/** `null` = la persona nunca decidió (hoy el backend lo trata como permitido, ADR-0018 §8). */
export interface NotificationPreferences {
  learning_reminders: boolean | null;
  leader_digest: boolean | null;
  /** true solo para rol manager: define si se muestra el interruptor del resumen semanal. */
  leader_digest_applicable: boolean;
  updated_at: string | null;
}

export interface SetNotificationPreferencesPayload {
  learning_reminders: boolean;
  leader_digest: boolean;
}
