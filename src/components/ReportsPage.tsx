import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertOctagon,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Lock,
  MapPin,
  Pencil,
  Plus,
  ScrollText,
  ShieldAlert,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  createReport,
  deleteReport,
  fetchMissions,
  fetchReports,
  updateReport,
} from "@/lib/api";
import { dateInputValue, formatDate, parseDateInput } from "@/lib/format";
import type {
  Mission,
  ReportCategory,
  ReportItem,
  ReportSeverity,
  ReportStatus,
} from "@/types";
import { InlineConfirmButton } from "./InlineConfirmButton";
import { GuardShiftsPage } from "./GuardShiftsPage";

type NebuleuseTab = "reports" | "guard_shifts";

interface Props {
  currentUserId: string;
  canCreate: boolean;
  canManage: boolean;
  canConfidential: boolean;
}

const CATEGORY_META: Record<
  ReportCategory,
  { label: string; badgeClass: string }
> = {
  mission: {
    label: "Rapport de mission",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-300",
  },
  incident: {
    label: "Incident",
    badgeClass: "bg-red-100 text-red-800 border-red-300",
  },
  situation: {
    label: "Rapport de situation",
    badgeClass: "bg-teal-100 text-teal-800 border-teal-300",
  },
};

const SEVERITY_META: Record<
  ReportSeverity,
  { label: string; badgeClass: string }
> = {
  low: {
    label: "Info",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
  },
  normal: {
    label: "Normal",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
  high: {
    label: "Urgent",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-400 font-medium",
  },
  critical: {
    label: "Critique",
    badgeClass: "bg-red-200 text-red-900 border-red-400 font-semibold",
  },
};

const STATUS_META: Record<ReportStatus, { label: string; badgeClass: string }> = {
  open: {
    label: "Ouvert",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
  },
  reviewed: {
    label: "En examen",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-300",
  },
  closed: {
    label: "Classé",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
};

export function ReportsPage({
  currentUserId,
  canCreate,
  canManage,
  canConfidential,
}: Props) {
  const [tab, setTab] = useState<NebuleuseTab>("reports");
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<ReportItem | "new" | null>(null);
  const [reading, setReading] = useState<ReportItem | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [onlyConfidential, setOnlyConfidential] = useState(false);
  const [query, setQuery] = useState("");

  async function refresh() {
    setLoading(true);
    const [r, m] = await Promise.all([fetchReports(), fetchMissions()]);
    setReports(r);
    setMissions(m);
    setLoading(false);
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleStatusChange(r: ReportItem, status: ReportStatus) {
    await updateReport(r.id, { status });
    const updated = await fetchReports();
    setReports(updated);
    if (reading?.id === r.id) {
      setReading(updated.find((x) => x.id === r.id) ?? null);
    }
  }

  async function handleDelete(r: ReportItem) {
    await deleteReport(r.id);
    if (reading?.id === r.id) setReading(null);
    await refresh();
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((r) => {
      if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (onlyConfidential && !r.is_confidential) return false;
      if (!q) return true;
      const h = `${r.title} ${r.content} ${r.location ?? ""} ${r.author_name ?? ""} ${r.mission_title ?? ""}`.toLowerCase();
      return h.includes(q);
    });
  }, [reports, categoryFilter, statusFilter, onlyConfidential, query]);

  return (
    <div>
      {/* Sous-navigation Nébuleuses */}
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-5">
        <div className="inline-flex items-center flex-wrap gap-1.5 p-1.5 rounded-xl bg-white/70 border border-sky-200/80 shadow-xs">
          <button
            type="button"
            onClick={() => setTab("reports")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-display tracking-wider transition-colors ${
              tab === "reports"
                ? "bg-sky-700 text-white shadow-xs"
                : "text-sky-800 hover:bg-sky-50"
            }`}
          >
            <ShieldAlert className="h-4 w-4" />
            <span>Rapports</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("guard_shifts")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-display tracking-wider transition-colors ${
              tab === "guard_shifts"
                ? "bg-sky-700 text-white shadow-xs"
                : "text-sky-800 hover:bg-sky-50"
            }`}
          >
            <Clock className="h-4 w-4" />
            <span>Tours de garde</span>
          </button>
        </div>
      </div>

      {tab === "guard_shifts" ? (
        <GuardShiftsPage
          currentUserId={currentUserId}
          canCreate={canCreate}
          canManage={canManage}
        />
      ) : (
        <section className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-sky-gradient tracking-wider title-shimmer">
            Rapports des Nébuleuses
          </h1>
          <p className="text-ink-soft italic mt-1">
            Registre de la milice — retours de mission, incidents et rapports de
            situation.
          </p>
        </div>

        {(canCreate || canManage) && (
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="btn-gold self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Rédiger un rapport</span>
          </button>
        )}
      </div>

      {/* Filtres */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un rapport, lieu, auteur…"
          className="input max-w-[260px]"
        />
        <select
          className="select max-w-[200px]"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="all">Toutes catégories</option>
          <option value="mission">Rapport de mission</option>
          <option value="incident">Incident</option>
          <option value="situation">Rapport de situation</option>
        </select>
        <select
          className="select max-w-[160px]"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">Tous statuts</option>
          <option value="open">Ouvert</option>
          <option value="reviewed">En examen</option>
          <option value="closed">Classé</option>
        </select>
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
            Confidentiels
          </button>
        )}
      </div>

      <hr className="section-divider" />

      {loading ? (
        <div className="card p-8 text-center text-ink-soft">Chargement…</div>
      ) : filtered.length === 0 ? (
        <div className="card p-10 text-center text-ink-soft italic">
          <ShieldAlert className="h-8 w-8 mx-auto mb-2 opacity-50" />
          Aucun rapport ne correspond à ces critères.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((r) => {
            const cat = CATEGORY_META[r.category];
            const sev = SEVERITY_META[r.severity];
            const st = STATUS_META[r.status];
            const canEditThis =
              canManage || (canCreate && r.author_id === currentUserId);

            return (
              <article
                key={r.id}
                onClick={() => setReading(r)}
                className={`p-5 flex flex-col gap-3 cursor-pointer hover:brightness-[1.02] transition-all ${
                  r.is_confidential
                    ? "card border-purple-400/60"
                    : r.severity === "critical"
                      ? "card border-red-400/70"
                      : "card"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-1.5 mb-1.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${cat.badgeClass}`}
                      >
                        {cat.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border ${sev.badgeClass}`}
                      >
                        {r.severity === "critical" ? (
                          <AlertOctagon className="h-3 w-3" />
                        ) : r.severity === "high" ? (
                          <AlertTriangle className="h-3 w-3" />
                        ) : null}
                        {sev.label}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${st.badgeClass}`}
                      >
                        {st.label}
                      </span>
                      {r.is_confidential && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-purple-100 text-purple-800 border border-purple-300 font-medium">
                          <Lock className="h-3 w-3" /> Confidentiel
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-lg text-sky-900 leading-snug">
                      {r.title}
                    </h2>
                  </div>

                  {canEditThis && (
                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setEditing(r)}
                        className="btn-ghost p-1.5"
                        title="Modifier"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <InlineConfirmButton
                        onConfirm={() => handleDelete(r)}
                        className="btn-danger p-1.5"
                        title="Supprimer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </InlineConfirmButton>
                    </div>
                  )}
                </div>

                {r.mission_title && (
                  <div className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200/80 text-sky-800 self-start">
                    <ScrollText className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Mission : {r.mission_title}</span>
                  </div>
                )}

                <p className="text-sm text-ink line-clamp-3 whitespace-pre-line leading-relaxed">
                  {r.content}
                </p>

                <div className="mt-auto pt-2 border-t border-sky-200/60 flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft">
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3.5 w-3.5" />
                    {r.author_name || "Inconnu"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatDate(r.occurred_at)}
                  </span>
                  {r.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {r.location}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modale de lecture complète */}
      <AnimatePresence>
        {reading && (
          <ReportDetailModal
            report={reading}
            canManage={canManage}
            canEdit={
              canManage || (canCreate && reading.author_id === currentUserId)
            }
            onClose={() => setReading(null)}
            onStatusChange={(st) => handleStatusChange(reading, st)}
            onEdit={() => {
              const target = reading;
              setReading(null);
              setEditing(target);
            }}
            onDelete={() => handleDelete(reading)}
          />
        )}
      </AnimatePresence>

      {/* Modale de rédaction / édition */}
      <AnimatePresence>
        {editing && (
          <ReportFormModal
            report={editing === "new" ? null : editing}
            missions={missions}
            canConfidential={canConfidential}
            onClose={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              await refresh();
            }}
          />
        )}
      </AnimatePresence>
        </section>
      )}
    </div>
  );
}

function ReportDetailModal({
  report,
  canManage,
  canEdit,
  onClose,
  onStatusChange,
  onEdit,
  onDelete,
}: {
  report: ReportItem;
  canManage: boolean;
  canEdit: boolean;
  onClose: () => void;
  onStatusChange: (status: ReportStatus) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const cat = CATEGORY_META[report.category];
  const sev = SEVERITY_META[report.severity];
  const st = STATUS_META[report.status];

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

        <header className="px-6 pt-6 pb-4 border-b border-sky-200 space-y-2">
          <div className="flex items-center flex-wrap gap-1.5">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs border ${cat.badgeClass}`}
            >
              {cat.label}
            </span>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs border ${sev.badgeClass}`}
            >
              {sev.label}
            </span>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs border ${st.badgeClass}`}
            >
              {st.label}
            </span>
            {report.is_confidential && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs bg-purple-100 text-purple-800 border border-purple-300 font-medium">
                <Lock className="h-3 w-3" /> Confidentiel
              </span>
            )}
          </div>
          <h2 className="font-display text-2xl text-sky-gradient tracking-wider">
            {report.title}
          </h2>
          <div className="flex items-center flex-wrap gap-3 text-xs text-ink-soft">
            <span className="inline-flex items-center gap-1">
              <User className="h-3.5 w-3.5" /> Rédigé par{" "}
              {report.author_name || "Inconnu"}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" /> Faits du{" "}
              {formatDate(report.occurred_at)}
            </span>
            {report.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {report.location}
              </span>
            )}
          </div>
          {report.mission_title && (
            <div className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200/80 text-sky-800">
              <ScrollText className="h-3.5 w-3.5" />
              <span>Mission liée : {report.mission_title}</span>
            </div>
          )}
        </header>

        <div className="flex-1 min-h-0 overflow-auto p-6 fancy-scroll">
          <div className="text-base text-ink whitespace-pre-line leading-relaxed">
            {report.content}
          </div>
        </div>

        <footer className="px-6 py-4 border-t border-sky-200 flex items-center flex-wrap gap-2 justify-between">
          {canManage ? (
            <div className="flex items-center flex-wrap gap-1.5">
              {report.status !== "reviewed" && (
                <button
                  type="button"
                  onClick={() => onStatusChange("reviewed")}
                  className="btn-ghost text-xs py-1.5"
                >
                  <Eye className="h-3.5 w-3.5" /> En examen
                </button>
              )}
              {report.status !== "closed" && (
                <button
                  type="button"
                  onClick={() => onStatusChange("closed")}
                  className="btn-primary text-xs py-1.5"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Classer le rapport
                </button>
              )}
              {report.status === "closed" && (
                <button
                  type="button"
                  onClick={() => onStatusChange("open")}
                  className="btn-ghost text-xs py-1.5"
                >
                  <FileText className="h-3.5 w-3.5" /> Rouvrir
                </button>
              )}
            </div>
          ) : (
            <div />
          )}

          {canEdit && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onEdit}
                className="btn-ghost text-xs py-1.5"
              >
                <Pencil className="h-3.5 w-3.5" /> Modifier
              </button>
              <InlineConfirmButton
                onConfirm={onDelete}
                className="btn-danger text-xs py-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" /> Supprimer
              </InlineConfirmButton>
            </div>
          )}
        </footer>
      </motion.div>
    </motion.div>
  );
}

function ReportFormModal({
  report,
  missions,
  canConfidential,
  onClose,
  onSaved,
}: {
  report: ReportItem | null;
  missions: Mission[];
  canConfidential: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [category, setCategory] = useState<ReportCategory>(
    report?.category ?? "situation",
  );
  const [severity, setSeverity] = useState<ReportSeverity>(
    report?.severity ?? "normal",
  );
  const [title, setTitle] = useState(report?.title ?? "");
  const [location, setLocation] = useState(report?.location ?? "");
  const [occurredDate, setOccurredDate] = useState(
    dateInputValue(report?.occurred_at ?? Date.now()),
  );
  const [missionId, setMissionId] = useState(report?.mission_id ?? "");
  const [content, setContent] = useState(report?.content ?? "");
  const [isConfidential, setIsConfidential] = useState(
    report?.is_confidential ?? false,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    if (!title.trim()) {
      setError("Le titre est requis.");
      return;
    }
    if (!content.trim()) {
      setError("Le contenu du rapport est requis.");
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      category,
      severity,
      title: title.trim(),
      location: location.trim() || undefined,
      occurred_at: (occurredDate ? parseDateInput(occurredDate) : null) ?? Date.now(),
      mission_id: missionId || null,
      content: content.trim(),
      is_confidential: canConfidential ? isConfidential : undefined,
    };

    const res = report
      ? await updateReport(report.id, payload)
      : await createReport(payload);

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
            {report ? "Modifier le rapport" : "Nouveau rapport — Nébuleuses"}
          </h2>
        </header>

        <div className="flex-1 min-h-0 overflow-auto p-6 space-y-4 fancy-scroll">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Type de rapport</label>
              <select
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value as ReportCategory)}
              >
                <option value="situation">Rapport de situation</option>
                <option value="incident">Incident</option>
                <option value="mission">Rapport de mission</option>
              </select>
            </div>
            <div>
              <label className="label">Niveau de gravité</label>
              <select
                className="select"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as ReportSeverity)}
              >
                <option value="low">Info / Faible</option>
                <option value="normal">Normal</option>
                <option value="high">Urgent</option>
                <option value="critical">Critique</option>
              </select>
            </div>
          </div>

          <div>
            <label className="label">Titre du rapport *</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Patrouille Porte Nord — Activité suspecte"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Lieu (optionnel)</label>
              <input
                className="input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ex: Cité Basse, Frontière Est…"
              />
            </div>
            <div>
              <label className="label">Date des faits</label>
              <input
                type="date"
                className="input"
                value={occurredDate}
                onChange={(e) => setOccurredDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label">Relier à une mission (optionnel)</label>
            <select
              className="select"
              value={missionId}
              onChange={(e) => setMissionId(e.target.value)}
            >
              <option value="">— Aucune mission liée —</option>
              {missions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Compte-rendu détaillé *</label>
            <textarea
              className="textarea"
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Décris les faits, personnes impliquées, actions prises et suites recommandées…"
            />
          </div>

          {canConfidential && (
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer text-purple-800 dark:text-purple-300 font-medium">
              <input
                type="checkbox"
                checked={isConfidential}
                onChange={(e) => setIsConfidential(e.target.checked)}
                className="accent-purple-600 h-4 w-4"
              />
              <Lock className="h-3.5 w-3.5" />
              <span>Rapport confidentiel (accès restreint)</span>
            </label>
          )}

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
            {saving ? "Enregistrement…" : "Publier le rapport"}
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
}
