import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Calendar,
  CheckCircle2,
  Eye,
  FlaskConical,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  createResearchReport,
  deleteResearchReport,
  fetchResearchReports,
  updateResearchReport,
} from "@/lib/api";
import { dateInputValue, formatDate, parseDateInput } from "@/lib/format";
import type { ReportStatus, ResearchCategory, ResearchReport } from "@/types";
import { InlineConfirmButton } from "./InlineConfirmButton";

interface Props {
  currentUserId: string;
  canCreate: boolean;
  canManage: boolean;
}

const CATEGORY_META: Record<
  ResearchCategory,
  { label: string; badgeClass: string }
> = {
  decouverte: {
    label: "Découverte",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-300",
  },
  experience: {
    label: "Expérience / Étude",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-300",
  },
  analyse: {
    label: "Analyse / Archive",
    badgeClass: "bg-teal-100 text-teal-800 border-teal-300",
  },
};

const STATUS_META: Record<ReportStatus, { label: string; badgeClass: string }> = {
  open: {
    label: "En cours",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
  },
  reviewed: {
    label: "En examen",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-300",
  },
  closed: {
    label: "Archivé",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
};

export function ResearchPage({ currentUserId, canCreate, canManage }: Props) {
  const [reports, setReports] = useState<ResearchReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<ResearchReport | "new" | null>(null);
  const [reading, setReading] = useState<ResearchReport | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  async function refresh() {
    setLoading(true);
    setReports(await fetchResearchReports());
    setLoading(false);
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleStatusChange(r: ResearchReport, status: ReportStatus) {
    await updateResearchReport(r.id, { status });
    const updated = await fetchResearchReports();
    setReports(updated);
    if (reading?.id === r.id) {
      setReading(updated.find((x) => x.id === r.id) ?? null);
    }
  }

  async function handleDelete(r: ResearchReport) {
    await deleteResearchReport(r.id);
    if (reading?.id === r.id) setReading(null);
    await refresh();
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((r) => {
      if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      const hay = `${r.title} ${r.subject ?? ""} ${r.content} ${r.author_name ?? ""}`.toLowerCase();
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
            <FlaskConical className="h-7 w-7 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>Groupe de Recherche</span>
          </h1>
          <p className="text-ink-soft italic mt-1">
            Rapports d&apos;études, découvertes, expériences et analyses des chercheurs de Skylis.
          </p>
        </div>
        {(canCreate || canManage) && (
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="btn-gold self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Nouveau rapport</span>
          </button>
        )}
      </div>

      {/* Filtres */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher titre, sujet, chercheur…"
          className="input max-w-[260px]"
        />
        <Pill active={statusFilter === "all"} onClick={() => setStatusFilter("all")}>
          Tous ({reports.length})
        </Pill>
        <Pill active={statusFilter === "open"} onClick={() => setStatusFilter("open")}>
          En cours ({counts.open})
        </Pill>
        <Pill active={statusFilter === "reviewed"} onClick={() => setStatusFilter("reviewed")}>
          En examen ({counts.reviewed})
        </Pill>
        <Pill active={statusFilter === "closed"} onClick={() => setStatusFilter("closed")}>
          Archivés ({counts.closed})
        </Pill>

        <select
          className="select w-auto text-xs py-1.5"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="all">Toutes catégories</option>
          <option value="decouverte">Découvertes</option>
          <option value="experience">Expériences / Études</option>
          <option value="analyse">Analyses / Archives</option>
        </select>
      </div>

      <hr className="section-divider" />

      {loading ? (
        <div className="card p-8 text-center text-ink-soft">Chargement…</div>
      ) : filtered.length === 0 ? (
        <div className="card p-10 text-center text-ink-soft italic">
          <FlaskConical className="h-8 w-8 mx-auto mb-2 opacity-50" />
          Aucun rapport de recherche ne correspond à ces filtres.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((r) => {
            const cat = CATEGORY_META[r.category] ?? CATEGORY_META.decouverte;
            const st = STATUS_META[r.status] ?? STATUS_META.open;
            const isAuthor = r.author_id === currentUserId;
            const canEditThis = canManage || (canCreate && isAuthor);

            return (
              <article
                key={r.id}
                className={`card p-5 flex flex-col gap-3 ${r.status === "closed" ? "opacity-85" : ""}`}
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
                  {r.subject && (
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                      {r.subject}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 ml-auto">
                    <User className="h-3.5 w-3.5" />
                    {r.author_name || "Chercheur"}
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
                        Passer en examen
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleStatusChange(r, "closed")}
                      className="btn-primary text-xs py-1 ml-auto"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Archiver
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
                </div>
                <h2 className="font-display text-2xl text-sky-gradient tracking-wider pr-8">
                  {reading.title}
                </h2>
                <div className="flex items-center flex-wrap gap-3 text-xs text-ink-soft">
                  <span>{formatDate(reading.occurred_at)}</span>
                  {reading.subject && <span>· Sujet : {reading.subject}</span>}
                  <span>· Par {reading.author_name || "Chercheur"}</span>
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
                      En examen
                    </button>
                  )}
                  {reading.status !== "closed" && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(reading, "closed")}
                      className="btn-primary text-xs py-1.5"
                    >
                      Archiver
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
          <ResearchFormModal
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

function ResearchFormModal({
  report,
  onClose,
  onSaved,
}: {
  report: ResearchReport | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(report?.title ?? "");
  const [category, setCategory] = useState<ResearchCategory>(
    report?.category ?? "decouverte",
  );
  const [subject, setSubject] = useState(report?.subject ?? "");
  const [occurredDate, setOccurredDate] = useState(
    dateInputValue(report?.occurred_at ?? Date.now()),
  );
  const [content, setContent] = useState(report?.content ?? "");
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
    const occurredAt = parseDateInput(occurredDate) ?? Date.now();
    const res = report
      ? await updateResearchReport(report.id, {
          category,
          title: title.trim(),
          subject: subject.trim() || null,
          occurred_at: occurredAt,
          content: content.trim(),
        })
      : await createResearchReport({
          category,
          title: title.trim(),
          subject: subject.trim() || undefined,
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
            {report ? "Modifier le rapport de recherche" : "Nouveau rapport de recherche"}
          </h2>
        </header>

        <div className="flex-1 min-h-0 overflow-auto p-6 space-y-4 fancy-scroll">
          <div>
            <label className="label">Titre *</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Étude des cristaux d'aether, Traduction de la stèle…"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="label">Catégorie</label>
              <select
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value as ResearchCategory)}
              >
                <option value="decouverte">Découverte</option>
                <option value="experience">Expérience / Étude</option>
                <option value="analyse">Analyse / Archive</option>
              </select>
            </div>
            <div>
              <label className="label">Sujet / Domaine</label>
              <input
                className="input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ex: Runes, Alchimie, Faune…"
              />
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
            <label className="label">Contenu du rapport *</label>
            <textarea
              className="textarea"
              rows={8}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Observations, hypothèses, protocole, conclusions…"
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
            {saving ? "Enregistrement…" : "Enregistrer"}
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
