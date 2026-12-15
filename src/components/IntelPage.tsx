import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertOctagon,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import {
  createIntelReport,
  deleteIntelReport,
  fetchIntelReports,
  updateIntelReport,
} from "@/lib/api";
import { dateInputValue, formatDate, parseDateInput } from "@/lib/format";
import type {
  IntelCategory,
  IntelReport,
  ReportSeverity,
  ReportStatus,
} from "@/types";
import { InlineConfirmButton } from "./InlineConfirmButton";

interface Props {
  canCreate: boolean;
  canViewAll: boolean;
  canManage: boolean;
}

const PSEUDONYM_STORAGE_KEY = "skylis-intel-pseudonym";

const CATEGORY_META: Record<
  IntelCategory,
  { label: string; badgeClass: string }
> = {
  observation: {
    label: "Observation",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-300",
  },
  infiltration: {
    label: "Infiltration / Contact",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-300",
  },
  alerte: {
    label: "Alerte / Menace",
    badgeClass: "bg-red-100 text-red-800 border-red-300",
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
    label: "Non traité",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
  },
  reviewed: {
    label: "En analyse",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-300",
  },
  closed: {
    label: "Classé",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
};

export function IntelPage({ canCreate, canViewAll, canManage }: Props) {
  const [reports, setReports] = useState<IntelReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<IntelReport | "new" | null>(null);
  const [reading, setReading] = useState<IntelReport | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  async function refresh() {
    setLoading(true);
    setReports(await fetchIntelReports());
    setLoading(false);
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleStatusChange(r: IntelReport, status: ReportStatus) {
    await updateIntelReport(r.id, { status });
    const updated = await fetchIntelReports();
    setReports(updated);
    if (reading?.id === r.id) {
      setReading(updated.find((x) => x.id === r.id) ?? null);
    }
  }

  async function handleDelete(r: IntelReport) {
    await deleteIntelReport(r.id);
    if (reading?.id === r.id) setReading(null);
    await refresh();
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((r) => {
      if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      const hay = `${r.title} ${r.location ?? ""} ${r.content} ${r.pseudonym}`.toLowerCase();
      return hay.includes(q);
    });
  }, [reports, categoryFilter, statusFilter, query]);

  const counts = useMemo(() => {
    const c = { open: 0, reviewed: 0, closed: 0 };
    for (const r of reports) c[r.status]++;
    return c;
  }, [reports]);

  return (
    <section className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-sky-gradient tracking-wider title-shimmer flex items-center gap-2.5">
            <EyeOff className="h-7 w-7 text-purple-600 dark:text-purple-400 shrink-0" />
            <span>Renseignement</span>
          </h1>
          <p className="text-ink-soft italic mt-1">
            {canViewAll
              ? "Vue complète — tous les rapports déposés sous pseudonyme par les agents."
              : "Canal sécurisé — rédige tes rapports sous pseudonyme (seuls tes propres rapports s'affichent ici)."}
          </p>
        </div>
        {(canCreate || canManage) && (
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="btn-gold self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Déposer un rapport</span>
          </button>
        )}
      </div>

      {/* Bandeau d'information de confidentialité */}
      <div className="mt-4 rounded-xl border border-purple-300/70 dark:border-purple-500/35 bg-purple-50/60 dark:bg-purple-950/25 px-4 py-2.5 text-xs text-purple-900 dark:text-purple-200 flex items-center gap-2">
        <Lock className="h-4 w-4 shrink-0 text-purple-700 dark:text-purple-300" />
        <span>
          {canViewAll
            ? "Accès direction activé : tu peux consulter l'ensemble des rapports déposés sous pseudonyme."
            : "Confidentialité active : seul ton pseudonyme apparaît sur tes rapports, et tu ne vois que tes propres dépôts."}
        </span>
      </div>

      {/* Filtres */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher titre, lieu, pseudonyme…"
          className="input max-w-[260px]"
        />
        <Pill active={statusFilter === "all"} onClick={() => setStatusFilter("all")}>
          Tous ({reports.length})
        </Pill>
        <Pill active={statusFilter === "open"} onClick={() => setStatusFilter("open")}>
          Non traités ({counts.open})
        </Pill>
        <Pill active={statusFilter === "reviewed"} onClick={() => setStatusFilter("reviewed")}>
          En analyse ({counts.reviewed})
        </Pill>
        <Pill active={statusFilter === "closed"} onClick={() => setStatusFilter("closed")}>
          Classés ({counts.closed})
        </Pill>

        <select
          className="select w-auto text-xs py-1.5"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="all">Toutes catégories</option>
          <option value="observation">Observations</option>
          <option value="infiltration">Infiltrations / Contacts</option>
          <option value="alerte">Alertes / Menaces</option>
        </select>
      </div>

      <hr className="section-divider" />

      {loading ? (
        <div className="card p-8 text-center text-ink-soft">Chargement…</div>
      ) : filtered.length === 0 ? (
        <div className="card p-10 text-center text-ink-soft italic">
          <EyeOff className="h-8 w-8 mx-auto mb-2 opacity-50" />
          {canViewAll
            ? "Aucun rapport de renseignement ne correspond à ces filtres."
            : "Tu n'as encore déposé aucun rapport de renseignement."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((r) => {
            const cat = CATEGORY_META[r.category] ?? CATEGORY_META.observation;
            const sev = SEVERITY_META[r.severity] ?? SEVERITY_META.normal;
            const st = STATUS_META[r.status] ?? STATUS_META.open;
            const canEditThis = canManage || (canCreate && r.is_mine);

            return (
              <article
                key={r.id}
                className={`card p-5 flex flex-col gap-3 border-purple-300/70 dark:border-purple-500/35 ${
                  r.status === "closed" ? "opacity-85" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border font-medium ${st.badgeClass}`}
                      >
                        {st.label}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${cat.badgeClass}`}
                      >
                        {cat.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border ${sev.badgeClass}`}
                      >
                        {r.severity === "critical" && (
                          <AlertOctagon className="h-3 w-3" />
                        )}
                        {r.severity === "high" && (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        {sev.label}
                      </span>
                    </div>
                    <h2 className="font-display text-lg text-sky-900 dark:text-sky-100 leading-snug">
                      {r.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setReading(r)}
                      className="btn-ghost p-1.5"
                      title="Lire en entier"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    {canEditThis && (
                      <>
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
                      </>
                    )}
                  </div>
                </div>

                <p className="text-sm text-ink whitespace-pre-line line-clamp-4 leading-relaxed">
                  {r.content}
                </p>

                <div className="mt-auto pt-2 border-t border-sky-200/60 flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft">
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
                  <span className="inline-flex items-center gap-1 ml-auto font-medium text-purple-800 dark:text-purple-300">
                    <UserCheck className="h-3.5 w-3.5" />
                    {r.pseudonym}
                  </span>
                </div>

                {canManage && r.status !== "closed" && (
                  <div className="pt-2 border-t border-sky-200/60 flex items-center gap-2 flex-wrap">
                    {r.status === "open" && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(r, "reviewed")}
                        className="btn-ghost text-xs py-1"
                      >
                        Passer en analyse
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleStatusChange(r, "closed")}
                      className="btn-primary text-xs py-1 ml-auto"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Classer
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Modale lecture */}
      <AnimatePresence>
        {reading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-sky-900/40 backdrop-blur-sm p-4"
            onClick={() => setReading(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 20, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 20, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="card relative w-full max-w-2xl max-h-[88vh] flex flex-col p-0"
            >
              <button
                type="button"
                onClick={() => setReading(null)}
                aria-label="Fermer"
                className="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-full text-sky-700/70 hover:bg-sky-50 z-10"
              >
                <X className="h-4 w-4" />
              </button>
              <header className="px-6 pt-6 pb-3 border-b border-sky-200 space-y-1.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border font-medium ${STATUS_META[reading.status].badgeClass}`}
                  >
                    {STATUS_META[reading.status].label}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${CATEGORY_META[reading.category].badgeClass}`}
                  >
                    {CATEGORY_META[reading.category].label}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${SEVERITY_META[reading.severity].badgeClass}`}
                  >
                    {SEVERITY_META[reading.severity].label}
                  </span>
                </div>
                <h2 className="font-display text-2xl text-sky-gradient tracking-wider pr-8">
                  {reading.title}
                </h2>
                <div className="flex items-center flex-wrap gap-3 text-xs text-ink-soft">
                  <span>{formatDate(reading.occurred_at)}</span>
                  {reading.location && <span>· Lieu : {reading.location}</span>}
                  <span className="font-medium text-purple-800 dark:text-purple-300">
                    · Signé : {reading.pseudonym}
                  </span>
                </div>
              </header>
              <div className="flex-1 min-h-0 overflow-auto p-6 fancy-scroll">
                <p className="text-sm text-ink whitespace-pre-line leading-relaxed">
                  {reading.content}
                </p>
              </div>
              {canManage && (
                <footer className="px-6 py-3 border-t border-sky-200 flex items-center justify-end gap-2">
                  {reading.status !== "open" && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(reading, "open")}
                      className="btn-ghost text-xs py-1.5"
                    >
                      Rouvrir
                    </button>
                  )}
                  {reading.status !== "reviewed" && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(reading, "reviewed")}
                      className="btn-ghost text-xs py-1.5"
                    >
                      En analyse
                    </button>
                  )}
                  {reading.status !== "closed" && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(reading, "closed")}
                      className="btn-primary text-xs py-1.5"
                    >
                      Classer
                    </button>
                  )}
                </footer>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modale création / édition */}
      <AnimatePresence>
        {editing && (
          <IntelFormModal
            report={editing === "new" ? null : editing}
            onClose={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              await refresh();
            }}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

function readSavedPseudonym(): string {
  try {
    return localStorage.getItem(PSEUDONYM_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function IntelFormModal({
  report,
  onClose,
  onSaved,
}: {
  report: IntelReport | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [pseudonym, setPseudonym] = useState(
    report?.pseudonym ?? readSavedPseudonym(),
  );
  const [title, setTitle] = useState(report?.title ?? "");
  const [category, setCategory] = useState<IntelCategory>(
    report?.category ?? "observation",
  );
  const [severity, setSeverity] = useState<ReportSeverity>(
    report?.severity ?? "normal",
  );
  const [location, setLocation] = useState(report?.location ?? "");
  const [occurredDate, setOccurredDate] = useState(
    dateInputValue(report?.occurred_at ?? Date.now()),
  );
  const [content, setContent] = useState(report?.content ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    if (!pseudonym.trim()) {
      setError("Un pseudonyme / nom de code est requis.");
      return;
    }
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
    try {
      localStorage.setItem(PSEUDONYM_STORAGE_KEY, pseudonym.trim());
    } catch {
      // ignore storage errors
    }
    const occurredAt = parseDateInput(occurredDate) ?? Date.now();
    const res = report
      ? await updateIntelReport(report.id, {
          pseudonym: pseudonym.trim(),
          category,
          severity,
          title: title.trim(),
          location: location.trim() || null,
          occurred_at: occurredAt,
          content: content.trim(),
        })
      : await createIntelReport({
          pseudonym: pseudonym.trim(),
          category,
          severity,
          title: title.trim(),
          location: location.trim() || undefined,
          occurred_at: occurredAt,
          content: content.trim(),
        });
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
            {report ? "Modifier le rapport" : "Déposer un rapport de renseignement"}
          </h2>
        </header>

        <div className="flex-1 min-h-0 overflow-auto p-6 space-y-4 fancy-scroll">
          <div>
            <label className="label">Pseudonyme / Nom de code *</label>
            <input
              className="input"
              value={pseudonym}
              onChange={(e) => setPseudonym(e.target.value)}
              placeholder="Ex: Ombre-7, Le Corbeau, Vent Silencieux…"
              autoFocus
            />
            <p className="text-[11px] text-ink-soft italic mt-1">
              Ton vrai nom ne sera pas affiché — seul ce pseudonyme signera le rapport.
            </p>
          </div>

          <div>
            <label className="label">Titre *</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Mouvement suspect près des docks, Échange intercepté…"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="label">Catégorie</label>
              <select
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value as IntelCategory)}
              >
                <option value="observation">Observation</option>
                <option value="infiltration">Infiltration / Contact</option>
                <option value="alerte">Alerte / Menace</option>
              </select>
            </div>
            <div>
              <label className="label">Urgence</label>
              <select
                className="select"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as ReportSeverity)}
              >
                <option value="low">Info</option>
                <option value="normal">Normal</option>
                <option value="high">Urgent</option>
                <option value="critical">Critique</option>
              </select>
            </div>
            <div>
              <label className="label">Date</label>
              <input
                type="date"
                className="input"
                value={occurredDate}
                onChange={(e) => setOccurredDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label">Lieu / Cible (optionnel)</label>
            <input
              className="input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ex: Quartier bas, Taverne du Vent…"
            />
          </div>

          <div>
            <label className="label">Rapport *</label>
            <textarea
              className="textarea"
              rows={8}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Informations recueillies, personnes impliquées, détails utiles…"
            />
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
            {saving ? "Envoi…" : "Publier sous pseudonyme"}
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function Pill({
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
