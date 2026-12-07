import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Award,
  BookOpen,
  CalendarOff,
  History,
  Minus,
  Pencil,
  Plus,
  Radio,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import {
  createCitizen,
  createRank,
  deleteCitizen,
  deleteRank,
  fetchCitizenPoints,
  fetchCitizens,
  fetchRoleOptions,
  fetchUserOptions,
  mutateCitizenPoints,
  updateCitizen,
  updateRank,
  type RoleOption,
  type UserOption,
} from "@/lib/api";
import {
  getNextRank,
  getPrevRank,
  getRank,
  getRankBadgeClass,
  RANK_COLOR_OPTIONS,
  type RankId,
  type RankInfo,
} from "@/lib/ranks";
import { formatDate } from "@/lib/format";
import type { Citizen, CitizenPointsResponse } from "@/types";
import { InlineConfirmButton, showToastMessage } from "./InlineConfirmButton";

interface Props {
  ranks: RankInfo[];
  refreshKey?: number;
  onRanksChanged: () => Promise<void>;
  canEdit: boolean;
  canViewPoints: boolean;
  canEditPoints: boolean;
  canEditRanks: boolean;
  canManageRoles: boolean;
}

const nf = new Intl.NumberFormat("fr-FR");

export function CitizensPage({
  ranks,
  refreshKey = 0,
  onRanksChanged,
  canEdit,
  canViewPoints,
  canEditPoints,
  canEditRanks,
  canManageRoles,
}: Props) {
  const [citizens, setCitizens] = useState<Citizen[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Citizen | "new" | null>(null);
  const [editingRank, setEditingRank] = useState<RankInfo | "new" | null>(null);
  const [pointsTarget, setPointsTarget] = useState<Citizen | null>(null);
  const [showRankGuide, setShowRankGuide] = useState(false);

  const [query, setQuery] = useState("");
  const [rankFilter, setRankFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [presenceFilter, setPresenceFilter] = useState<"all" | "active" | "absent">("all");

  const showPointsCol = canViewPoints || canEditPoints;

  async function refresh() {
    setLoading(true);
    setCitizens(await fetchCitizens());
    setLoading(false);
  }
  useEffect(() => {
    void refresh();
  }, [refreshKey]);

  async function handleDelete(c: Citizen) {
    await deleteCitizen(c.id);
    await refresh();
  }

  async function handleDeleteRank(r: RankInfo) {
    const res = await deleteRank(r.id);
    if ("error" in res) {
      showToastMessage(res.error);
      return;
    }
    await Promise.all([onRanksChanged(), refresh()]);
  }

  async function handleToggleAbsent(c: Citizen) {
    await updateCitizen(c.id, {
      is_absent: !c.is_absent,
      absence_note: !c.is_absent ? c.absence_note : null,
    });
    await refresh();
  }

  const counts = useMemo(() => {
    let eligible = 0;
    let demote = 0;
    let absent = 0;
    for (const c of citizens) {
      if (c.rank_status === "eligible") eligible++;
      if (c.rank_status === "demote") demote++;
      if (c.is_absent) absent++;
    }
    return { eligible, demote, absent };
  }, [citizens]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return citizens.filter((c) => {
      if (rankFilter !== "all" && c.rank_id !== rankFilter) return false;
      if (presenceFilter === "absent" && !c.is_absent) return false;
      if (presenceFilter === "active" && c.is_absent) return false;
      if (showPointsCol && statusFilter !== "all" && c.rank_status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const rankName = getRank(ranks, c.rank_id).name;
      const h = `${c.name} ${rankName} ${c.title ?? ""} ${c.roles.join(" ")} ${c.bipeur ?? ""} ${c.discord_id ?? ""} ${c.absence_note ?? ""}`.toLowerCase();
      return h.includes(q);
    });
  }, [citizens, ranks, query, rankFilter, presenceFilter, statusFilter, showPointsCol]);

  const colCount = 5 + (showPointsCol ? 1 : 0) + (canEdit || showPointsCol ? 1 : 0);

  return (
    <section className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-sky-gradient tracking-wider title-shimmer">
            Registre des Skyborns
          </h1>
          <p className="text-ink-soft italic mt-1">
            Membres de la nation, rangs et rôles.
          </p>
        </div>
        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowRankGuide((v) => !v)}
            className="btn-ghost"
          >
            <BookOpen className="h-4 w-4" />
            <span>Grille des rangs</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => setEditing("new")}
              className="btn-gold"
            >
              <Plus className="h-4 w-4" />
              <span>Nouveau Skyborn</span>
            </button>
          )}
        </div>
      </div>

      {/* Grille des rangs dépliable et modifiable */}
      <AnimatePresence>
        {showRankGuide && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden mt-4"
          >
            <div className="card-gold p-4">
              <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-gold-700" />
                  <h2 className="font-display text-lg text-gold-gradient tracking-wider">
                    Grille des Rangs
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {canEditRanks && (
                    <button
                      type="button"
                      onClick={() => setEditingRank("new")}
                      className="btn-primary text-xs py-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Nouveau rang</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowRankGuide(false)}
                    className="text-sky-700/70 hover:text-sky-900 p-1"
                    aria-label="Fermer la grille"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto fancy-scroll">
                <table className="data-table text-sm">
                  <thead>
                    <tr>
                      <th className="w-12">#</th>
                      <th>Rang</th>
                      {(showPointsCol || canEditRanks) && <th>Points requis</th>}
                      <th>Missions</th>
                      <th>Condition supplémentaire</th>
                      <th>Débloque</th>
                      {canEditRanks && <th className="w-24 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {ranks.map((r, idx) => (
                      <tr key={r.id}>
                        <td className="text-xs text-ink-soft">{idx + 1}</td>
                        <td>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs border ${getRankBadgeClass(r.color)}`}
                          >
                            {r.name}
                          </span>
                        </td>
                        {(showPointsCol || canEditRanks) && (
                          <td className="font-display font-semibold text-gold-700 whitespace-nowrap">
                            {r.points_required != null
                              ? `${nf.format(r.points_required)} pts`
                              : "—"}
                          </td>
                        )}
                        <td className="text-ink-soft whitespace-nowrap">
                          {r.missions_required}
                        </td>
                        <td className="text-ink-soft">
                          {r.extra_condition || "—"}
                        </td>
                        <td className="text-ink">{r.unlocks || "—"}</td>
                        {canEditRanks && (
                          <td className="text-right">
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingRank(r)}
                                className="btn-ghost p-1.5"
                                title="Modifier ce rang"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <InlineConfirmButton
                                onConfirm={() => handleDeleteRank(r)}
                                disabled={ranks.length <= 1}
                                className="btn-danger p-1.5 disabled:opacity-40"
                                title="Supprimer ce rang"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </InlineConfirmButton>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filtres */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un Skyborn, rôle…"
          className="input max-w-[240px]"
        />
        <select
          className="select max-w-[180px]"
          value={rankFilter}
          onChange={(e) => setRankFilter(e.target.value)}
        >
          <option value="all">Tous les rangs</option>
          {ranks.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>

        <select
          className="select max-w-[170px]"
          value={presenceFilter}
          onChange={(e) =>
            setPresenceFilter(e.target.value as "all" | "active" | "absent")
          }
        >
          <option value="all">Tous ({citizens.length})</option>
          <option value="active">Actifs ({citizens.length - counts.absent})</option>
          <option value="absent">Absents ({counts.absent})</option>
        </select>

        {showPointsCol && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <FilterPill
              active={statusFilter === "all"}
              onClick={() => setStatusFilter("all")}
            >
              Tous ({citizens.length})
            </FilterPill>
            <FilterPill
              active={statusFilter === "eligible"}
              onClick={() => setStatusFilter("eligible")}
              tone="emerald"
            >
              Éligibles ({counts.eligible})
            </FilterPill>
            <FilterPill
              active={statusFilter === "demote"}
              onClick={() => setStatusFilter("demote")}
              tone="red"
            >
              À rétrograder ({counts.demote})
            </FilterPill>
          </div>
        )}
      </div>

      <hr className="section-divider" />

      <div className="card overflow-hidden">
        <div className="overflow-x-auto fancy-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Skyborn</th>
                <th>Rang</th>
                <th>Rôle(s)</th>
                <th>Bipeur</th>
                <th>Missions</th>
                {showPointsCol && <th>Points & Statut</th>}
                {(canEdit || showPointsCol) && (
                  <th className="w-40 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={colCount} className="text-center text-ink-soft py-6">
                    Chargement…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={colCount}
                    className="text-center text-ink-soft py-6 italic"
                  >
                    Aucun Skyborn ne correspond à ces critères.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const rank = getRank(ranks, c.rank_id);
                  const nextRank = getNextRank(ranks, c.rank_id);
                  // Si un compte Discord est lié, les rôles viennent directement de l'Admin (source unique)
                  const effectiveRoles = c.discord_id
                    ? c.roles
                    : c.title
                      ? [c.title]
                      : [];

                  return (
                    <tr key={c.id} className={c.is_absent ? "opacity-75" : undefined}>
                      <td>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium">{c.name}</span>
                          {c.is_absent && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-amber-100 text-amber-800 border border-amber-300 font-medium"
                              title={c.absence_note || "Membre absent"}
                            >
                              <CalendarOff className="h-3 w-3" />
                              Absent
                            </span>
                          )}
                        </div>
                        {c.is_absent && c.absence_note && (
                          <div className="text-xs text-gold-700 italic max-w-xs truncate">
                            {c.absence_note}
                          </div>
                        )}
                        {c.notes && (
                          <div className="text-xs text-ink-soft max-w-xs truncate">
                            {c.notes}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs border ${getRankBadgeClass(rank.color)}`}
                        >
                          {rank.name}
                        </span>
                      </td>
                      <td>
                        {effectiveRoles.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {effectiveRoles.map((roleName) => (
                              <span key={roleName} className="badge-gold badge text-xs">
                                {roleName}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-ink-soft/60 text-sm">—</span>
                        )}
                      </td>
                      <td>
                        {c.bipeur ? (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(c.bipeur!).catch(() => {});
                              showToastMessage(`Bipeur copié : ${c.bipeur}`);
                            }}
                            title="Cliquer pour copier le bipeur"
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono bg-sky-100/80 dark:bg-sky-900/50 text-sky-900 dark:text-sky-100 border border-sky-300/70 dark:border-sky-600/50 hover:bg-sky-200/70 dark:hover:bg-sky-800/60 transition-colors cursor-pointer"
                          >
                            <Radio className="h-3 w-3 text-sky-600 dark:text-sky-400 shrink-0" />
                            <span>{c.bipeur}</span>
                          </button>
                        ) : (
                          <span className="text-ink-soft/60 text-sm">—</span>
                        )}
                      </td>
                      <td className="text-sm">
                        <span className="font-medium">{c.missions_completed}</span>
                        {nextRank && (
                          <span className="text-xs text-ink-soft">
                            {" "}
                            / {nextRank.missions_required}
                          </span>
                        )}
                      </td>
                      {showPointsCol && (
                        <td>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-display font-semibold text-sky-900">
                              {nf.format(c.points ?? 0)} pts
                            </span>
                            {c.rank_status === "eligible" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-800 border border-emerald-300 font-medium">
                                <ArrowUpCircle className="h-3 w-3" />
                                Éligible{nextRank ? ` → ${nextRank.name}` : ""}
                              </span>
                            )}
                            {c.rank_status === "demote" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-800 border border-red-300 font-medium">
                                <AlertTriangle className="h-3 w-3" />
                                À rétrograder
                              </span>
                            )}
                          </div>
                          {nextRank &&
                            nextRank.points_required != null &&
                            nextRank.points_required > 0 &&
                            c.points !== null && (
                              <div className="mt-1 flex items-center gap-2">
                                <div className="h-1.5 w-28 bg-sky-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      c.rank_status === "demote"
                                        ? "bg-red-500"
                                        : c.rank_status === "eligible"
                                          ? "bg-emerald-500"
                                          : "bg-sky-500"
                                    }`}
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        Math.max(
                                          0,
                                          Math.round(
                                            (c.points / nextRank.points_required) *
                                              100,
                                          ),
                                        ),
                                      )}%`,
                                    }}
                                  />
                                </div>
                                <span className="text-[11px] text-ink-soft">
                                  / {nf.format(nextRank.points_required)}
                                </span>
                              </div>
                            )}
                        </td>
                      )}
                      {(canEdit || showPointsCol) && (
                        <td className="text-right">
                          <div className="inline-flex gap-1.5">
                            {showPointsCol && (
                              <button
                                type="button"
                                onClick={() => setPointsTarget(c)}
                                className="btn-ghost"
                                title="Points & Historique"
                              >
                                <History className="h-3.5 w-3.5" />
                                <span className="hidden md:inline text-xs">
                                  Points
                                </span>
                              </button>
                            )}
                            {canEdit && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleToggleAbsent(c)}
                                  className="btn-ghost"
                                  title={
                                    c.is_absent
                                      ? "Marquer comme revenu"
                                      : "Marquer comme absent"
                                  }
                                >
                                  {c.is_absent ? (
                                    <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                                  ) : (
                                    <CalendarOff className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditing(c)}
                                  className="btn-ghost"
                                  aria-label="Modifier"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <InlineConfirmButton
                                  onConfirm={() => handleDelete(c)}
                                  className="btn-danger"
                                  ariaLabel="Supprimer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </InlineConfirmButton>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AnimatePresence>
        {editing && (
          <CitizenFormModal
            citizen={editing === "new" ? null : editing}
            ranks={ranks}
            canManageRoles={canManageRoles}
            onClose={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              await refresh();
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editingRank && (
          <RankFormModal
            rank={editingRank === "new" ? null : editingRank}
            defaultOrder={ranks.length}
            onClose={() => setEditingRank(null)}
            onSaved={async () => {
              setEditingRank(null);
              await Promise.all([onRanksChanged(), refresh()]);
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pointsTarget && (
          <PointsHistoryModal
            citizen={pointsTarget}
            ranks={ranks}
            canEditPoints={canEditPoints}
            onClose={() => setPointsTarget(null)}
            onUpdated={async () => {
              const updatedList = await fetchCitizens();
              setCitizens(updatedList);
              const fresh = updatedList.find((x) => x.id === pointsTarget.id);
              if (fresh) setPointsTarget(fresh);
            }}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

function FilterPill({
  active,
  onClick,
  tone = "sky",
  children,
}: {
  active: boolean;
  onClick: () => void;
  tone?: "sky" | "emerald" | "red";
  children: React.ReactNode;
}) {
  const activeStyles =
    tone === "emerald"
      ? "bg-emerald-600 text-white border-emerald-600"
      : tone === "red"
        ? "bg-red-600 text-white border-red-600"
        : "bg-sky-700 text-white border-sky-700";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${
        active
          ? activeStyles
          : "bg-white/70 text-sky-800 border-sky-300/70 hover:bg-white"
      }`}
    >
      {children}
    </button>
  );
}

/* =========================================================
   MODAL ÉDITION / CRÉATION D'UN RANG DE LA GRILLE
   ========================================================= */

function RankFormModal({
  rank,
  defaultOrder,
  onClose,
  onSaved,
}: {
  rank: RankInfo | null;
  defaultOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(rank?.name ?? "");
  const [sortOrder, setSortOrder] = useState(
    rank ? String(rank.sort_order) : String(defaultOrder),
  );
  const [pointsRequired, setPointsRequired] = useState(
    rank?.points_required != null ? String(rank.points_required) : "0",
  );
  const [missionsRequired, setMissionsRequired] = useState(
    rank ? String(rank.missions_required) : "0",
  );
  const [extraCondition, setExtraCondition] = useState(
    rank?.extra_condition ?? "",
  );
  const [unlocks, setUnlocks] = useState(rank?.unlocks ?? "");
  const [color, setColor] = useState(rank?.color ?? "sky");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    if (!name.trim()) {
      setError("Le nom du rang est requis.");
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      name: name.trim(),
      sort_order: Number(sortOrder) || 0,
      points_required: Math.max(0, Number(pointsRequired) || 0),
      missions_required: Math.max(0, Number(missionsRequired) || 0),
      extra_condition: extraCondition.trim() || undefined,
      unlocks: unlocks.trim() || undefined,
      color,
    };

    const res = rank
      ? await updateRank(rank.id, payload)
      : await createRank(payload);

    if ("error" in res) {
      setError(res.error);
      setSaving(false);
      return;
    }
    onSaved();
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[65] flex items-center justify-center bg-sky-900/40 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 20, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.95, y: 20, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="card relative w-full max-w-lg max-h-[90vh] flex flex-col p-0"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-full text-sky-700/70 hover:bg-sky-50 z-10"
        >
          <X className="h-4 w-4" />
        </button>

        <header className="px-6 pt-6 pb-3 border-b border-sky-200">
          <h2 className="font-display text-2xl text-sky-gradient tracking-wider">
            {rank ? `Modifier le rang « ${rank.name} »` : "Nouveau rang"}
          </h2>
        </header>

        <div className="flex-1 min-h-0 overflow-auto p-6 space-y-3 fancy-scroll">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="label">Nom du rang *</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Aspirant, Hérault…"
                autoFocus
              />
            </div>
            <div>
              <label className="label">Ordre</label>
              <input
                type="number"
                className="input"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Points requis</label>
              <input
                type="number"
                min={0}
                className="input"
                value={pointsRequired}
                onChange={(e) => setPointsRequired(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Missions requises</label>
              <input
                type="number"
                min={0}
                className="input"
                value={missionsRequired}
                onChange={(e) => setMissionsRequired(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label">Condition supplémentaire</label>
            <textarea
              className="textarea"
              rows={2}
              value={extraCondition}
              onChange={(e) => setExtraCondition(e.target.value)}
              placeholder="Ex: 3 missions + Avoir assisté à une réunion politique"
            />
          </div>

          <div>
            <label className="label">Débloque</label>
            <textarea
              className="textarea"
              rows={2}
              value={unlocks}
              onChange={(e) => setUnlocks(e.target.value)}
              placeholder="Ex: Peut avoir des missions personnalisées"
            />
          </div>

          <div>
            <label className="label">Couleur du badge</label>
            <div className="flex flex-wrap gap-1.5">
              {RANK_COLOR_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setColor(opt.value)}
                  className={`px-2.5 py-1 rounded-full text-xs border transition-all ${
                    opt.badgeClass
                  } ${
                    color === opt.value
                      ? "ring-2 ring-sky-600 ring-offset-1"
                      : "opacity-75 hover:opacity-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
              {error}
            </div>
          )}
        </div>

        <footer className="px-6 py-4 border-t border-sky-200 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">
            Annuler
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn-primary"
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
}

/* =========================================================
   MODAL POINTS & HISTORIQUE
   ========================================================= */

function PointsHistoryModal({
  citizen,
  ranks,
  canEditPoints,
  onClose,
  onUpdated,
}: {
  citizen: Citizen;
  ranks: RankInfo[];
  canEditPoints: boolean;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}) {
  const [data, setData] = useState<CitizenPointsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"add" | "remove" | "set">("add");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadHistory() {
    setLoading(true);
    setData(await fetchCitizenPoints(citizen.id));
    setLoading(false);
  }

  useEffect(() => {
    void loadHistory();
  }, [citizen.id]);

  const currentRank = getRank(ranks, data?.rank_id ?? citizen.rank_id);
  const nextRank = getNextRank(ranks, currentRank.id);
  const prevRank = getPrevRank(ranks, currentRank.id);
  const currentPoints = data?.points ?? citizen.points ?? 0;
  const status = data?.rank_status ?? citizen.rank_status ?? "ok";

  async function handlePointSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed < 0 || (mode !== "set" && parsed <= 0)) {
      setError("Indique un nombre de points valide.");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await mutateCitizenPoints(citizen.id, {
      mode,
      amount: Math.round(parsed),
      reason: reason.trim() || undefined,
    });
    if ("error" in res) {
      setError(res.error);
      setSaving(false);
      return;
    }
    setAmount("");
    setReason("");
    setSaving(false);
    await Promise.all([loadHistory(), onUpdated()]);
  }

  async function handleRankChange(newRankId: RankId) {
    setSaving(true);
    await updateCitizen(citizen.id, { rank_id: newRankId });
    setSaving(false);
    await Promise.all([loadHistory(), onUpdated()]);
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-sky-900/40 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 20, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.95, y: 20, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="card relative w-full max-w-2xl max-h-[90vh] flex flex-col p-0"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-full text-sky-700/70 hover:bg-sky-50 z-10"
        >
          <X className="h-4 w-4" />
        </button>

        <header className="px-6 pt-6 pb-4 border-b border-sky-200">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-display text-2xl text-sky-gradient tracking-wider">
              {citizen.name}
            </h2>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs border ${getRankBadgeClass(currentRank.color)}`}
            >
              {currentRank.name}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-3 flex-wrap">
            <span className="font-display text-xl text-gold-gradient">
              {nf.format(currentPoints)} pts
            </span>
            <span className="text-xs text-ink-soft">
              · {citizen.missions_completed} mission
              {citizen.missions_completed > 1 ? "s" : ""} terminée
              {citizen.missions_completed > 1 ? "s" : ""}
            </span>
            {status === "eligible" && nextRank && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-800 border border-emerald-300 font-medium">
                <ArrowUpCircle className="h-3.5 w-3.5" />
                Éligible au rang {nextRank.name}
              </span>
            )}
            {status === "demote" && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs bg-red-100 text-red-800 border border-red-300 font-medium">
                <AlertTriangle className="h-3.5 w-3.5" />
                Sous le seuil (
                {nf.format(currentRank.points_required ?? 0)} pts) — À rétrograder
              </span>
            )}
          </div>

          {nextRank && (
            <div className="mt-3 p-2.5 rounded-lg bg-sky-50/80 border border-sky-200/80 text-xs text-ink-soft">
              <span className="font-semibold text-sky-900">
                Prochain palier ({nextRank.name}
                {nextRank.points_required != null
                  ? ` — ${nf.format(nextRank.points_required)} pts`
                  : ""}
                ) :
              </span>{" "}
              {nextRank.extra_condition || "Aucune condition supplémentaire"}
            </div>
          )}

          {canEditPoints && (
            <div className="mt-3 flex items-center gap-2 flex-wrap">
              {status === "eligible" && nextRank && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleRankChange(nextRank.id)}
                  className="btn-gold text-xs py-1.5"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Valider promotion → {nextRank.name}
                </button>
              )}
              {status === "demote" && prevRank && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleRankChange(prevRank.id)}
                  className="btn-danger text-xs py-1.5"
                >
                  <ArrowDownCircle className="h-3.5 w-3.5" />
                  Rétrograder → {prevRank.name}
                </button>
              )}
              <div className="flex items-center gap-1.5 ml-auto">
                <span className="text-xs text-ink-soft">Rang manuel :</span>
                <select
                  className="select py-1 text-xs w-auto"
                  value={currentRank.id}
                  disabled={saving}
                  onChange={(e) => handleRankChange(e.target.value as RankId)}
                >
                  {ranks.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </header>

        <div className="flex-1 min-h-0 overflow-auto p-6 space-y-5 fancy-scroll">
          {canEditPoints && (
            <form
              onSubmit={handlePointSubmit}
              className="p-4 rounded-xl bg-white/80 border border-sky-200 space-y-3"
            >
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setMode("add")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    mode === "add"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-sky-800 border-sky-200 hover:bg-sky-50"
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" /> Ajouter
                </button>
                <button
                  type="button"
                  onClick={() => setMode("remove")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    mode === "remove"
                      ? "bg-red-600 text-white border-red-600"
                      : "bg-white text-sky-800 border-sky-200 hover:bg-sky-50"
                  }`}
                >
                  <Minus className="h-3.5 w-3.5" /> Retirer
                </button>
                <button
                  type="button"
                  onClick={() => setMode("set")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    mode === "set"
                      ? "bg-sky-700 text-white border-sky-700"
                      : "bg-white text-sky-800 border-sky-200 hover:bg-sky-50"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" /> Définir le total
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="label text-xs">
                    {mode === "set" ? "Nouveau total" : "Points"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    className="input"
                    placeholder={mode === "set" ? String(currentPoints) : "Ex: 150"}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="label text-xs">Motif (recommandé)</label>
                  <input
                    type="text"
                    className="input"
                    placeholder="Ex: Aide volontaire, Participation réunion…"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>
              </div>

              {error && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
                  {error}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary text-sm"
                >
                  {saving ? "Application…" : "Appliquer"}
                </button>
              </div>
            </form>
          )}

          <div>
            <h3 className="font-display text-sm uppercase tracking-wider text-sky-800 mb-2">
              Historique des points
            </h3>
            {loading ? (
              <div className="text-center text-ink-soft py-4 text-sm">
                Chargement…
              </div>
            ) : !data || data.history.length === 0 ? (
              <div className="text-center text-ink-soft italic py-4 text-sm">
                Aucun mouvement de points enregistré pour ce Skyborn.
              </div>
            ) : (
              <div className="space-y-2">
                {data.history.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg bg-white/75 border border-sky-200/70"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-ink">
                        {h.reason || "Mouvement de points"}
                      </div>
                      <div className="text-xs text-ink-soft">
                        {formatDate(h.created_at)}
                        {h.created_by_name ? ` · par ${h.created_by_name}` : ""}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-display font-semibold ${
                          h.delta > 0
                            ? "text-emerald-700"
                            : h.delta < 0
                              ? "text-red-700"
                              : "text-ink-soft"
                        }`}
                      >
                        {h.delta > 0 ? `+${nf.format(h.delta)}` : nf.format(h.delta)} pts
                      </div>
                      <div className="text-[11px] text-ink-soft">
                        Solde : {nf.format(h.balance_after)} pts
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* =========================================================
   MODAL CRÉATION / ÉDITION SKYBORN
   ========================================================= */

function CitizenFormModal({
  citizen,
  ranks,
  canManageRoles,
  onClose,
  onSaved,
}: {
  citizen: Citizen | null;
  ranks: RankInfo[];
  canManageRoles: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(citizen?.name ?? "");
  const [rankId, setRankId] = useState<RankId>(
    citizen?.rank_id ?? ranks[0]?.id ?? "citoyen",
  );
  const [title, setTitle] = useState(citizen?.title ?? "");
  const [discordId, setDiscordId] = useState(citizen?.discord_id ?? "");
  const [selectedRoleIds, setSelectedRoleIds] = useState<Set<string>>(
    new Set(citizen?.role_ids ?? []),
  );
  const [isAbsent, setIsAbsent] = useState(citizen?.is_absent ?? false);
  const [absenceNote, setAbsenceNote] = useState(citizen?.absence_note ?? "");
  const [bipeur, setBipeur] = useState(citizen?.bipeur ?? "");
  const [notes, setNotes] = useState(citizen?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [users, setUsers] = useState<UserOption[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [u, r] = await Promise.all([fetchUserOptions(), fetchRoleOptions()]);
      if (!cancelled) {
        setUsers(u);
        setRoles(r);
        setOptionsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function toggleRoleId(rid: string) {
    setSelectedRoleIds((prev) => {
      const next = new Set(prev);
      if (next.has(rid)) next.delete(rid);
      else next.add(rid);
      return next;
    });
  }

  async function handleSave() {
    if (!name.trim()) {
      setError("Le nom est requis.");
      return;
    }
    setSaving(true);
    setError(null);
    const trimmedDiscord = discordId.trim() || undefined;
    const payload = {
      name: name.trim(),
      rank_id: rankId,
      is_absent: isAbsent,
      absence_note: isAbsent ? absenceNote.trim() || undefined : undefined,
      bipeur: bipeur.trim() || undefined,
      title: trimmedDiscord ? undefined : title.trim() || undefined,
      discord_id: trimmedDiscord,
      role_ids:
        trimmedDiscord && canManageRoles ? [...selectedRoleIds] : undefined,
      notes: notes.trim() || undefined,
    };
    if (citizen) {
      await updateCitizen(citizen.id, {
        ...payload,
        bipeur: bipeur.trim() || null,
      });
    } else {
      const res = await createCitizen(payload);
      if ("error" in res) {
        setError(res.error);
        setSaving(false);
        return;
      }
    }
    onSaved();
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-sky-900/40 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 20, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.95, y: 20, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="card relative w-full max-w-lg max-h-[90vh] overflow-auto fancy-scroll p-6"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-full text-sky-700/70 hover:bg-sky-50"
        >
          <X className="h-4 w-4" />
        </button>
        <h2 className="font-display text-2xl text-sky-gradient tracking-wider">
          {citizen ? "Modifier un Skyborn" : "Nouveau Skyborn"}
        </h2>
        <hr className="section-divider" />
        <div className="space-y-3">
          <div>
            <label className="label">Nom *</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <div>
            <label className="label">Rang (indicatif)</label>
            <select
              className="select"
              value={rankId}
              onChange={(e) => setRankId(e.target.value as RankId)}
            >
              {ranks.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Compte Discord lié</label>
            <select
              className="select"
              value={discordId}
              onChange={(e) => setDiscordId(e.target.value)}
              disabled={optionsLoading}
            >
              <option value="">— Aucun —</option>
              {discordId &&
                !users.some((u) => u.discord_id === discordId) && (
                  <option value={discordId}>
                    {discordId} (non connecté)
                  </option>
                )}
              {users.map((u) => (
                <option key={u.discord_id} value={u.discord_id}>
                  {u.username}
                </option>
              ))}
            </select>
            <p className="text-xs text-ink-soft mt-1 italic">
              Lie le compte Discord pour afficher automatiquement ses rôles admin
              et lui donner accès à ses missions.
            </p>
          </div>
          <div>
            <label className="label">Rôle(s) & permissions</label>
            {discordId ? (
              canManageRoles ? (
                <div className="p-2.5 rounded-xl border border-sky-200 bg-white/70 space-y-1.5 max-h-40 overflow-auto fancy-scroll">
                  {optionsLoading ? (
                    <div className="text-xs text-ink-soft">Chargement…</div>
                  ) : roles.length === 0 ? (
                    <div className="text-xs italic text-ink-soft">
                      Aucun rôle créé dans l'Admin.
                    </div>
                  ) : (
                    roles.map((r) => (
                      <label
                        key={r.id}
                        className="flex items-center gap-2 text-sm cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedRoleIds.has(r.id)}
                          onChange={() => toggleRoleId(r.id)}
                          className="accent-sky-600 h-4 w-4"
                        />
                        <span>{r.name}</span>
                      </label>
                    ))
                  )}
                </div>
              ) : (
                <p className="text-xs text-ink-soft italic">
                  Les rôles de ce compte Discord se gèrent dans l'Admin.
                </p>
              )
            ) : (
              <>
                <select
                  className="select"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={optionsLoading}
                >
                  <option value="">— Aucun —</option>
                  {title && !roles.some((r) => r.name === title) && (
                    <option value={title}>{title} (ancien)</option>
                  )}
                  {roles.map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-ink-soft mt-1 italic">
                  Aucun compte Discord lié : rôle indicatif en attendant sa
                  connexion.
                </p>
              </>
            )}
          </div>
          <div className="p-3 rounded-xl bg-white/60 border border-sky-200/80 space-y-2">
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer font-medium">
              <input
                type="checkbox"
                checked={isAbsent}
                onChange={(e) => setIsAbsent(e.target.checked)}
                className="accent-amber-600 h-4 w-4"
              />
              <CalendarOff className="h-3.5 w-3.5 text-gold-700" />
              <span>Marquer comme absent</span>
            </label>
            {isAbsent && (
              <input
                className="input text-sm"
                value={absenceNote}
                onChange={(e) => setAbsenceNote(e.target.value)}
                placeholder="Motif ou date de retour prévue (optionnel)…"
              />
            )}
          </div>
          <div>
            <label className="label flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
              <span>Bipeur</span>
            </label>
            <input
              className="input"
              value={bipeur}
              onChange={(e) => setBipeur(e.target.value)}
              placeholder="Ex: 402, #12, Fréquence…"
            />
          </div>
          <div>
            <label className="label">Notes</label>
            <textarea
              className="textarea"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
              {error}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-ghost">
              Annuler
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="btn-primary"
            >
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
