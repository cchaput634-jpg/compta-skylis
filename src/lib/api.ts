/**
 * Client API — Trésor de Skylis.
 */

import type {
  AdminUser,
  AnnouncementChannel,
  AnnouncementColor,
  AnnouncementPreset,
  AuditLog,
  Citizen,
  CitizenOption,
  CitizenPointsResponse,
  DiscordWebhookSettings,
  Donation,
  Expense,
  Gain,
  GuardShift,
  IntelCategory,
  IntelReport,
  MeResponse,
  Mission,
  MissionStatus,
  MissionStepInput,
  NoteColor,
  NoteItem,
  NoteScope,
  RankStatus,
  ReportCategory,
  ReportItem,
  ReportSeverity,
  ReportStatus,
  ResearchCategory,
  ResearchReport,
  Role,
  Summary,
  TaxStatus,
  TaxWeekResponse,
  TopDonor,
} from "@/types";
import type { RankId, RankInfo } from "@/lib/ranks";

async function apiJson<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(path, init);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function apiJsonOrError<T>(
  path: string,
  init?: RequestInit,
): Promise<{ data?: T; error?: string }> {
  try {
    const res = await fetch(path, init);
    const text = await res.text();
    const parsed = text ? (JSON.parse(text) as unknown) : null;
    if (!res.ok) {
      const err =
        (parsed && typeof parsed === "object" && "error" in parsed
          ? String((parsed as { error: unknown }).error)
          : null) ?? `HTTP ${res.status}`;
      return { error: err };
    }
    return { data: parsed as T };
  } catch (e) {
    return { error: String(e) };
  }
}

/* ===== Auth ===== */

export async function fetchMe(): Promise<MeResponse> {
  const data = await apiJson<MeResponse>("/api/auth/me");
  return data ?? { user: null, permissions: [], isSuper: false, hasAccess: false };
}

export function loginWithDiscord() {
  const returnTo = window.location.pathname + window.location.search;
  window.location.href = `/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`;
}

export async function logoutDiscord(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST" });
}

/* ===== Summary ===== */

export async function fetchSummary(): Promise<Summary | null> {
  return apiJson<Summary>("/api/summary");
}

export async function fetchTopDonors(limit = 10): Promise<TopDonor[]> {
  return (await apiJson<TopDonor[]>(`/api/stats/top-donors?limit=${limit}`)) ?? [];
}

/* ===== Options (dropdowns) ===== */

export interface UserOption {
  discord_id: string;
  username: string;
  avatar: string | null;
}
export interface RoleOption {
  id: string;
  name: string;
}

export async function fetchUserOptions(): Promise<UserOption[]> {
  return (await apiJson<UserOption[]>("/api/options/users")) ?? [];
}

export async function fetchRoleOptions(): Promise<RoleOption[]> {
  return (await apiJson<RoleOption[]>("/api/options/roles")) ?? [];
}

export async function fetchCitizenOptions(): Promise<CitizenOption[]> {
  return (await apiJson<CitizenOption[]>("/api/options/citizens")) ?? [];
}

/* ===== Rangs ===== */

export async function fetchRanks(): Promise<RankInfo[]> {
  return (await apiJson<RankInfo[]>("/api/ranks")) ?? [];
}

export async function createRank(data: {
  name: string;
  sort_order?: number;
  points_required?: number;
  missions_required?: number;
  extra_condition?: string;
  unlocks?: string;
  color?: string;
}): Promise<{ id: string } | { error: string }> {
  const res = await apiJsonOrError<{ id: string }>("/api/ranks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function updateRank(
  id: string,
  patch: {
    name?: string;
    sort_order?: number;
    points_required?: number;
    missions_required?: number;
    extra_condition?: string | null;
    unlocks?: string | null;
    color?: string;
  },
): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>(
    `/api/ranks/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function deleteRank(
  id: string,
): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>(
    `/api/ranks/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

/* ===== Citoyens ===== */

export interface UnlinkedCitizenOption {
  id: string;
  name: string;
  rank_id: RankId;
  title: string | null;
}

export async function fetchUnlinkedCitizens(): Promise<{
  linked: { id: string; name: string } | null;
  available: UnlinkedCitizenOption[];
} | null> {
  return apiJson("/api/citizens/unlinked");
}

export async function claimCitizen(
  citizenId: string,
): Promise<{ ok: boolean; id: string; name: string } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean; id: string; name: string }>(
    "/api/citizens/claim",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ citizen_id: citizenId }),
    },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function fetchCitizens(): Promise<Citizen[]> {
  return (await apiJson<Citizen[]>("/api/citizens")) ?? [];
}

export async function createCitizen(data: {
  name: string;
  title?: string;
  rank_id?: RankId;
  is_absent?: boolean;
  absence_note?: string;
  bipeur?: string;
  discord_id?: string;
  role_ids?: string[];
  notes?: string;
}): Promise<{ id: string } | { error: string }> {
  const res = await apiJsonOrError<{ id: string }>("/api/citizens", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function updateCitizen(
  id: string,
  patch: {
    name?: string;
    title?: string;
    rank_id?: RankId;
    is_absent?: boolean;
    absence_note?: string | null;
    bipeur?: string | null;
    discord_id?: string;
    role_ids?: string[];
    notes?: string;
  },
): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/citizens/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export async function deleteCitizen(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/citizens/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/* ===== Points & Historique par Skyborn (Seraph / Lunio) ===== */

export async function fetchCitizenPoints(
  citizenId: string,
): Promise<CitizenPointsResponse | null> {
  return apiJson<CitizenPointsResponse>(
    `/api/citizens/${encodeURIComponent(citizenId)}/points`,
  );
}

export async function mutateCitizenPoints(
  citizenId: string,
  payload: { mode: "add" | "remove" | "set"; amount: number; reason?: string },
): Promise<
  | { points: number; delta: number; rank_id: RankId; rank_status: RankStatus }
  | { error: string }
> {
  const res = await apiJsonOrError<{
    points: number;
    delta: number;
    rank_id: RankId;
    rank_status: RankStatus;
  }>(`/api/citizens/${encodeURIComponent(citizenId)}/points`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

/* ===== Missions ===== */

export async function fetchMissions(): Promise<Mission[]> {
  return (await apiJson<Mission[]>("/api/missions")) ?? [];
}

export async function createMission(data: {
  title: string;
  description?: string;
  points_reward?: number;
  money_reward?: number;
  min_rank?: RankId;
  max_participants?: number | null;
  is_custom?: boolean;
  is_free?: boolean;
  is_confidential?: boolean;
  status?: MissionStatus;
  due_at?: number | null;
  assignee_ids?: string[];
  steps?: MissionStepInput[];
}): Promise<{ id: string; discord_notified?: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ id: string; discord_notified?: boolean }>(
    "/api/missions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function updateMission(
  id: string,
  patch: {
    title?: string;
    description?: string | null;
    points_reward?: number;
    money_reward?: number;
    min_rank?: RankId;
    max_participants?: number | null;
    is_custom?: boolean;
    is_free?: boolean;
    is_confidential?: boolean;
    status?: MissionStatus;
    due_at?: number | null;
    assignee_ids?: string[];
    steps?: MissionStepInput[];
  },
): Promise<{ ok: boolean; credited?: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean; credited?: boolean }>(
    `/api/missions/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function updateMissionStep(
  missionId: string,
  stepId: string,
  patch: { title?: string; is_done?: boolean; assignee_ids?: string[] },
): Promise<{ ok: boolean; is_done?: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean; is_done?: boolean }>(
    `/api/missions/${encodeURIComponent(missionId)}/steps/${encodeURIComponent(stepId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function joinMission(
  id: string,
): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>(
    `/api/missions/${encodeURIComponent(id)}/join`,
    { method: "POST" },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function leaveMission(
  id: string,
): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>(
    `/api/missions/${encodeURIComponent(id)}/leave`,
    { method: "POST" },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function deleteMission(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/missions/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/* ===== Notes (Post-it) ===== */

export async function fetchNotes(): Promise<NoteItem[]> {
  return (await apiJson<NoteItem[]>("/api/notes")) ?? [];
}

export async function createNote(data: {
  scope: NoteScope;
  title: string;
  content?: string;
  color?: NoteColor;
  pinned?: boolean;
  pos_x?: number;
  pos_y?: number;
  shared_citizen_ids?: string[];
}): Promise<{ id: string } | { error: string }> {
  const res = await apiJsonOrError<{ id: string }>("/api/notes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function updateNote(
  id: string,
  patch: {
    scope?: NoteScope;
    title?: string;
    content?: string | null;
    color?: NoteColor;
    pinned?: boolean;
    pos_x?: number | null;
    pos_y?: number | null;
    shared_citizen_ids?: string[];
  },
): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>(
    `/api/notes/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function deleteNote(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/notes/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/* ===== Rapports des Nébuleuses ===== */

export async function fetchReports(): Promise<ReportItem[]> {
  return (await apiJson<ReportItem[]>("/api/reports")) ?? [];
}

export async function createReport(data: {
  category: ReportCategory;
  severity: ReportSeverity;
  title: string;
  location?: string;
  occurred_at?: number;
  content: string;
  mission_id?: string | null;
  is_confidential?: boolean;
}): Promise<{ id: string } | { error: string }> {
  const res = await apiJsonOrError<{ id: string }>("/api/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function updateReport(
  id: string,
  patch: {
    category?: ReportCategory;
    severity?: ReportSeverity;
    status?: ReportStatus;
    title?: string;
    location?: string | null;
    occurred_at?: number;
    content?: string;
    mission_id?: string | null;
    is_confidential?: boolean;
  },
): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>(
    `/api/reports/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function deleteReport(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/reports/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/* ===== Tours de garde des Nébuleuses ===== */

export async function fetchGuardShifts(): Promise<GuardShift[]> {
  return (await apiJson<GuardShift[]>("/api/guard-shifts")) ?? [];
}

export async function createGuardShift(data: {
  citizen_id: string;
  shift_date: number;
  start_time: string;
  end_time: string;
}): Promise<{ id: string } | { error: string }> {
  const res = await apiJsonOrError<{ id: string }>("/api/guard-shifts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function deleteGuardShift(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(
    `/api/guard-shifts/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

/* ===== Recherche ===== */

export async function fetchResearchReports(): Promise<ResearchReport[]> {
  return (await apiJson<ResearchReport[]>("/api/research")) ?? [];
}

export async function createResearchReport(data: {
  category: ResearchCategory;
  title: string;
  subject?: string;
  occurred_at?: number;
  content: string;
}): Promise<{ id: string } | { error: string }> {
  const res = await apiJsonOrError<{ id: string }>("/api/research", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function updateResearchReport(
  id: string,
  patch: {
    category?: ResearchCategory;
    status?: ReportStatus;
    title?: string;
    subject?: string | null;
    occurred_at?: number;
    content?: string;
  },
): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>(
    `/api/research/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function deleteResearchReport(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/research/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/* ===== Renseignement ===== */

export async function fetchIntelReports(): Promise<IntelReport[]> {
  return (await apiJson<IntelReport[]>("/api/intel")) ?? [];
}

export async function createIntelReport(data: {
  category: IntelCategory;
  severity: ReportSeverity;
  title: string;
  location?: string;
  occurred_at?: number;
  content: string;
  pseudonym: string;
}): Promise<{ id: string } | { error: string }> {
  const res = await apiJsonOrError<{ id: string }>("/api/intel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function updateIntelReport(
  id: string,
  patch: {
    category?: IntelCategory;
    severity?: ReportSeverity;
    status?: ReportStatus;
    title?: string;
    location?: string | null;
    occurred_at?: number;
    content?: string;
    pseudonym?: string;
  },
): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>(
    `/api/intel/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function deleteIntelReport(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/intel/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/* ===== Dons ===== */

export async function fetchDonations(): Promise<Donation[]> {
  return (await apiJson<Donation[]>("/api/donations")) ?? [];
}

export interface CreateDonationResult {
  id: string | null;
  donation_amount: number;
  taxes_paid_amount: number;
  paid_weeks: Array<{ week_key: string; amount: number }>;
}

export async function createDonation(data: {
  citizen_id?: string;
  citizen_label?: string;
  amount: number;
  occurred_at?: number;
  description?: string;
  apply_late_taxes?: boolean;
}): Promise<CreateDonationResult | { error: string }> {
  const res = await apiJsonOrError<CreateDonationResult>("/api/donations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function updateDonation(
  id: string,
  patch: {
    citizen_id?: string;
    citizen_label?: string;
    amount?: number;
    occurred_at?: number;
    description?: string;
    in_vault?: boolean;
  },
): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/donations/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export async function deleteDonation(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/donations/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/* ===== Gains ===== */

export async function fetchGains(): Promise<Gain[]> {
  return (await apiJson<Gain[]>("/api/gains")) ?? [];
}

export async function createGain(data: {
  label: string;
  category?: string;
  amount: number;
  occurred_at?: number;
  description?: string;
}): Promise<{ id: string } | { error: string }> {
  const res = await apiJsonOrError<{ id: string }>("/api/gains", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function updateGain(
  id: string,
  patch: {
    label?: string;
    category?: string;
    amount?: number;
    occurred_at?: number;
    description?: string;
  },
): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/gains/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export async function deleteGain(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/gains/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/* ===== Dépenses ===== */

export async function fetchExpenses(): Promise<Expense[]> {
  return (await apiJson<Expense[]>("/api/expenses")) ?? [];
}

export async function createExpense(data: {
  label: string;
  category?: string;
  amount: number;
  occurred_at?: number;
  description?: string;
}): Promise<{ id: string } | { error: string }> {
  const res = await apiJsonOrError<{ id: string }>("/api/expenses", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function updateExpense(
  id: string,
  patch: {
    label?: string;
    category?: string;
    amount?: number;
    occurred_at?: number;
    description?: string;
  },
): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/expenses/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export async function deleteExpense(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/expenses/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/* ===== Bibliothèque : verrous des livres ===== */

export async function fetchLockedBooks(): Promise<{
  restrictedBookIds: string[];
  allowedBookIds: string[];
}> {
  return (
    (await apiJson<{ restrictedBookIds: string[]; allowedBookIds: string[] }>(
      "/api/books/locks",
    )) ?? { restrictedBookIds: [], allowedBookIds: [] }
  );
}

export async function setBookRestricted(
  bookId: string,
  restricted: boolean,
): Promise<void> {
  await apiJson<{ ok: boolean }>(
    `/api/books/${encodeURIComponent(bookId)}/restricted`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restricted }),
    },
  );
}

/* ===== Logs d'activité ===== */

export async function fetchLogs(limit = 150): Promise<AuditLog[]> {
  return (await apiJson<AuditLog[]>(`/api/logs?limit=${limit}`)) ?? [];
}

/* ===== Admin : Discord Webhooks ===== */

export async function fetchDiscordSettings(): Promise<DiscordWebhookSettings | null> {
  return apiJson<DiscordWebhookSettings>("/api/admin/discord");
}

export async function saveDiscordSettings(payload: {
  missions_webhook_url?: string;
  missions_ping?: string;
  announcements_webhook_url?: string;
  nebuleuse_webhook_url?: string;
  rituel_webhook_url?: string;
}): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>("/api/admin/discord", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function testDiscordWebhook(
  target: "missions" | "announcements" | "nebuleuse" | "rituel" = "missions",
): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>("/api/admin/discord/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target }),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

/* ===== Annonces Discord & Presets ===== */

export async function sendAnnouncement(payload: {
  channel: AnnouncementChannel;
  title: string;
  content: string;
  color: AnnouncementColor;
  ping_skyborn?: boolean;
}): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>("/api/announcements/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function fetchAnnouncementPresets(): Promise<AnnouncementPreset[]> {
  return (await apiJson<AnnouncementPreset[]>("/api/announcements/presets")) ?? [];
}

export async function createAnnouncementPreset(data: {
  name: string;
  channel: AnnouncementChannel;
  title: string;
  content: string;
  color: AnnouncementColor;
}): Promise<{ id: string } | { error: string }> {
  const res = await apiJsonOrError<{ id: string }>("/api/announcements/presets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function updateAnnouncementPreset(
  id: string,
  patch: {
    name?: string;
    channel?: AnnouncementChannel;
    title?: string;
    content?: string;
    color?: AnnouncementColor;
  },
): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>(
    `/api/announcements/presets/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function deleteAnnouncementPreset(id: string): Promise<void> {
  await apiJson<{ ok: boolean }>(
    `/api/announcements/presets/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

/* ===== Admin : rôles ===== */

export async function fetchRoles(): Promise<Role[]> {
  return (await apiJson<Role[]>("/api/admin/roles")) ?? [];
}

export async function createRole(
  name: string,
  permissions: string[],
): Promise<string | null> {
  const data = await apiJson<{ id: string }>("/api/admin/roles", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, permissions }),
  });
  return data?.id ?? null;
}

export async function updateRole(
  roleId: string,
  patch: { name?: string; permissions?: string[] },
): Promise<void> {
  await apiJson<{ ok: boolean }>(
    `/api/admin/roles/${encodeURIComponent(roleId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
}

export async function deleteRole(roleId: string): Promise<void> {
  await apiJson<{ ok: boolean }>(
    `/api/admin/roles/${encodeURIComponent(roleId)}`,
    { method: "DELETE" },
  );
}

export interface AccessRequestState {
  requested_citizen_id: string | null;
  requested_name: string | null;
  available: Array<{ id: string; name: string }>;
}

export async function fetchAccessRequest(): Promise<AccessRequestState | null> {
  return apiJson<AccessRequestState>("/api/access-request");
}

export async function submitAccessRequest(payload: {
  citizen_id?: string;
  custom_name?: string;
}): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>("/api/access-request", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export interface PendingUser {
  discord_id: string;
  username: string;
  avatar: string | null;
  created_at: number;
  last_seen: number;
  requested_citizen_id: string | null;
  requested_name: string | null;
  requested_citizen_name: string | null;
}

export async function fetchPendingUsers(): Promise<PendingUser[]> {
  return (await apiJson<PendingUser[]>("/api/pending-users")) ?? [];
}

export async function approvePendingUser(
  discordId: string,
  payload: { role_id?: string; citizen_id?: string },
): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>(
    `/api/pending-users/${encodeURIComponent(discordId)}/approve`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function rejectPendingUser(discordId: string): Promise<void> {
  await apiJson<{ ok: boolean }>(
    `/api/pending-users/${encodeURIComponent(discordId)}`,
    { method: "DELETE" },
  );
}

/* ===== Admin : utilisateurs ===== */

export async function fetchUsers(): Promise<AdminUser[]> {
  return (await apiJson<AdminUser[]>("/api/admin/users")) ?? [];
}

export async function setUserRoles(
  userId: string,
  roleIds: string[],
): Promise<void> {
  await apiJson<{ ok: boolean }>(
    `/api/admin/users/${encodeURIComponent(userId)}/roles`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roles: roleIds }),
    },
  );
}

export async function deleteUser(userId: string): Promise<void> {
  await apiJson<{ ok: boolean }>(
    `/api/admin/users/${encodeURIComponent(userId)}`,
    { method: "DELETE" },
  );
}

/* ===== Impôts hebdomadaires ===== */

export async function fetchTaxes(weekKey?: string): Promise<TaxWeekResponse | null> {
  const qs = weekKey ? `?week=${encodeURIComponent(weekKey)}` : "";
  return apiJson<TaxWeekResponse>(`/api/taxes${qs}`);
}

export interface CitizenLateTaxesResponse {
  citizen_id: string;
  late_weeks: Array<{ week_key: string; amount: number }>;
  late_total: number;
}

export async function fetchCitizenLateTaxes(
  citizenId: string,
): Promise<CitizenLateTaxesResponse | null> {
  return apiJson<CitizenLateTaxesResponse>(
    `/api/taxes/late/${encodeURIComponent(citizenId)}`,
  );
}

export async function saveTaxSettings(data: {
  default_amount: number;
  week_key?: string;
  late_start_week?: string;
}): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>("/api/taxes/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function saveTaxPayment(data: {
  week_key: string;
  citizen_id: string;
  status: TaxStatus;
  amount?: number;
  note?: string | null;
}): Promise<{ ok: boolean } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean }>("/api/taxes/payment", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}

export async function exemptAbsentTaxes(
  weekKey: string,
): Promise<{ ok: boolean; count: number } | { error: string }> {
  const res = await apiJsonOrError<{ ok: boolean; count: number }>(
    "/api/taxes/exempt-absent",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ week_key: weekKey }),
    },
  );
  return res.data ?? { error: res.error ?? "Erreur inconnue" };
}
