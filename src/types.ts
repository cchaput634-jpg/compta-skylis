import type { RankId } from "@/lib/ranks";

export interface DiscordUser {
  discord_id: string;
  username: string;
  avatar: string | null;
}

export interface MeResponse {
  user: DiscordUser | null;
  permissions: string[];
  isSuper: boolean;
  hasAccess: boolean;
}

export interface Role {
  id: string;
  name: string;
  isSuper: boolean;
  permissions: string[];
}

export interface AdminUser {
  discord_id: string;
  username: string;
  avatar: string | null;
  last_seen: number;
  roles: string[];
}

export type RankStatus = "eligible" | "demote" | "ok";

export interface Citizen {
  id: string;
  name: string;
  title: string | null;
  rank_id: RankId;
  is_absent: boolean;
  absence_note: string | null;
  bipeur: string | null;
  discord_id: string | null;
  notes: string | null;
  created_at: number;
  updated_at: number;
  /** Rôles admin Discord liés au Skyborn */
  roles: string[];
  role_ids: string[];
  missions_completed: number;
  /** Null si l'utilisateur courant n'a pas points.view / points.edit */
  points: number | null;
  rank_status: RankStatus | null;
}

export interface PointHistoryEntry {
  id: string;
  citizen_id: string;
  delta: number;
  balance_after: number;
  reason: string | null;
  mission_id: string | null;
  created_by: string;
  created_by_name: string | null;
  created_at: number;
}

export interface CitizenPointsResponse {
  citizen_id: string;
  rank_id: RankId;
  points: number;
  rank_status: RankStatus;
  history: PointHistoryEntry[];
}

export type MissionStatus = "open" | "in_progress" | "completed" | "failed";

export interface MissionAssignee {
  id: string;
  name: string;
  rank_id: RankId;
}

export interface MissionStep {
  id: string;
  position: number;
  title: string;
  is_done: boolean;
  assignees: MissionAssignee[];
}

export interface MissionStepInput {
  id?: string;
  title: string;
  is_done?: boolean;
  assignee_ids?: string[];
}

export interface Mission {
  id: string;
  title: string;
  description: string | null;
  /** Null si l'utilisateur courant n'a pas points.view / points.edit */
  points_reward: number | null;
  money_reward: number;
  min_rank: RankId;
  max_participants: number | null;
  is_custom: boolean;
  is_free: boolean;
  is_confidential: boolean;
  status: MissionStatus;
  due_at: number | null;
  created_by: string;
  created_at: number;
  completed_at: number | null;
  points_credited: boolean;
  is_joined?: boolean;
  assignees: MissionAssignee[];
  steps: MissionStep[];
}

export interface DiscordWebhookSettings {
  missions_configured: boolean;
  missions_hint: string | null;
  missions_ping: string;
  announcements_configured: boolean;
  announcements_hint: string | null;
  nebuleuse_configured: boolean;
  nebuleuse_hint: string | null;
  rituel_configured: boolean;
  rituel_hint: string | null;
}

export type AnnouncementColor = "sky" | "gold" | "emerald" | "red" | "purple";
export type AnnouncementChannel = "citoyen" | "nebuleuse" | "rituel";

export interface AnnouncementPreset {
  id: string;
  name: string;
  channel: AnnouncementChannel;
  title: string;
  content: string;
  color: AnnouncementColor;
  created_by: string;
  created_at: number;
  updated_at: number;
}

export type ReportCategory = "mission" | "incident" | "situation";
export type ReportSeverity = "low" | "normal" | "high" | "critical";
export type ReportStatus = "open" | "reviewed" | "closed";

export interface ReportItem {
  id: string;
  category: ReportCategory;
  severity: ReportSeverity;
  status: ReportStatus;
  title: string;
  location: string | null;
  occurred_at: number;
  content: string;
  mission_id: string | null;
  mission_title: string | null;
  is_confidential: boolean;
  author_id: string;
  author_name: string | null;
  created_at: number;
  updated_at: number;
}

export interface CitizenOption {
  id: string;
  name: string;
  title: string | null;
  discord_id: string | null;
}

export interface GuardShift {
  id: string;
  citizen_id: string;
  citizen_name: string | null;
  citizen_discord_id: string | null;
  shift_date: number;
  start_time: string;
  end_time: string;
  created_by: string;
  created_at: number;
}

export type ResearchCategory = "decouverte" | "experience" | "analyse";

export interface ResearchReport {
  id: string;
  category: ResearchCategory;
  status: ReportStatus;
  title: string;
  subject: string | null;
  occurred_at: number;
  content: string;
  author_id: string;
  author_name: string | null;
  created_at: number;
  updated_at: number;
}

export type IntelCategory = "observation" | "infiltration" | "alerte";

export interface IntelReport {
  id: string;
  category: IntelCategory;
  severity: ReportSeverity;
  status: ReportStatus;
  title: string;
  location: string | null;
  occurred_at: number;
  content: string;
  pseudonym: string;
  is_mine: boolean;
  created_at: number;
  updated_at: number;
}

export type NoteScope = "nation" | "council";
export type NoteColor = "amber" | "sky" | "emerald" | "rose" | "purple" | "slate";

export interface NoteItem {
  id: string;
  scope: NoteScope;
  title: string;
  content: string | null;
  color: NoteColor;
  pinned: boolean;
  pos_x: number | null;
  pos_y: number | null;
  shared_with: Array<{ id: string; name: string }>;
  created_by: string;
  created_by_name: string | null;
  created_at: number;
  updated_at: number;
}

export interface Book {
  id: string;
  title: string;
  spineTitle?: string;
  author?: string;
  source: string;
  summary?: string;
  spineColor: string;
  spineColorDeep?: string;
  accentColor?: string;
  heightScale?: number;
  thicknessScale?: number;
}

export interface AuditLog {
  id: string;
  category: string;
  action: string;
  details: string | null;
  actor_id: string;
  actor_name: string | null;
  created_at: number;
}

export interface Donation {
  id: string;
  citizen_id: string | null;
  citizen_label: string | null;
  citizen_name: string | null;
  citizen_title: string | null;
  amount: number;
  occurred_at: number;
  description: string | null;
  created_by: string;
  created_at: number;
  in_vault: number; // 0 ou 1
}

export interface Expense {
  id: string;
  label: string;
  category: string | null;
  amount: number;
  occurred_at: number;
  description: string | null;
  created_by: string;
  created_at: number;
}

export interface Gain {
  id: string;
  label: string;
  category: string | null;
  amount: number;
  occurred_at: number;
  description: string | null;
  created_by: string;
  created_at: number;
}

export interface TopDonor {
  citizen_id: string | null;
  display_name: string | null;
  title: string | null;
  label: string | null;
  total: number;
  n: number;
  last_donation: number;
}

export type TaxStatus = "unpaid" | "paid" | "exempt";

export interface TaxLateWeek {
  week_key: string;
  amount: number;
}

export interface TaxMemberRow {
  citizen_id: string;
  name: string;
  title: string | null;
  rank_id: RankId;
  is_absent: boolean;
  absence_note: string | null;
  status: TaxStatus;
  amount: number;
  has_custom_amount: boolean;
  note: string | null;
  paid_at: number | null;
  late_weeks: TaxLateWeek[];
  late_total: number;
}

export interface TaxWeekResponse {
  week_key: string;
  current_week_key: string;
  late_start_week: string;
  is_past: boolean;
  is_tracked: boolean;
  default_amount: number;
  global_default_amount: number;
  tracked_weeks: Array<{ week_key: string; default_amount: number }>;
  totals: {
    paid_count: number;
    unpaid_count: number;
    exempt_count: number;
    paid_amount: number;
    expected_unpaid_amount: number;
    late_citizens_count: number;
    late_total_amount: number;
  };
  rows: TaxMemberRow[];
}

export interface Summary {
  donations: { n: number; total: number } | null;
  gains: { n: number; total: number } | null;
  expenses: { n: number; total: number } | null;
  taxes: { n: number; total: number; late_citizens: number } | null;
  citizens: { n: number } | null;
  balance: number | null;
  missions?: {
    open: number;
    in_progress: number;
    completed: number;
    my_active: number;
  };
  rankAlerts?: {
    eligible: number;
    demote: number;
  } | null;
  myProfile?: {
    roles: string[];
    citizen: {
      id: string;
      name: string;
      title: string | null;
      rank_id: RankId;
      missions_completed: number;
      points: number | null;
      rank_status: RankStatus | null;
    } | null;
  };
}

/* Permissions utilisées par le front pour afficher/masquer. */
export type PermissionKey =
  | "manage_users"
  | "logs.view"
  | "citizens.view"
  | "citizens.edit"
  | "points.view"
  | "points.edit"
  | "missions.view"
  | "missions.manage"
  | "missions.confidential"
  | "reports.view"
  | "reports.create"
  | "reports.manage"
  | "reports.confidential"
  | "research.view"
  | "research.create"
  | "research.manage"
  | "intel.create"
  | "intel.view_all"
  | "intel.manage"
  | "notes.nation.edit"
  | "notes.council.view"
  | "notes.council.edit"
  | "announcements.send"
  | "announcements.citoyen"
  | "announcements.nebuleuse"
  | "announcements.rituel"
  | "open_book:grimoire-runes"
  | "open_book:oracle-ombrum"
  | "open_book:runes-divination"
  | "open_book:cristallomancie"
  | "open_book:livre-des-rituels"
  | "donations.view"
  | "donations.edit"
  | "gains.view"
  | "gains.edit"
  | "expenses.view"
  | "expenses.edit"
  | "taxes.view"
  | "taxes.edit";
