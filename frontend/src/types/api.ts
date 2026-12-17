export type LangCode = "ru" | "kz";
export type StatusColor = "critical" | "warning" | "strong";
export type TrafficLight = "green" | "yellow" | "red";
export type ModoLevel = "A" | "B" | "C";

export interface ClassGoalMetric {
  class_name: string;
  language: string;
  textbook_edition: string;
  n: number;
  actual_hours: number;
  mean_pre: number;
  mean_post: number;
  mean_gain: number;
  mastery_rate: number;
  mastered_count: number;
  is_small_sample: boolean;
}

export interface GoalSummary {
  goal_code: string;
  title_ru: string;
  title_kz: string;
  mastery_rate: number;
  ci_low: number;
  ci_high: number;
  mastered_count: number;
  sample_size: number;
  mean_pre: number;
  mean_post: number;
  mean_gain: number;
  review_hours_plan: number;
  status: StatusColor;
  is_defense_focus: boolean;
  is_donor_candidate: boolean;
  prerequisites: string[];
  unlocks: string[];
  at_risk_due_to_prereq: boolean;
  class_breakdown: ClassGoalMetric[];
}

export interface OverviewResponse {
  dataset_source: string;
  total_students: number;
  total_rows: number;
  total_classes: number;
  classes_summary: Array<{
    class_name: string;
    language: string;
    textbook_edition: string;
    n: number;
    is_small_sample: boolean;
  }>;
  threshold: number;
  total_review_hours: number;
  subject_ru: string;
  subject_kz: string;
  weekly_hours_grade5: number;
  annual_hours_grade5: number;
  recommended_target_goal: string;
  recommended_donor_goal: string;
  normative_sources: {
    curriculum_order: {
      title_ru: string;
      title_kz: string;
      registration_number: string;
      url: string;
      appendix: string;
    };
    modo_report_2024: {
      title_ru: string;
      title_kz: string;
      publishers: string;
      national_scale: string;
      difficulty_levels: Record<string, string>;
    };
  };
  goals: GoalSummary[];
}

export interface NaiveEditionSummary {
  textbook_edition: string;
  n: number;
  classes_included: string[];
  languages_included: string[];
  mean_pre: number;
  mean_post: number;
  mean_gain: number;
  mastery_rate: number;
  actual_hours_range: string;
}

export interface ClassComparisonMetric {
  class_name: string;
  language: string;
  textbook_edition: string;
  n: number;
  actual_hours: number;
  mean_pre: number;
  mean_post: number;
  mean_gain: number;
  gain_ci_low: number;
  gain_ci_high: number;
  efficiency_per_hour: number;
  mastery_rate: number;
  is_small_sample: boolean;
}

export interface FairMatchPair {
  pair_id: string;
  language: string;
  edition_1_class: ClassComparisonMetric;
  edition_2_class: ClassComparisonMetric;
  baseline_diff: number;
  diff_gain: number;
  diff_gain_ci_low: number;
  diff_gain_ci_high: number;
  p_value: number;
  efficiency_diff: number;
  hours_equal: boolean;
  small_sample_flag: boolean;
  winner_edition: string;
  traffic_light: TrafficLight;
  explanation_ru: string;
  explanation_kz: string;
}

export interface IsolatedClass {
  class_name: string;
  language: string;
  textbook_edition: string;
  n: number;
  actual_hours: number;
  mean_pre: number;
  mean_post: number;
  mean_gain: number;
  reason_codes: string[];
  reason_ru: string;
  reason_kz: string;
  is_small_sample: boolean;
}

export interface LanguageStratumTrust {
  language: string;
  classes: string[];
  total_n: number;
  editions_present: string[];
  has_matched_pair: boolean;
  has_small_sample: boolean;
  traffic_light: TrafficLight;
  summary_ru: string;
  summary_kz: string;
}

export interface LocoStressRow {
  dropped_class: string;
  remaining_n: number;
  naive_winner: string;
  fair_match_pairs_count: number;
  fair_match_winner: string | null;
  diff_gain: number | null;
  ci_low: number | null;
  ci_high: number | null;
  verdict_stable: boolean;
  note_ru: string;
  note_kz: string;
}

export interface CompareEditionsResponse {
  goal_code: string;
  goal_title_ru: string;
  goal_title_kz: string;
  baseline_tolerance: number;
  threshold: number;
  naive_comparison: NaiveEditionSummary[];
  naive_winner: string;
  naive_post_winner: string;
  naive_warnings_ru: string[];
  naive_warnings_kz: string[];
  class_metrics: ClassComparisonMetric[];
  fair_match_pairs: FairMatchPair[];
  fair_match_winner: string | null;
  fair_match_post_winner: string | null;
  post_score_reversal_detected: boolean;
  simpson_reversal_detected: boolean;
  independent_classes_count: number;
  available_editions: string[];
  selected_editions: string[];
  matching_method: string;
  analysis_unit_ru: string;
  analysis_unit_kz: string;
  editions_warning_ru: string | null;
  editions_warning_kz: string | null;
  isolated_classes: IsolatedClass[];
  language_strata: LanguageStratumTrust[];
  overall_traffic_light: TrafficLight;
  loco_stress_test: LocoStressRow[];
}

export interface GoalRebalanceRow {
  goal_code: string;
  title_ru: string;
  title_kz: string;
  hours_before: number;
  hours_after: number;
  hours_diff: number;
  mastery_before: number;
  mastery_after: number;
  mastery_diff: number;
  mean_post_before: number;
  mean_post_after: number;
  students_gained: number;
  status_before: StatusColor;
  status_after: StatusColor;
}

export interface ClassProjectionRow {
  class_name: string;
  language: string;
  textbook_edition: string;
  n: number;
  actual_hours: number;
  efficiency_per_hour: number;
  mastery_before: number;
  mastery_after: number;
  mean_post_before: number;
  mean_post_after: number;
  students_gained: number;
}

export interface BorderlineStudent {
  student_id: string;
  class_name: string;
  language: string;
  post_before: number;
  post_after: number;
}

export interface ScenarioSensitivity {
  alpha_low: number;
  mastery_low: number;
  students_low: number;
  alpha_base: number;
  mastery_base: number;
  students_base: number;
  alpha_high: number;
  mastery_high: number;
  students_high: number;
}

export interface RebalanceResponse {
  total_hours_before: number;
  total_hours_after: number;
  budget_invariant_ok: boolean;
  threshold: number;
  alpha_diminishing: number;
  target_goal: string;
  donor_goal: string;
  goals_plan: GoalRebalanceRow[];
  target_class_projections: ClassProjectionRow[];
  borderline_students: BorderlineStudent[];
  deep_gap_count: number;
  sensitivity: ScenarioSensitivity | null;
  disclaimer_ru: string;
  disclaimer_kz: string;
}

export interface TaskItem {
  id: string;
  task_text_ru: string;
  task_text_kz: string;
  goal_code: string;
  modo_level: ModoLevel;
  confidence: number;
  rationale_ru: string;
  rationale_kz: string;
}

export interface TaskMapResponse {
  goal_code: string;
  goal_title_ru: string;
  goal_title_kz: string;
  modo_level: ModoLevel | "N/A";
  confidence: number;
  rationale: string;
  source: "gemini" | "offline_shield";
}

export interface LessonStage {
  time_range: string;
  title: string;
  modo_level: string;
  activity: string;
}

export interface MethodologistPackResponse {
  lang: LangCode;
  source: "gemini" | "offline_shield";
  generated_at: string;
  normative_header: string;
  memo_title: string;
  memo_summary: string;
  key_findings: string[];
  fairmatch_verdict: string;
  ktp_decision: string;
  lesson_title: string;
  lesson_goal: string;
  lesson_stages: LessonStage[];
  verified_numbers: Record<string, unknown>;
}

export interface DataQualityReport {
  valid: boolean;
  rows: number;
  students: number;
  classes: string[];
  goals: string[];
  warnings: string[];
}

export interface DatasetPreviewResponse {
  source_name: string;
  quality: DataQualityReport;
  total_matching_rows: number;
  rows: Array<Record<string, string | number>>;
}

export interface TeachingGroupStudent {
  student_id: string;
  class_name: string;
  language: string;
  pre_score: number;
  post_score: number;
}

export interface TeachingGroup {
  group_key: "foundation" | "borderline" | "mastered";
  label_ru: string;
  label_kz: string;
  range_label: string;
  count: number;
  share_pct: number;
  action_ru: string;
  action_kz: string;
  sample_task_ru: string;
  sample_task_kz: string;
  sample_answer_ru: string;
  sample_answer_kz: string;
  students: TeachingGroupStudent[];
}

export interface TeachingStep {
  step_num: number;
  title_ru: string;
  title_kz: string;
  desc_ru: string;
  desc_kz: string;
}

export interface TeachingGroupsResponse {
  goal_code: string;
  goal_title_ru: string;
  goal_title_kz: string;
  selected_class: string | null;
  available_classes: string[];
  threshold: number;
  total_students: number;
  groups: TeachingGroup[];
  steps: TeachingStep[];
}
