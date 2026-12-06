import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Landmark,
  Pencil,
  Save,
  ShieldOff,
  UserX,
  X,
} from "lucide-react";
import {
  exemptAbsentTaxes,
  fetchTaxes,
  saveTaxPayment,
  saveTaxSettings,
} from "@/lib/api";
import { formatDate } from "@/lib/format";
import { getRank, getRankBadgeClass, type RankInfo } from "@/lib/ranks";
import type { TaxMemberRow, TaxStatus, TaxWeekResponse } from "@/types";
import { Amount } from "./Amount";
import { showToastMessage } from "./InlineConfirmButton";

interface Props {
  ranks: RankInfo[];
  canEdit: boolean;
}

type FilterKey = "all" | "unpaid" | "paid" | "exempt" | "late";

function shiftWeekKey(weekKey: string, deltaDays: number): string {
  const [y, m, d] = weekKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function formatWeekRange(weekKey: string): string {
  const [y, m, d] = weekKey.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  const end = new Date(Date.UTC(y, m - 1, d + 6));
  const fmtDay = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const fmtEnd = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `Semaine du ${fmtDay.format(start)} au ${fmtEnd.format(end)}`;
}

function formatShortWeek(weekKey: string): string {
  const [y, m, d] = weekKey.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  }).format(start);
}

const nf = new Intl.NumberFormat("fr-FR");

export function TaxesPage({ ranks, canEdit }: Props) {
  const [weekKey, setWeekKey] = useState<string | undefined>(undefined);
  const [data, setData] = useState<TaxWeekResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [defaultInput, setDefaultInput] = useState("0");
  const [savingDefault, setSavingDefault] = useState(false);
  const [busyCitizenId, setBusyCitizenId] = useState<string | null>(null);
  const [busyAbsents, setBusyAbsents] = useState(false);

  // Édition inline montant + note d'un membre
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editNote, setEditNote] = useState("");

  const load = useCallback(async (targetWeek?: string) => {
    setLoading(true);
    const res = await fetchTaxes(targetWeek);
    setData(res);
    if (res) {
      setDefaultInput(String(res.default_amount));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load(weekKey);
  }, [weekKey, load]);

  const activeWeek = data?.week_key ?? weekKey ?? "";

  async function handleSaveDefault() {
    if (!activeWeek) return;
    setSavingDefault(true);
    const amount = Math.max(0, Math.floor(Number(defaultInput) || 0));
    const res = await saveTaxSettings({
      default_amount: amount,
      week_key: activeWeek,
    });
    setSavingDefault(false);
    if ("error" in res) {
      showToastMessage(`Erreur : ${res.error}`);
      return;
    }
    showToastMessage(`Montant d'impôt enregistré (${nf.format(amount)} Couronnes).`);
    await load(activeWeek);
  }

  async function handleSetStatus(row: TaxMemberRow, status: TaxStatus) {
    if (!activeWeek) return;
    setBusyCitizenId(row.citizen_id);
    const res = await saveTaxPayment({
      week_key: activeWeek,
      citizen_id: row.citizen_id,
      status,
      amount: status === "exempt" ? 0 : row.amount,
      note: row.note,
    });
    setBusyCitizenId(null);
    if ("error" in res) {
      showToastMessage(`Erreur : ${res.error}`);
      return;
    }
    await load(activeWeek);
  }

  function startInlineEdit(row: TaxMemberRow) {
    setEditingRowId(row.citizen_id);
    setEditAmount(String(row.status === "exempt" ? data?.default_amount ?? 0 : row.amount));
    setEditNote(row.note ?? "");
  }

  async function saveInlineEdit(row: TaxMemberRow) {
    if (!activeWeek) return;
    setBusyCitizenId(row.citizen_id);
    const amount = Math.max(0, Math.floor(Number(editAmount) || 0));
    const res = await saveTaxPayment({
      week_key: activeWeek,
      citizen_id: row.citizen_id,
      status: row.status,
      amount: row.status === "exempt" ? 0 : amount,
      note: editNote.trim() || null,
    });
    setBusyCitizenId(null);
    if ("error" in res) {
      showToastMessage(`Erreur : ${res.error}`);
      return;
    }
    setEditingRowId(null);
    await load(activeWeek);
  }

  async function handleExemptAbsents() {
    if (!activeWeek) return;
    setBusyAbsents(true);
    const res = await exemptAbsentTaxes(activeWeek);
    setBusyAbsents(false);
    if ("error" in res) {
      showToastMessage(`Erreur : ${res.error}`);
      return;
    }
    showToastMessage(
      res.count > 0
        ? `${res.count} Skyborn${res.count > 1 ? "s" : ""} absent${res.count > 1 ? "s" : ""} exonéré${res.count > 1 ? "s" : ""}.`
        : "Aucun Skyborn absent en attente sur cette semaine.",
    );
    await load(activeWeek);
  }

  const rows = data?.rows ?? [];

  const lateRows = useMemo(
    () => rows.filter((r) => r.late_weeks.length > 0),
    [rows],
  );

  const absentUnpaidCount = useMemo(
    () => rows.filter((r) => r.is_absent && r.status === "unpaid").length,
    [rows],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "paid" && r.status !== "paid") return false;
      if (filter === "unpaid" && r.status !== "unpaid") return false;
      if (filter === "exempt" && r.status !== "exempt") return false;
      if (filter === "late" && r.late_weeks.length === 0) return false;
      if (!q) return true;
      return `${r.name} ${r.note ?? ""}`.toLowerCase().includes(q);
    });
  }, [rows, filter, query]);

  const expectedCount =
    (data?.totals.paid_count ?? 0) + (data?.totals.unpaid_count ?? 0);
  const progressPct =
    expectedCount > 0
      ? Math.round(((data?.totals.paid_count ?? 0) / expectedCount) * 100)
      : 0;

  return (
    <section className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6 space-y-5">
      {/* En-tête + sélecteur de semaine */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-sky-gradient tracking-wider title-shimmer">
            Impôts par membre
          </h1>
          <p className="text-ink-soft italic mt-1">
            Suivi hebdomadaire des impôts — les montants payés s&apos;ajoutent au solde du Trésor.
          </p>
        </div>

        {activeWeek && (
          <div className="flex items-center flex-wrap gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl bg-white/80 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-700/60 p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setWeekKey(shiftWeekKey(activeWeek, -7))}
                title="Semaine précédente"
                className="btn-ghost p-1.5"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="px-2.5 py-1 text-center min-w-[200px]">
                <div className="text-sm font-display text-sky-900 dark:text-sky-100 leading-tight">
                  {formatWeekRange(activeWeek)}
                </div>
                <div className="text-[11px] text-ink-soft">
                  {activeWeek === data?.current_week_key
                    ? "Semaine en cours"
                    : data && activeWeek < data.current_week_key
                      ? "Semaine passée"
                      : "Semaine à venir"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWeekKey(shiftWeekKey(activeWeek, 7))}
                title="Semaine suivante"
                className="btn-ghost p-1.5"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {data && activeWeek !== data.current_week_key && (
              <button
                type="button"
                onClick={() => setWeekKey(data.current_week_key)}
                className="btn-ghost text-xs py-2"
              >
                <Calendar className="h-3.5 w-3.5" />
                Cette semaine
              </button>
            )}
          </div>
        )}
      </div>

      {/* KPI de la semaine */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="card p-4">
            <div className="text-xs text-ink-soft font-medium">Collecté cette semaine</div>
            <div className="mt-1">
              <Amount n={data.totals.paid_amount} size="md" />
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-sky-100 dark:bg-sky-950/80 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="text-[11px] text-ink-soft mt-1">
              {data.totals.paid_count} / {expectedCount} payé{data.totals.paid_count > 1 ? "s" : ""} ({progressPct}%)
            </div>
          </div>

          <div className="card p-4">
            <div className="text-xs text-ink-soft font-medium">Reste à percevoir</div>
            <div className="mt-1">
              <Amount n={data.totals.expected_unpaid_amount} size="md" />
            </div>
            <div className="text-[11px] text-ink-soft mt-2">
              {data.totals.unpaid_count} Skyborn{data.totals.unpaid_count > 1 ? "s" : ""} en attente
            </div>
          </div>

          <div className="card p-4">
            <div className="text-xs text-ink-soft font-medium">Exonérés cette semaine</div>
            <div className="mt-1 font-display text-2xl text-sky-900 dark:text-sky-100">
              {data.totals.exempt_count}
            </div>
            <div className="text-[11px] text-ink-soft mt-2">
              Hors calcul de collecte
            </div>
          </div>

          <div
            className={`card p-4 ${
              data.totals.late_citizens_count > 0
                ? "border-red-300 dark:border-red-500/50 bg-red-50/40 dark:bg-red-950/25"
                : ""
            }`}
          >
            <div className="text-xs font-medium flex items-center gap-1.5 text-ink-soft">
              <AlertTriangle
                className={`h-3.5 w-3.5 ${
                  data.totals.late_citizens_count > 0
                    ? "text-red-600 dark:text-red-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              />
              <span>Retards cumulés</span>
            </div>
            <div
              className={`mt-1 font-display text-2xl ${
                data.totals.late_citizens_count > 0
                  ? "text-red-700 dark:text-red-300"
                  : "text-emerald-700 dark:text-emerald-300"
              }`}
            >
              {data.totals.late_citizens_count > 0
                ? `${data.totals.late_citizens_count} membre${data.totals.late_citizens_count > 1 ? "s" : ""}`
                : "Aucun retard"}
            </div>
            <div className="text-[11px] text-ink-soft mt-2">
              {data.totals.late_citizens_count > 0 ? (
                <span>
                  {nf.format(data.totals.late_total_amount)} Couronnes en retard
                </span>
              ) : (
                <span>
                  Suivi des retards dès le {formatShortWeek(data.late_start_week)}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bannière détaillée des retards d'une semaine à l'autre */}
      {lateRows.length > 0 && (
        <div className="rounded-xl border border-red-300/80 dark:border-red-500/40 bg-red-50/70 dark:bg-red-950/30 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-sm font-display text-red-800 dark:text-red-200">
              <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
              <span>
                {lateRows.length} Skyborn{lateRows.length > 1 ? "s" : ""} avec des impôts en retard sur les semaines précédentes
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFilter(filter === "late" ? "all" : "late")}
              className="btn-danger text-xs py-1"
            >
              {filter === "late" ? "Afficher tout" : "Filtrer les retards"}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {lateRows.map((r) => (
              <div
                key={r.citizen_id}
                className="inline-flex items-center flex-wrap gap-1.5 px-2.5 py-1 rounded-lg bg-white/85 dark:bg-[#190b0d]/80 border border-red-200 dark:border-red-700/50 text-xs"
              >
                <span className="font-semibold text-red-900 dark:text-red-200">
                  {r.name}
                </span>
                <span className="text-red-700/80 dark:text-red-300/80">
                  ({r.late_weeks.length} sem. · {nf.format(r.late_total)} C)
                </span>
                {r.late_weeks.map((lw) => (
                  <button
                    key={lw.week_key}
                    type="button"
                    onClick={() => setWeekKey(lw.week_key)}
                    title={`Aller à la semaine du ${formatShortWeek(lw.week_key)}`}
                    className="px-1.5 py-0.5 rounded bg-red-100 hover:bg-red-200 dark:bg-red-900/60 dark:hover:bg-red-800/80 text-red-800 dark:text-red-200 text-[11px] font-medium cursor-pointer transition-colors"
                  >
                    S. {formatShortWeek(lw.week_key)}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Paramètres de la semaine (gestionnaires) */}
      {canEdit && data && (
        <div className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center flex-wrap gap-2.5">
            <Landmark className="h-4 w-4 text-sky-700 dark:text-sky-400 shrink-0" />
            <span className="text-sm font-medium text-sky-900 dark:text-sky-100">
              Impôt par défaut :
            </span>
            <input
              type="number"
              min={0}
              className="input w-28 py-1 text-sm"
              value={defaultInput}
              onChange={(e) => setDefaultInput(e.target.value)}
            />
            <span className="text-xs text-ink-soft">Couronnes</span>
            <button
              type="button"
              disabled={savingDefault}
              onClick={handleSaveDefault}
              className="btn-primary text-xs py-1.5"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingDefault ? "Enregistrement…" : "Appliquer"}</span>
            </button>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            {absentUnpaidCount > 0 && (
              <button
                type="button"
                disabled={busyAbsents}
                onClick={handleExemptAbsents}
                className="btn-ghost text-xs py-1.5"
              >
                <UserX className="h-3.5 w-3.5" />
                <span>
                  Exonérer les absents ({absentUnpaidCount})
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Filtres & recherche */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un Skyborn…"
          className="input max-w-[250px]"
        />
        <FilterPill active={filter === "all"} onClick={() => setFilter("all")}>
          Tous ({rows.length})
        </FilterPill>
        <FilterPill active={filter === "unpaid"} onClick={() => setFilter("unpaid")}>
          En attente ({data?.totals.unpaid_count ?? 0})
        </FilterPill>
        <FilterPill active={filter === "paid"} onClick={() => setFilter("paid")}>
          Payés ({data?.totals.paid_count ?? 0})
        </FilterPill>
        <FilterPill active={filter === "exempt"} onClick={() => setFilter("exempt")}>
          Exonérés ({data?.totals.exempt_count ?? 0})
        </FilterPill>
        <button
          type="button"
          onClick={() => setFilter("late")}
          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
            filter === "late"
              ? "bg-red-700 text-white border-red-700"
              : "bg-white/70 dark:bg-red-950/40 text-red-800 dark:text-red-300 border-red-300 dark:border-red-700/60 hover:bg-red-50"
          }`}
        >
          <AlertTriangle className="h-3 w-3" />
          En retard ({lateRows.length})
        </button>
      </div>

      {/* Tableau / Liste des Skyborns */}
      {loading ? (
        <div className="card p-8 text-center text-ink-soft">Chargement…</div>
      ) : filtered.length === 0 ? (
        <div className="card p-8 text-center text-ink-soft italic">
          Aucun Skyborn ne correspond à ce filtre.
        </div>
      ) : (
        <div className="card divide-y divide-sky-200/60 dark:divide-sky-800/50 overflow-hidden">
          {filtered.map((row) => {
            const rank = getRank(ranks, row.rank_id);
            const isOverdueThisWeek = Boolean(data?.is_past && row.status === "unpaid");
            const isBusy = busyCitizenId === row.citizen_id;
            const isEditing = editingRowId === row.citizen_id;

            return (
              <div
                key={row.citizen_id}
                className={`p-4 flex flex-col gap-2.5 transition-colors ${
                  row.late_weeks.length > 0 || isOverdueThisWeek
                    ? "bg-red-50/35 dark:bg-red-950/15"
                    : ""
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Identité + badges */}
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display text-base text-sky-900 dark:text-sky-100">
                        {row.name}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] border ${getRankBadgeClass(rank.color)}`}
                      >
                        {rank.name}
                      </span>
                      {row.is_absent && (
                        <span
                          title={row.absence_note ?? "Absent"}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-600/40"
                        >
                          <UserX className="h-3 w-3" />
                          Absent
                        </span>
                      )}

                      {/* Statut de la semaine affichée */}
                      {row.status === "paid" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-200 dark:border-emerald-600/40">
                          <CheckCircle2 className="h-3 w-3" />
                          Payé
                          {row.paid_at ? ` · ${formatDate(row.paid_at)}` : ""}
                        </span>
                      ) : row.status === "exempt" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-purple-100 text-purple-800 border border-purple-300 dark:bg-purple-900/40 dark:text-purple-200 dark:border-purple-600/40">
                          <ShieldOff className="h-3 w-3" />
                          Exonéré
                        </span>
                      ) : isOverdueThisWeek ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-800 border border-red-300 dark:bg-red-900/50 dark:text-red-200 dark:border-red-600/50">
                          <AlertTriangle className="h-3 w-3" />
                          En retard
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-600/40">
                          <Clock className="h-3 w-3" />
                          En attente
                        </span>
                      )}
                    </div>

                    {/* Retards des semaines précédentes */}
                    {row.late_weeks.length > 0 && (
                      <div className="flex items-center flex-wrap gap-1.5 text-xs">
                        <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-300 font-medium">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {row.late_weeks.length} semaine{row.late_weeks.length > 1 ? "s" : ""} de retard ({nf.format(row.late_total)} C) :
                        </span>
                        {row.late_weeks.map((lw) => (
                          <button
                            key={lw.week_key}
                            type="button"
                            onClick={() => setWeekKey(lw.week_key)}
                            className="px-1.5 py-0.5 rounded bg-red-100 hover:bg-red-200 dark:bg-red-900/50 dark:hover:bg-red-800/70 text-red-800 dark:text-red-200 text-[11px] font-medium cursor-pointer transition-colors"
                          >
                            S. {formatShortWeek(lw.week_key)} ({nf.format(lw.amount)} C)
                          </button>
                        ))}
                      </div>
                    )}

                    {row.note && (
                      <div className="text-xs italic text-ink-soft">
                        Note : {row.note}
                      </div>
                    )}
                  </div>

                  {/* Montant + actions */}
                  <div className="flex items-center flex-wrap gap-2 shrink-0">
                    <div className="text-right mr-1">
                      {row.status === "exempt" ? (
                        <span className="text-xs italic text-ink-soft">0 C</span>
                      ) : (
                        <div className="flex items-center gap-1">
                          <Amount n={row.amount} size="sm" />
                          {row.has_custom_amount && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200">
                              ajusté
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSetStatus(row, "paid")}
                          title="Marquer comme payé"
                          className={`px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                            row.status === "paid"
                              ? "bg-emerald-600 text-white border-emerald-600 font-medium"
                              : "bg-white/70 dark:bg-sky-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300/70 dark:border-emerald-700/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/60"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Payé</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSetStatus(row, "unpaid")}
                          title="Marquer en attente"
                          className={`px-2 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                            row.status === "unpaid"
                              ? "bg-amber-600 text-white border-amber-600 font-medium"
                              : "bg-white/70 dark:bg-sky-950/60 text-amber-800 dark:text-amber-300 border-amber-300/70 dark:border-amber-700/60 hover:bg-amber-50 dark:hover:bg-amber-950/60"
                          }`}
                        >
                          Attente
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSetStatus(row, "exempt")}
                          title="Exonérer cette semaine"
                          className={`px-2 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                            row.status === "exempt"
                              ? "bg-purple-600 text-white border-purple-600 font-medium"
                              : "bg-white/70 dark:bg-sky-950/60 text-purple-800 dark:text-purple-300 border-purple-300/70 dark:border-purple-700/60 hover:bg-purple-50 dark:hover:bg-purple-950/60"
                          }`}
                        >
                          Exonéré
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            isEditing
                              ? setEditingRowId(null)
                              : startInlineEdit(row)
                          }
                          title="Ajuster le montant ou la note"
                          className="btn-ghost p-1.5"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Édition inline montant + note */}
                {canEdit && isEditing && (
                  <div className="pt-2 border-t border-sky-200/60 dark:border-sky-800/50 flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <label className="text-xs text-ink-soft">Montant :</label>
                      <input
                        type="number"
                        min={0}
                        disabled={row.status === "exempt"}
                        className="input w-24 py-1 text-xs"
                        value={editAmount}
                        onChange={(e) => setEditAmount(e.target.value)}
                      />
                    </div>
                    <input
                      type="text"
                      className="input flex-1 min-w-[180px] py-1 text-xs"
                      placeholder="Note optionnelle (ex: paiement partiel, motif d'exonération…)"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => saveInlineEdit(row)}
                      className="btn-primary text-xs py-1"
                    >
                      <Save className="h-3.5 w-3.5" /> Enregistrer
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingRowId(null)}
                      className="btn-ghost p-1"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
        active
          ? "bg-sky-700 text-white border-sky-700"
          : "bg-white/70 text-sky-800 border-sky-300/70 hover:bg-white"
      }`}
    >
      {children}
    </button>
  );
}
