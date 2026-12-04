import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Calendar,
  CheckCircle2,
  Coins,
  Compass,
  Lock,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  ScrollText,
  Sparkles,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  createMission,
  deleteMission,
  fetchCitizens,
  fetchMissions,
  joinMission,
  leaveMission,
  updateMission,
} from "@/lib/api";
import { dateInputValue, formatDate, parseDateInput } from "@/lib/format";
import { getRank, getRankBadgeClass, type RankId, type RankInfo } from "@/lib/ranks";
import type { Citizen, Mission, MissionStatus } from "@/types";
import { Amount } from "./Amount";
import { InlineConfirmButton } from "./InlineConfirmButton";

interface Props {
  ranks: RankInfo[];
  canViewAll: boolean;
  canManage: boolean;
  canConfidential: boolean;
  canViewPoints: boolean;
}

const STATUS_META: Record<
  MissionStatus,
  { label: string; badgeClass: string }
> = {
  open: {
    label: "Ouverte",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-300",
  },
  in_progress: {
    label: "En cours",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
  },
  completed: {
    label: "Terminée",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
  failed: {
    label: "Échouée",
    badgeClass: "bg-red-100 text-red-800 border-red-300",
  },
};

const nf = new Intl.NumberFormat("fr-FR");

export function MissionsPage({
  ranks,
  canViewAll,
  canManage,
  canConfidential,
  canViewPoints,
}: Props) {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [citizens, setCitizens] = useState<Citizen[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Mission | "new" | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [onlyFree, setOnlyFree] = useState(false);
  const [onlyConfidential, setOnlyConfidential] = useState(false);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [busyMissionId, setBusyMissionId] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    const [m, c] = await Promise.all([
      fetchMissions(),
      canManage ? fetchCitizens() : Promise.resolve([]),
    ]);
    setMissions(m);
    setCitizens(c);
    setLoading(false);
  }

  useEffect(() => {
    void refresh();
  }, [canManage]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }

  async function handleQuickStatus(m: Mission, nextStatus: MissionStatus) {
    const res = await updateMission(m.id, { status: nextStatus });
    if ("error" in res) {
      showToast(`Erreur : ${res.error}`);
      return;
    }
    if (res.credited) {
      showToast(`Mission validée — points crédités aux participants.`);
    }
    await refresh();
  }

  async function handleDelete(m: Mission) {
    await deleteMission(m.id);
    await refresh();
  }

  async function handleJoin(m: Mission) {
    setBusyMissionId(m.id);
    const res = await joinMission(m.id);
    setBusyMissionId(null);
    if ("error" in res) {
      showToast(`Erreur : ${res.error}`);
      return;
    }
    showToast(`Tu as pris la mission « ${m.title} » !`);
    await refresh();
  }

  async function handleLeave(m: Mission) {
    setBusyMissionId(m.id);
    const res = await leaveMission(m.id);
    setBusyMissionId(null);
    if ("error" in res) {
      showToast(`Erreur : ${res.error}`);
      return;
    }
    showToast(`Tu as quitté la mission « ${m.title} ».`);
    await refresh();
  }

  async function handleRepublish(m: Mission) {
    setBusyMissionId(m.id);
    const res = await createMission({
      title: m.title,
      description: m.description ?? undefined,
      points_reward: m.points_reward ?? undefined,
      money_reward: m.money_reward,
      min_rank: m.min_rank,
      is_custom: m.is_custom,
      is_free: true,
      status: "open",
    });
    setBusyMissionId(null);
    if ("error" in res) {
      showToast(`Erreur : ${res.error}`);
      return;
    }
    showToast(
      res.discord_notified
        ? `Mission libre republiée et annoncée sur Discord !`
        : `Mission libre republiée !`,
    );
    await refresh();
  }

  const freeCount = useMemo(
    () => missions.filter((m) => m.is_free).length,
    [missions],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return missions.filter((m) => {
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (onlyFree && !m.is_free) return false;
      if (onlyConfidential && !m.is_confidential) return false;
      if (!q) return true;
      const h = `${m.title} ${m.description ?? ""} ${m.assignees
        .map((a) => a.name)
        .join(" ")}`.toLowerCase();
      return h.includes(q);
    });
  }, [missions, statusFilter, onlyFree, onlyConfidential, query]);

  const counts = useMemo(() => {
    const c = { open: 0, in_progress: 0, completed: 0, failed: 0 };
    for (const m of missions) c[m.status]++;
    return c;
  }, [missions]);

  return (
    <section className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-sky-gradient tracking-wider title-shimmer">
            {canViewAll ? "Tableau des Missions" : "Mes Missions"}
          </h1>
          <p className="text-ink-soft italic mt-1">
            {canViewAll
              ? "Missions de la Nation — assignations, missions libres et suivi."
              : "Tes missions en cours et les missions libres disponibles."}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="btn-gold self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Nouvelle mission</span>
          </button>
        )}
      </div>

      {toast && (
        <div className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Filtres */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher une mission, un Skyborn…"
          className="input max-w-[260px]"
        />
        <StatusPill
          active={statusFilter === "all"}
          onClick={() => setStatusFilter("all")}
        >
          Toutes ({missions.length})
        </StatusPill>
        <StatusPill
          active={statusFilter === "open"}
          onClick={() => setStatusFilter("open")}
        >
          Ouvertes ({counts.open})
        </StatusPill>
        <StatusPill
          active={statusFilter === "in_progress"}
          onClick={() => setStatusFilter("in_progress")}
        >
          En cours ({counts.in_progress})
        </StatusPill>
        <StatusPill
          active={statusFilter === "completed"}
          onClick={() => setStatusFilter("completed")}
        >
          Terminées ({counts.completed})
        </StatusPill>
        <StatusPill
          active={statusFilter === "failed"}
          onClick={() => setStatusFilter("failed")}
        >
          Échouées ({counts.failed})
        </StatusPill>

        <button
          type="button"
          onClick={() => setOnlyFree((v) => !v)}
          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs border transition-colors ${
            onlyFree
              ? "bg-teal-700 text-white border-teal-700"
              : "bg-white/70 text-teal-800 border-teal-300 hover:bg-teal-50"
          }`}
        >
          <Compass className="h-3 w-3" />
          Missions libres ({freeCount})
        </button>

        {canConfidential && (
          <button
            type="button"
            onClick={() => setOnlyConfidential((v) => !v)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs border transition-colors ${
              onlyConfidential
                ? "bg-purple-700 text-white border-purple-700"
                : "bg-white/70 text-purple-800 border-purple-300 hover:bg-purple-50"
            }`}
          >
            <Lock className="h-3 w-3" />
            Confidentielles
          </button>
        )}
      </div>

      <hr className="section-divider" />

      {loading ? (
        <div className="card p-8 text-center text-ink-soft">Chargement…</div>
      ) : filtered.length === 0 ? (
        <div className="card p-10 text-center text-ink-soft italic">
          <ScrollText className="h-8 w-8 mx-auto mb-2 opacity-50" />
          {canManage
            ? "Aucune mission ne correspond à ces filtres."
            : "Aucune mission ne t'est assignée pour le moment."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((m) => {
            const st = STATUS_META[m.status];
            const minRank = getRank(ranks, m.min_rank);
            const canEditThis =
              canManage && (!m.is_confidential || canConfidential);

            return (
              <article
                key={m.id}
                className={`p-5 flex flex-col gap-3 ${
                  m.is_confidential
                    ? "card border-purple-300/80 bg-purple-50/40"
                    : m.status === "completed"
                      ? "card opacity-90"
                      : "card"
                }`}
              >
                {/* En-tête carte */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border font-medium ${st.badgeClass}`}
                      >
                        {st.label}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${getRankBadgeClass(minRank.color)}`}
                      >
                        Rang min : {minRank.name}
                      </span>
                      {m.is_free && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-teal-100 text-teal-800 border border-teal-300 font-medium">
                          <Compass className="h-3 w-3" /> Mission libre
                        </span>
                      )}
                      {m.is_custom && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-gold-100 text-gold-800 border border-gold-300">
                          <Sparkles className="h-3 w-3" /> Personnalisée
                        </span>
                      )}
                      {m.is_confidential && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-purple-100 text-purple-800 border border-purple-300 font-medium">
                          <Lock className="h-3 w-3" /> Confidentielle
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-lg text-sky-900 leading-snug">
                      {m.title}
                    </h2>
                  </div>

                  {canEditThis && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditing(m)}
                        className="btn-ghost p-1.5"
                        title="Modifier"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <InlineConfirmButton
                        onConfirm={() => handleDelete(m)}
                        className="btn-danger p-1.5"
                        title="Supprimer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </InlineConfirmButton>
                    </div>
                  )}
                </div>

                {/* Description */}
                {m.description && (
                  <p className="text-sm text-ink whitespace-pre-line leading-relaxed">
                    {m.description}
                  </p>
                )}

                {/* Récompenses & Date limite */}
                <div className="flex items-center flex-wrap gap-3 text-xs text-ink-soft pt-1 border-t border-sky-200/60">
                  {canViewPoints && m.points_reward !== null && m.points_reward > 0 && (
                    <span className="inline-flex items-center gap-1 font-display font-semibold text-sky-800">
                      <Sparkles className="h-3.5 w-3.5 text-sky-600" />
                      +{nf.format(m.points_reward)} pts
                      {m.points_credited && (
                        <span className="text-[11px] font-body font-normal text-emerald-700">
                          (crédités)
                        </span>
                      )}
                    </span>
                  )}
                  {m.money_reward > 0 && (
                    <span className="inline-flex items-center gap-1 font-semibold text-gold-700">
                      <Coins className="h-3.5 w-3.5" />
                      <Amount n={m.money_reward} size="sm" />
                    </span>
                  )}
                  {m.due_at && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      Échéance : {formatDate(m.due_at)}
                    </span>
                  )}
                  {m.completed_at && m.status === "completed" && (
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Validée le {formatDate(m.completed_at)}
                    </span>
                  )}
                </div>

                {/* Participants */}
                <div className="flex items-start gap-2 text-xs">
                  <Users className="h-3.5 w-3.5 text-sky-700 mt-0.5 shrink-0" />
                  {m.assignees.length === 0 ? (
                    <span className="italic text-ink-soft">
                      Aucun Skyborn assigné
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {m.assignees.map((a) => (
                        <span
                          key={a.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/80 border border-sky-200 text-sky-900"
                        >
                          <span>{a.name}</span>
                          <span className="text-[10px] text-ink-soft">
                            ({getRank(ranks, a.rank_id).name})
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Bouton Prendre / Quitter une mission libre pour les Skyborns */}
                {m.is_free && (m.status === "open" || m.status === "in_progress") && (
                  <div className="pt-2 border-t border-sky-200/60 flex items-center justify-between gap-2 flex-wrap">
                    {m.is_joined ? (
                      <>
                        <span className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Tu participes à cette mission
                        </span>
                        <button
                          type="button"
                          disabled={busyMissionId === m.id}
                          onClick={() => handleLeave(m)}
                          className="btn-ghost text-xs py-1"
                        >
                          <UserMinus className="h-3.5 w-3.5" /> Quitter
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyMissionId === m.id}
                        onClick={() => handleJoin(m)}
                        className="btn-gold text-xs py-1.5"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>
                          {busyMissionId === m.id
                            ? "Inscription…"
                            : "Prendre cette mission"}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {/* Actions rapides Haut Conseil */}
                {canEditThis && (m.status === "open" || m.status === "in_progress") && (
                  <div className="mt-auto pt-2 border-t border-sky-200/60 flex items-center flex-wrap gap-2">
                    {m.status === "open" && (
                      <button
                        type="button"
                        onClick={() => handleQuickStatus(m, "in_progress")}
                        className="btn-ghost text-xs py-1"
                      >
                        <Play className="h-3.5 w-3.5" /> Démarrer
                      </button>
                    )}
                    <InlineConfirmButton
                      onConfirm={() => handleQuickStatus(m, "completed")}
                      className="btn-primary text-xs py-1"
                      tone="primary"
                      confirmText="Valider ?"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Terminer & valider
                    </InlineConfirmButton>
                    <button
                      type="button"
                      onClick={() => handleQuickStatus(m, "failed")}
                      className="btn-danger text-xs py-1 ml-auto"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Échouée
                    </button>
                  </div>
                )}

                {/* Republier une mission libre terminée/échouée (récurrente) */}
                {canEditThis &&
                  m.is_free &&
                  (m.status === "completed" || m.status === "failed") && (
                    <div className="mt-auto pt-2 border-t border-sky-200/60 flex justify-end">
                      <button
                        type="button"
                        disabled={busyMissionId === m.id}
                        onClick={() => handleRepublish(m)}
                        className="btn-ghost text-xs py-1"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Republier cette mission libre</span>
                      </button>
                    </div>
                  )}
              </article>
            );
          })}
        </div>
      )}

      <AnimatePresence>
        {editing && (
          <MissionFormModal
            mission={editing === "new" ? null : editing}
            ranks={ranks}
            citizens={citizens}
            canConfidential={canConfidential}
            canViewPoints={canViewPoints}
            onClose={() => setEditing(null)}
            onSaved={async (discordNotified?: boolean) => {
              setEditing(null);
              if (discordNotified) {
                showToast("Mission libre publiée et annoncée sur Discord !");
              }
              await refresh();
            }}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

function StatusPill({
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
      className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${
        active
          ? "bg-sky-700 text-white border-sky-700"
          : "bg-white/70 text-sky-800 border-sky-300/70 hover:bg-white"
      }`}
    >
      {children}
    </button>
  );
}

/* =========================================================
   MODAL CRÉATION / ÉDITION MISSION
   ========================================================= */

function MissionFormModal({
  mission,
  ranks,
  citizens,
  canConfidential,
  canViewPoints,
  onClose,
  onSaved,
}: {
  mission: Mission | null;
  ranks: RankInfo[];
  citizens: Citizen[];
  canConfidential: boolean;
  canViewPoints: boolean;
  onClose: () => void;
  onSaved: (discordNotified?: boolean) => void;
}) {
  const [title, setTitle] = useState(mission?.title ?? "");
  const [description, setDescription] = useState(mission?.description ?? "");
  const [pointsReward, setPointsReward] = useState(
    mission?.points_reward != null ? String(mission.points_reward) : "100",
  );
  const [moneyReward, setMoneyReward] = useState(
    mission?.money_reward ? String(mission.money_reward) : "0",
  );
  const [minRank, setMinRank] = useState<RankId>(
    mission?.min_rank ?? ranks[0]?.id ?? "citoyen",
  );
  const [status, setStatus] = useState<MissionStatus>(mission?.status ?? "open");
  const [dueDate, setDueDate] = useState(
    mission?.due_at ? dateInputValue(mission.due_at) : "",
  );
  const [isCustom, setIsCustom] = useState(mission?.is_custom ?? false);
  const [isFree, setIsFree] = useState(mission?.is_free ?? false);
  const [isConfidential, setIsConfidential] = useState(
    mission?.is_confidential ?? false,
  );
  const [assigneeIds, setAssigneeIds] = useState<Set<string>>(
    new Set(mission?.assignees.map((a) => a.id) ?? []),
  );
  const [assigneeSearch, setAssigneeSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleAssignee(id: string) {
    setAssigneeIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const filteredCitizens = useMemo(() => {
    const q = assigneeSearch.trim().toLowerCase();
    if (!q) return citizens;
    return citizens.filter((c) => c.name.toLowerCase().includes(q));
  }, [citizens, assigneeSearch]);

  async function handleSave() {
    if (!title.trim()) {
      setError("Le titre est requis.");
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      title: title.trim(),
      description: description.trim() || undefined,
      points_reward: canViewPoints ? Math.max(0, Number(pointsReward) || 0) : undefined,
      money_reward: Math.max(0, Number(moneyReward) || 0),
      min_rank: minRank,
      status,
      due_at: dueDate ? parseDateInput(dueDate) : null,
      is_custom: isCustom,
      is_free: isConfidential ? false : isFree,
      is_confidential: canConfidential ? isConfidential : undefined,
      assignee_ids: [...assigneeIds],
    };

    const res = mission
      ? await updateMission(mission.id, payload)
      : await createMission(payload);

    if ("error" in res) {
      setError(res.error);
      setSaving(false);
      return;
    }
    onSaved("discord_notified" in res ? Boolean(res.discord_notified) : false);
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

        <header className="px-6 pt-6 pb-3 border-b border-sky-200">
          <h2 className="font-display text-2xl text-sky-gradient tracking-wider">
            {mission ? "Modifier la mission" : "Nouvelle mission"}
          </h2>
        </header>

        <div className="flex-1 min-h-0 overflow-auto p-6 space-y-4 fancy-scroll">
          <div>
            <label className="label">Titre *</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Escorte diplomatique vers la cité haute"
              autoFocus
            />
          </div>

          <div>
            <label className="label">Description & objectifs</label>
            <textarea
              className="textarea"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Détails de la mission, lieu, consignes particulières…"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {canViewPoints && (
              <div>
                <label className="label">Récompense (points)</label>
                <input
                  type="number"
                  min={0}
                  className="input"
                  value={pointsReward}
                  onChange={(e) => setPointsReward(e.target.value)}
                />
              </div>
            )}
            <div>
              <label className="label">Récompense (Couronnes)</label>
              <input
                type="number"
                min={0}
                className="input"
                value={moneyReward}
                onChange={(e) => setMoneyReward(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Rang minimum</label>
              <select
                className="select"
                value={minRank}
                onChange={(e) => setMinRank(e.target.value as RankId)}
              >
                {ranks.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Statut</label>
              <select
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value as MissionStatus)}
              >
                <option value="open">Ouverte</option>
                <option value="in_progress">En cours</option>
                <option value="completed">Terminée (crédite les points)</option>
                <option value="failed">Échouée</option>
              </select>
            </div>
            <div>
              <label className="label">Date limite (optionnelle)</label>
              <input
                type="date"
                className="input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer font-medium text-sky-900">
              <input
                type="checkbox"
                checked={isFree}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsFree(checked);
                  if (checked) setIsConfidential(false);
                }}
                className="accent-teal-600 h-4 w-4"
              />
              <Compass className="h-3.5 w-3.5 text-sky-700" />
              <span>Mission libre (ouverte aux Skyborns + annonce Discord)</span>
            </label>

            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={isCustom}
                onChange={(e) => setIsCustom(e.target.checked)}
                className="accent-sky-600 h-4 w-4"
              />
              <span>Mission personnalisée (Aspirant+)</span>
            </label>

            {canConfidential && (
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer text-purple-900 font-medium">
                <input
                  type="checkbox"
                  checked={isConfidential}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIsConfidential(checked);
                    if (checked) setIsFree(false);
                  }}
                  className="accent-purple-600 h-4 w-4"
                />
                <Lock className="h-3.5 w-3.5 text-purple-700" />
                <span>Confidentielle (accès restreint)</span>
              </label>
            )}
          </div>

          {/* Sélection des Skyborns assignés */}
          <div>
            <label className="label">
              Skyborns assignés ({assigneeIds.size})
            </label>
            <input
              type="search"
              className="input mb-2"
              placeholder="Filtrer les Skyborns…"
              value={assigneeSearch}
              onChange={(e) => setAssigneeSearch(e.target.value)}
            />
            <div className="max-h-44 overflow-auto rounded-xl border border-sky-200 bg-white/70 p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 fancy-scroll">
              {filteredCitizens.length === 0 ? (
                <div className="col-span-full text-xs italic text-ink-soft p-2 text-center">
                  Aucun Skyborn disponible.
                </div>
              ) : (
                filteredCitizens.map((c) => {
                  const checked = assigneeIds.has(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-sm cursor-pointer border transition-colors ${
                        checked
                          ? "bg-sky-100/90 border-sky-400 text-sky-900 font-medium"
                          : "bg-white/60 border-transparent hover:bg-sky-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAssignee(c.id)}
                        className="accent-sky-600"
                      />
                      <span className="truncate flex-1">{c.name}</span>
                      <span className="text-[11px] text-ink-soft shrink-0">
                        {getRank(ranks, c.rank_id).name}
                      </span>
                    </label>
                  );
                })
              )}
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
