import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Eye,
  Globe,
  Lock,
  Maximize2,
  Pencil,
  Pin,
  PinOff,
  Plus,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import {
  createNote,
  deleteNote,
  fetchCitizens,
  fetchNotes,
  updateNote,
} from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { Citizen, NoteColor, NoteItem, NoteScope } from "@/types";
import { confirmAction } from "./ConfirmDialog";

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
  { value: "amber", label: "Jaune", swatch: "bg-yellow-300 border-yellow-500" },
  { value: "rose", label: "Rose", swatch: "bg-pink-300 border-pink-500" },
  { value: "sky", label: "Bleu", swatch: "bg-sky-300 border-sky-500" },
  { value: "emerald", label: "Vert", swatch: "bg-emerald-300 border-emerald-500" },
  { value: "purple", label: "Violet", swatch: "bg-purple-300 border-purple-500" },
  { value: "slate", label: "Blanc", swatch: "bg-slate-100 border-slate-400" },
];

/** Inclinaison organique déterministe (-2.6° à +2.6°) par post-it */
function getNoteTilt(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) % 1000;
  }
  return ((h % 53) - 26) / 10;
}

/** Position par défaut en cascade propre pour les notes sans coordonnées */
function defaultCoords(index: number): { x: number; y: number } {
  const cols = 4;
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: 3 + col * 23,
    y: 24 + row * 225,
  };
}

export function NotesPage({
  canEditNation,
  canViewCouncil,
  canEditCouncil,
}: Props) {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [citizens, setCitizens] = useState<Citizen[]>([]);
  const [loading, setLoading] = useState(true);
  const [board, setBoard] = useState<NoteScope>("nation");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<NoteItem | "new" | null>(null);
  const [reading, setReading] = useState<NoteItem | null>(null);

  // État de drag & drop en direct sur le tableau en liège
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const dragOrigin = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    startXPct: number;
    startYPx: number;
    boardW: number;
    moved: boolean;
  } | null>(null);

  const nationCount = useMemo(
    () => notes.filter((n) => n.scope === "nation").length,
    [notes],
  );
  const councilCount = useMemo(
    () => notes.filter((n) => n.scope === "council").length,
    [notes],
  );
  const showCouncilTab = canViewCouncil || councilCount > 0;

  useEffect(() => {
    if (board === "council" && !showCouncilTab) setBoard("nation");
  }, [board, showCouncilTab]);

  async function refresh() {
    setLoading(true);
    const [n, c] = await Promise.all([
      fetchNotes(),
      canEditCouncil ? fetchCitizens() : Promise.resolve([]),
    ]);
    setNotes(n);
    setCitizens(c);
    setLoading(false);
  }

  useEffect(() => {
    void refresh();
  }, [canEditCouncil]);

  const canEditCurrent = board === "council" ? canEditCouncil : canEditNation;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      if (n.scope !== board) return false;
      if (!q) return true;
      const h = `${n.title} ${n.content ?? ""} ${n.created_by_name ?? ""}`.toLowerCase();
      return h.includes(q);
    });
  }, [notes, board, query]);

  // Hauteur dynamique du tableau en liège pour contenir toutes les notes
  const boardHeight = useMemo(() => {
    let maxY = 560;
    visible.forEach((n, idx) => {
      const y = n.pos_y ?? defaultCoords(idx).y;
      if (y + 240 > maxY) maxY = y + 240;
    });
    return maxY;
  }, [visible]);

  async function handleTogglePin(n: NoteItem) {
    await updateNote(n.id, { pinned: !n.pinned });
    const updated = await fetchNotes();
    setNotes(updated);
    if (reading?.id === n.id) {
      setReading(updated.find((x) => x.id === n.id) ?? null);
    }
  }

  async function handleDelete(n: NoteItem) {
    if (!(await confirmAction(`Supprimer le post-it « ${n.title} » ?`))) return;
    await deleteNote(n.id);
    if (reading?.id === n.id) setReading(null);
    await refresh();
  }

  function handlePointerDown(
    e: React.PointerEvent<HTMLElement>,
    n: NoteItem,
    idx: number,
  ) {
    if (!canEditCurrent) return;
    // Ignore si clic sur un bouton d'action
    if ((e.target as HTMLElement).closest("button")) return;
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return;

    const fallback = defaultCoords(idx);
    const startXPct = n.pos_x ?? fallback.x;
    const startYPx = n.pos_y ?? fallback.y;

    e.currentTarget.setPointerCapture(e.pointerId);
    dragOrigin.current = {
      id: n.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startXPct,
      startYPx,
      boardW: rect.width,
      moved: false,
    };
    setDraggingId(n.id);
    setDragPos({ x: startXPct, y: startYPx });
  }

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    const orig = dragOrigin.current;
    if (!orig) return;
    const dx = e.clientX - orig.startClientX;
    const dy = e.clientY - orig.startClientY;
    if (!orig.moved && Math.hypot(dx, dy) > 4) {
      orig.moved = true;
    }
    const noteWidthPct = Math.min(45, (215 / Math.max(320, orig.boardW)) * 100);
    const nextX = Math.max(
      1,
      Math.min(100 - noteWidthPct - 1, orig.startXPct + (dx / orig.boardW) * 100),
    );
    const nextY = Math.max(12, orig.startYPx + dy);
    setDragPos({ x: Math.round(nextX * 10) / 10, y: Math.round(nextY) });
  }

  async function handlePointerUp(e: React.PointerEvent<HTMLElement>) {
    const orig = dragOrigin.current;
    if (!orig) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const finalPos = dragPos;
    const wasMoved = orig.moved;
    const noteId = orig.id;
    dragOrigin.current = null;
    setDraggingId(null);
    setDragPos(null);

    if (wasMoved && finalPos) {
      // Mise à jour optimiste locale puis sauvegarde D1
      setNotes((prev) =>
        prev.map((item) =>
          item.id === noteId
            ? { ...item, pos_x: finalPos.x, pos_y: finalPos.y }
            : item,
        ),
      );
      await updateNote(noteId, { pos_x: finalPos.x, pos_y: finalPos.y });
    } else {
      // Simple clic sans glisser → ouvre la lecture agrandie du post-it
      const target = notes.find((item) => item.id === noteId);
      if (target) setReading(target);
    }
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
              ? "Tableau privé du Haut Conseil — glisse les post-it où tu veux."
              : "Tableau partagé de la Nation — visible par tous les Skyborns."}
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

      {/* Barre supérieure : sélecteur Nation / Haut Conseil + compteur */}
      <div className="mt-4 flex items-center justify-between flex-wrap gap-3">
        <div className="inline-flex items-center flex-wrap gap-1.5 p-1.5 rounded-xl bg-white/70 border border-sky-200/80 shadow-xs">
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

          {showCouncilTab && (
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
              <span>
                {canViewCouncil ? "Haut Conseil" : "Partagées avec moi"} ({councilCount})
              </span>
            </button>
          )}
        </div>

        <span className="text-xs italic text-ink-soft">
          {visible.length} post-it{visible.length > 1 ? "s" : ""}
          {canEditCurrent ? " · glisser-déposer activé" : ""}
        </span>
      </div>

      {/* Tableau en liège */}
      <div className="mt-4">
        {loading ? (
          <div className="corkboard rounded-2xl min-h-[420px] grid place-items-center">
            <div className="px-4 py-2 rounded-lg bg-black/35 text-amber-100 text-sm">
              Chargement du tableau…
            </div>
          </div>
        ) : visible.length === 0 ? (
          <div className="corkboard rounded-2xl min-h-[420px] grid place-items-center p-8 text-center">
            <div className="px-6 py-4 rounded-xl bg-black/30 backdrop-blur-xs text-amber-100/90 italic">
              <StickyNote className="h-8 w-8 mx-auto mb-2 opacity-80" />
              Aucun post-it punaisé sur ce tableau pour l'instant.
            </div>
          </div>
        ) : (
          <>
            {/* Desktop / Tablette : tableau en liège libre avec glisser-déposer */}
            <div
              ref={boardRef}
              className="corkboard hidden md:block relative rounded-2xl w-full overflow-hidden"
              style={{ minHeight: `${boardHeight}px` }}
            >
              {visible.map((n, idx) => {
                const isDragging = draggingId === n.id;
                const fallback = defaultCoords(idx);
                const x = isDragging && dragPos ? dragPos.x : (n.pos_x ?? fallback.x);
                const y = isDragging && dragPos ? dragPos.y : (n.pos_y ?? fallback.y);
                const tilt = isDragging ? 0 : getNoteTilt(n.id);

                return (
                  <article
                    key={n.id}
                    data-dragging={isDragging ? "true" : undefined}
                    onPointerDown={(e) => handlePointerDown(e, n, idx)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onClick={() => {
                      if (!canEditCurrent) setReading(n);
                    }}
                    style={{
                      left: `${x}%`,
                      top: `${y}px`,
                      transform: `rotate(${tilt}deg)${isDragging ? " scale(1.04)" : ""}`,
                      zIndex: isDragging ? 40 : n.pinned ? 20 : 10,
                    }}
                    className={`cork-note paper-${n.color} group absolute w-[216px] h-[216px] overflow-hidden p-4 pt-6 flex flex-col ${
                      canEditCurrent
                        ? "cursor-grab active:cursor-grabbing"
                        : "cursor-pointer"
                    }`}
                  >
                    {/* Punaise centrée en haut */}
                    <span
                      className={`pushpin ${n.pinned ? "pushpin-gold" : ""} absolute top-2 left-1/2 -translate-x-1/2 pointer-events-none`}
                      title={n.pinned ? "Épinglé" : undefined}
                    />

                    {/* Boutons discrets au survol */}
                    <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity bg-black/10 rounded-md p-0.5">
                      <button
                        type="button"
                        onClick={() => setReading(n)}
                        className="p-1 rounded hover:bg-black/15"
                        title="Agrandir pour lire"
                      >
                        <Maximize2 className="h-3 w-3" />
                      </button>
                      {canEditCurrent && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleTogglePin(n)}
                            className="p-1 rounded hover:bg-black/15"
                            title={n.pinned ? "Punaise standard" : "Punaise dorée (épingler)"}
                          >
                            {n.pinned ? (
                              <PinOff className="h-3 w-3" />
                            ) : (
                              <Pin className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditing(n)}
                            className="p-1 rounded hover:bg-black/15"
                            title="Modifier"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(n)}
                            className="p-1 rounded hover:bg-red-600/25 text-red-900"
                            title="Supprimer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>

                    <h2 className="font-display text-[14px] font-semibold leading-snug line-clamp-2 break-words shrink-0">
                      {n.title}
                    </h2>

                    {n.content && (
                      <p className="mt-1.5 text-[13px] leading-snug whitespace-pre-line break-words line-clamp-4 flex-1 overflow-hidden">
                        {n.content}
                      </p>
                    )}

                    {(n.content?.length ?? 0) > 110 && (
                      <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider opacity-70">
                        Cliquer pour lire en entier →
                      </div>
                    )}

                    {n.scope === "council" && n.shared_with?.length > 0 && (
                      <div className="mt-1 inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-black/10 truncate max-w-full shrink-0">
                        <Eye className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate">
                          +{n.shared_with.map((s) => s.name).join(", ")}
                        </span>
                      </div>
                    )}

                    <div className="mt-auto pt-1.5 border-t border-black/10 flex items-center justify-between text-[10px] opacity-65 shrink-0">
                      <span className="truncate max-w-[100px]">
                        {n.created_by_name || "Anonyme"}
                      </span>
                      <span>{formatDate(n.updated_at)}</span>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Mobile : grille propre sur le tableau en liège */}
            <div className="corkboard md:hidden rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {visible.map((n) => (
                <article
                  key={n.id}
                  onClick={() => setReading(n)}
                  style={{ transform: `rotate(${getNoteTilt(n.id) * 0.5}deg)` }}
                  className={`cork-note paper-${n.color} relative h-[205px] overflow-hidden p-4 pt-6 flex flex-col cursor-pointer`}
                >
                  <span
                    className={`pushpin ${n.pinned ? "pushpin-gold" : ""} absolute top-2 left-1/2 -translate-x-1/2`}
                  />
                  {canEditCurrent && (
                    <div
                      className="absolute top-1.5 right-1.5 flex items-center gap-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleTogglePin(n)}
                        className="p-1 rounded hover:bg-black/15"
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
                        className="p-1 rounded hover:bg-black/15"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(n)}
                        className="p-1 rounded hover:bg-red-600/25 text-red-900"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  <h2 className="font-display text-base font-semibold leading-snug line-clamp-2 break-words shrink-0">
                    {n.title}
                  </h2>
                  {n.content && (
                    <p className="mt-1.5 text-sm leading-snug whitespace-pre-line break-words line-clamp-4 flex-1 overflow-hidden">
                      {n.content}
                    </p>
                  )}
                  {(n.content?.length ?? 0) > 110 && (
                    <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider opacity-70">
                      Toucher pour lire →
                    </div>
                  )}
                  {n.scope === "council" && n.shared_with?.length > 0 && (
                    <div className="mt-1 inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-black/10 truncate max-w-full shrink-0">
                      <Eye className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        +{n.shared_with.map((s) => s.name).join(", ")}
                      </span>
                    </div>
                  )}
                  <div className="mt-auto pt-1.5 border-t border-black/10 flex items-center justify-between text-[11px] opacity-65 shrink-0">
                    <span>{n.created_by_name || "Anonyme"}</span>
                    <span>{formatDate(n.updated_at)}</span>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </div>

      <AnimatePresence>
        {reading && (
          <NoteReaderModal
            note={reading}
            canEdit={
              reading.scope === "council" ? canEditCouncil : canEditNation
            }
            onClose={() => setReading(null)}
            onTogglePin={() => handleTogglePin(reading)}
            onEdit={() => {
              const target = reading;
              setReading(null);
              setEditing(target);
            }}
            onDelete={() => handleDelete(reading)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editing && (
          <NoteFormModal
            note={editing === "new" ? null : editing}
            defaultScope={board}
            nextIndex={visible.length}
            citizens={citizens}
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

function NoteReaderModal({
  note,
  canEdit,
  onClose,
  onTogglePin,
  onEdit,
  onDelete,
}: {
  note: NoteItem;
  canEdit: boolean;
  onClose: () => void;
  onTogglePin: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.94, y: 16, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.94, y: 16, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="card relative w-full max-w-2xl max-h-[88vh] flex flex-col p-0 overflow-hidden"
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
          <div className="flex items-center flex-wrap gap-2">
            <span className="badge text-xs">
              {note.scope === "council" ? (
                <>
                  <Lock className="h-3 w-3" /> Haut Conseil
                </>
              ) : (
                <>
                  <Globe className="h-3 w-3" /> Nation
                </>
              )}
            </span>
            {note.pinned && (
              <span className="badge-gold badge text-xs">
                <Pin className="h-3 w-3" /> Épinglé
              </span>
            )}
          </div>

          <h2 className="font-display text-2xl text-sky-gradient tracking-wider pr-8">
            {note.title}
          </h2>

          <div className="flex items-center flex-wrap gap-3 text-xs text-ink-soft">
            <span>Par {note.created_by_name || "Anonyme"}</span>
            <span>· Mis à jour le {formatDate(note.updated_at)}</span>
          </div>

          {note.scope === "council" && note.shared_with?.length > 0 && (
            <div className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-purple-100 text-purple-800 border border-purple-300">
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span>
                Partagé avec : {note.shared_with.map((s) => s.name).join(", ")}
              </span>
            </div>
          )}
        </header>

        <div className="flex-1 min-h-0 overflow-auto p-6 fancy-scroll">
          {note.content ? (
            <div className="text-base sm:text-lg text-ink whitespace-pre-line leading-relaxed">
              {note.content}
            </div>
          ) : (
            <div className="text-sm italic text-ink-soft">
              Ce post-it ne contient pas de texte supplémentaire.
            </div>
          )}
        </div>

        <footer className="px-6 py-3.5 border-t border-sky-200 flex items-center justify-between gap-2 flex-wrap">
          {canEdit ? (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={onTogglePin}
                className="btn-ghost text-xs py-1.5"
              >
                {note.pinned ? (
                  <>
                    <PinOff className="h-3.5 w-3.5" /> Retirer la punaise dorée
                  </>
                ) : (
                  <>
                    <Pin className="h-3.5 w-3.5" /> Punaise dorée
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onEdit}
                className="btn-ghost text-xs py-1.5"
              >
                <Pencil className="h-3.5 w-3.5" /> Modifier
              </button>
              <button
                type="button"
                onClick={onDelete}
                className="btn-danger text-xs py-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" /> Supprimer
              </button>
            </div>
          ) : (
            <div />
          )}

          <button type="button" onClick={onClose} className="btn-primary text-xs py-1.5">
            Fermer
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function NoteFormModal({
  note,
  defaultScope,
  nextIndex,
  citizens,
  canEditNation,
  canEditCouncil,
  onClose,
  onSaved,
}: {
  note: NoteItem | null;
  defaultScope: NoteScope;
  nextIndex: number;
  citizens: Citizen[];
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
  const [sharedIds, setSharedIds] = useState<Set<string>>(
    new Set(note?.shared_with?.map((s) => s.id) ?? []),
  );
  const [memberSearch, setMemberSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleShared(id: string) {
    setSharedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const filteredCitizens = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return citizens;
    return citizens.filter((c) => c.name.toLowerCase().includes(q));
  }, [citizens, memberSearch]);

  async function handleSave() {
    if (!title.trim()) {
      setError("Le titre est requis.");
      return;
    }
    setSaving(true);
    setError(null);
    const pos = defaultCoords(nextIndex);
    const payload = {
      scope,
      title: title.trim(),
      content: content.trim() || undefined,
      color,
      pinned,
      shared_citizen_ids: scope === "council" ? [...sharedIds] : [],
      ...(note ? {} : { pos_x: pos.x, pos_y: pos.y }),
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
            {note ? "Modifier le post-it" : "Nouveau post-it"}
          </h2>
        </header>

        <div className="flex-1 min-h-0 overflow-auto p-6 space-y-3 fancy-scroll">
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

          {scope === "council" && (
            <div>
              <label className="label">
                Partager aussi avec des membres ({sharedIds.size})
              </label>
              <input
                type="search"
                className="input mb-2"
                placeholder="Rechercher un Skyborn à inviter…"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
              />
              <div className="max-h-36 overflow-auto rounded-xl border border-sky-200 bg-white/70 p-2 grid grid-cols-1 sm:grid-cols-2 gap-1 fancy-scroll">
                {filteredCitizens.length === 0 ? (
                  <div className="col-span-full text-xs italic text-ink-soft p-2 text-center">
                    Aucun Skyborn disponible.
                  </div>
                ) : (
                  filteredCitizens.map((c) => {
                    const checked = sharedIds.has(c.id);
                    return (
                      <label
                        key={c.id}
                        className={`flex items-center gap-2 px-2 py-1 rounded-lg text-sm cursor-pointer border transition-colors ${
                          checked
                            ? "bg-purple-100 border-purple-400 font-medium"
                            : "border-transparent hover:bg-sky-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleShared(c.id)}
                          className="accent-purple-600"
                        />
                        <span className="truncate">{c.name}</span>
                      </label>
                    );
                  })
                )}
              </div>
              <p className="text-xs text-ink-soft mt-1 italic">
                Les membres cochés pourront voir uniquement ce post-it en plus
                du Haut Conseil.
              </p>
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-sm cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="accent-sky-600 h-4 w-4"
            />
            <Pin className="h-3.5 w-3.5" />
            <span>Punaise dorée (mettre en avant)</span>
          </label>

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
