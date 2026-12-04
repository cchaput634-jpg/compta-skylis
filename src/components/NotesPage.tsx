import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Globe,
  Lock,
  Pencil,
  Pin,
  PinOff,
  Plus,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { createNote, deleteNote, fetchNotes, updateNote } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { NoteColor, NoteItem, NoteScope } from "@/types";

interface Props {
  canEditNation: boolean;
  canViewCouncil: boolean;
  canEditCouncil: boolean;
}

const NOTE_COLORS: ReadonlyArray<{
  value: NoteColor;
  label: string;
  swatch: string;
}> = [
  { value: "amber", label: "Or / Jaune", swatch: "bg-amber-300 border-amber-500" },
  { value: "sky", label: "Azur", swatch: "bg-sky-300 border-sky-500" },
  { value: "emerald", label: "Émeraude", swatch: "bg-emerald-300 border-emerald-500" },
  { value: "rose", label: "Rose", swatch: "bg-rose-300 border-rose-500" },
  { value: "purple", label: "Améthyste", swatch: "bg-purple-300 border-purple-500" },
  { value: "slate", label: "Ardoise", swatch: "bg-slate-300 border-slate-500" },
];

export function NotesPage({
  canEditNation,
  canViewCouncil,
  canEditCouncil,
}: Props) {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [board, setBoard] = useState<NoteScope>("nation");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<NoteItem | "new" | null>(null);

  useEffect(() => {
    if (board === "council" && !canViewCouncil) setBoard("nation");
  }, [board, canViewCouncil]);

  async function refresh() {
    setLoading(true);
    setNotes(await fetchNotes());
    setLoading(false);
  }

  useEffect(() => {
    void refresh();
  }, []);

  const canEditCurrent = board === "council" ? canEditCouncil : canEditNation;

  const nationCount = useMemo(
    () => notes.filter((n) => n.scope === "nation").length,
    [notes],
  );
  const councilCount = useMemo(
    () => notes.filter((n) => n.scope === "council").length,
    [notes],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      if (n.scope !== board) return false;
      if (!q) return true;
      const h = `${n.title} ${n.content ?? ""} ${n.created_by_name ?? ""}`.toLowerCase();
      return h.includes(q);
    });
  }, [notes, board, query]);

  async function handleTogglePin(n: NoteItem) {
    await updateNote(n.id, { pinned: !n.pinned });
    await refresh();
  }

  async function handleDelete(n: NoteItem) {
    if (!confirm(`Supprimer le post-it « ${n.title} » ?`)) return;
    await deleteNote(n.id);
    await refresh();
  }

  return (
    <section className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-sky-gradient tracking-wider title-shimmer">
            Tableau des Notes
          </h1>
          <p className="text-ink-soft italic mt-1">
            {board === "council"
              ? "Post-it privés réservés aux rôles autorisés du Haut Conseil."
              : "Post-it partagés visibles par toute la Nation."}
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un post-it…"
            className="input max-w-[220px]"
          />
          {canEditCurrent && (
            <button
              type="button"
              onClick={() => setEditing("new")}
              className="btn-gold"
            >
              <Plus className="h-4 w-4" />
              <span>Nouveau post-it</span>
            </button>
          )}
        </div>
      </div>

      {/* Sélecteur des deux tableaux : Nation vs Haut Conseil */}
      <div className="mt-4 inline-flex items-center flex-wrap gap-1.5 p-1.5 rounded-xl bg-white/70 border border-sky-200/80 shadow-xs">
        <button
          type="button"
          onClick={() => setBoard("nation")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-display tracking-wider transition-colors ${
            board === "nation"
              ? "bg-sky-700 text-white shadow-xs"
              : "text-sky-800 hover:bg-sky-50"
          }`}
        >
          <Globe className="h-4 w-4" />
          <span>Nation ({nationCount})</span>
        </button>

        {canViewCouncil && (
          <button
            type="button"
            onClick={() => setBoard("council")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-display tracking-wider transition-colors ${
              board === "council"
                ? "bg-purple-700 text-white shadow-xs"
                : "text-sky-800 hover:bg-sky-50"
            }`}
          >
            <Lock className="h-4 w-4" />
            <span>Haut Conseil ({councilCount})</span>
          </button>
        )}
      </div>

      <hr className="section-divider" />

      {loading ? (
        <div className="card p-8 text-center text-ink-soft">Chargement…</div>
      ) : visible.length === 0 ? (
        <div className="card p-10 text-center text-ink-soft italic">
          <StickyNote className="h-8 w-8 mx-auto mb-2 opacity-50" />
          Aucun post-it sur ce tableau pour le moment.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map((n) => (
            <motion.article
              key={n.id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`sticky-note note-${n.color} p-5 rounded-2xl border flex flex-col gap-3 relative`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    {n.pinned && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider opacity-80">
                        <Pin className="h-3 w-3" /> Épinglé
                      </span>
                    )}
                    {n.scope === "council" && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider opacity-75">
                        <Lock className="h-3 w-3" /> Haut Conseil
                      </span>
                    )}
                  </div>
                  <h2 className="font-display text-lg leading-snug break-words">
                    {n.title}
                  </h2>
                </div>

                {canEditCurrent && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePin(n)}
                      className="p-1.5 rounded-lg hover:bg-black/10 transition-colors"
                      title={n.pinned ? "Désépingler" : "Épingler en haut"}
                    >
                      {n.pinned ? (
                        <PinOff className="h-3.5 w-3.5" />
                      ) : (
                        <Pin className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(n)}
                      className="p-1.5 rounded-lg hover:bg-black/10 transition-colors"
                      title="Modifier"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(n)}
                      className="p-1.5 rounded-lg hover:bg-red-500/20 text-red-700 dark:text-red-300 transition-colors"
                      title="Supprimer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {n.content && (
                <p className="text-sm whitespace-pre-line leading-relaxed break-words flex-1">
                  {n.content}
                </p>
              )}

              <div className="mt-auto pt-2 border-t border-current/15 flex items-center justify-between text-[11px] opacity-75">
                <span>{n.created_by_name || "Anonyme"}</span>
                <span>{formatDate(n.updated_at)}</span>
              </div>
            </motion.article>
          ))}
        </div>
      )}

      <AnimatePresence>
        {editing && (
          <NoteFormModal
            note={editing === "new" ? null : editing}
            defaultScope={board}
            canEditNation={canEditNation}
            canEditCouncil={canEditCouncil}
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

function NoteFormModal({
  note,
  defaultScope,
  canEditNation,
  canEditCouncil,
  onClose,
  onSaved,
}: {
  note: NoteItem | null;
  defaultScope: NoteScope;
  canEditNation: boolean;
  canEditCouncil: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [scope, setScope] = useState<NoteScope>(note?.scope ?? defaultScope);
  const [title, setTitle] = useState(note?.title ?? "");
  const [content, setContent] = useState(note?.content ?? "");
  const [color, setColor] = useState<NoteColor>(
    note?.color ?? (defaultScope === "council" ? "purple" : "amber"),
  );
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    if (!title.trim()) {
      setError("Le titre est requis.");
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      scope,
      title: title.trim(),
      content: content.trim() || undefined,
      color,
      pinned,
    };
    const res = note
      ? await updateNote(note.id, payload)
      : await createNote(payload);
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
        className="card relative w-full max-w-lg p-6"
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
          {note ? "Modifier le post-it" : "Nouveau post-it"}
        </h2>
        <hr className="section-divider" />

        <div className="space-y-3">
          {canEditNation && canEditCouncil && (
            <div>
              <label className="label">Tableau</label>
              <select
                className="select"
                value={scope}
                onChange={(e) => setScope(e.target.value as NoteScope)}
              >
                <option value="nation">Nation (tous les membres)</option>
                <option value="council">Haut Conseil (rôles autorisés)</option>
              </select>
            </div>
          )}

          <div>
            <label className="label">Titre *</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Réunion dimanche 21h"
              autoFocus
            />
          </div>

          <div>
            <label className="label">Contenu</label>
            <textarea
              className="textarea"
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Écris ta note ici…"
            />
          </div>

          <div>
            <label className="label">Couleur du post-it</label>
            <div className="flex flex-wrap gap-2">
              {NOTE_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setColor(c.value)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-all ${
                    color === c.value
                      ? "ring-2 ring-sky-500 ring-offset-1 border-sky-600 font-semibold"
                      : "border-sky-300/60 opacity-80 hover:opacity-100"
                  }`}
                >
                  <span className={`h-3 w-3 rounded-full border ${c.swatch}`} />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="accent-sky-600 h-4 w-4"
            />
            <Pin className="h-3.5 w-3.5" />
            <span>Épingler en haut du tableau</span>
          </label>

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
