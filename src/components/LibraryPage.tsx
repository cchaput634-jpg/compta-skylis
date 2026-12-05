import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Lock, LockOpen, Shield } from "lucide-react";
import { BOOKS } from "@/data/books";
import { fetchLockedBooks, setBookRestricted } from "@/lib/api";
import type { Book } from "@/types";
import { BookSpine } from "./BookSpine";
import { Shelf } from "./Shelf";
import { BookReader } from "./BookReader";
import { showToastMessage } from "./InlineConfirmButton";

interface Props {
  isSuper: boolean;
  canManageLocks: boolean;
  refreshKey?: number;
}

export function LibraryPage({
  isSuper,
  canManageLocks,
  refreshKey = 0,
}: Props) {
  const [openBook, setOpenBook] = useState<Book | null>(null);
  const [restricted, setRestricted] = useState<Set<string>>(new Set());
  const [allowed, setAllowed] = useState<Set<string>>(new Set());
  const [showLocksPanel, setShowLocksPanel] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const locked = await fetchLockedBooks();
    setRestricted(new Set(locked.restrictedBookIds));
    setAllowed(new Set(locked.allowedBookIds));
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, refreshKey]);

  function canOpen(bookId: string): boolean {
    if (!restricted.has(bookId)) return true;
    return isSuper || allowed.has(bookId);
  }

  function handleBookClick(book: Book) {
    if (canOpen(book.id)) {
      setOpenBook(book);
    } else {
      showToastMessage(
        `« ${book.title} » est réservé aux rôles autorisés. Demande l'accès au Haut Conseil.`,
      );
    }
  }

  async function handleToggleRestricted(book: Book) {
    const next = !restricted.has(book.id);
    setBusyId(book.id);
    await setBookRestricted(book.id, next);
    setBusyId(null);
    await refresh();
  }

  return (
    <section className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-sky-gradient tracking-wider title-shimmer">
            Bibliothèque de Skylis
          </h1>
          <p className="text-ink-soft italic mt-1">
            Effleurez un dos de livre pour l'ouvrir.
          </p>
        </div>

        {canManageLocks && (
          <button
            type="button"
            onClick={() => setShowLocksPanel((v) => !v)}
            className="btn-ghost self-start sm:self-auto"
          >
            <Shield className="h-4 w-4" />
            <span>Accès aux ouvrages</span>
          </button>
        )}
      </div>

      {/* Panneau de gestion des verrous par ouvrage (Admin) */}
      <AnimatePresence>
        {showLocksPanel && canManageLocks && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden mt-4"
          >
            <div className="card-gold p-4 space-y-3">
              <div className="text-sm text-ink-soft">
                Un ouvrage <strong className="text-ink">public</strong> peut être
                lu par tous les Skyborns. Un ouvrage{" "}
                <strong className="text-ink">restreint</strong> n'est ouvrable
                que par les rôles ayant sa permission dans{" "}
                <strong className="text-ink">Admin → Rôles → Bibliothèque</strong>.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {BOOKS.map((book) => {
                  const isLocked = restricted.has(book.id);
                  return (
                    <div
                      key={book.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/70 border border-sky-200/80"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-ink truncate">
                          {book.title}
                        </div>
                        <div className="text-[11px] text-ink-soft">
                          {isLocked ? "Restreint par rôle" : "Public (tous)"}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === book.id}
                        onClick={() => handleToggleRestricted(book)}
                        className={`text-xs px-2.5 py-1 rounded-lg border inline-flex items-center gap-1 shrink-0 transition-colors ${
                          isLocked
                            ? "bg-amber-100 text-amber-800 border-amber-300 font-medium"
                            : "btn-ghost py-1"
                        }`}
                      >
                        {isLocked ? (
                          <>
                            <Lock className="h-3 w-3" /> Restreint
                          </>
                        ) : (
                          <>
                            <LockOpen className="h-3 w-3" /> Public
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <hr className="section-divider" />

      {/* Étagère de livres 3D */}
      <div className="card p-4 sm:p-6">
        <div className="relative max-w-4xl mx-auto">
          <div className="absolute inset-y-0 -left-2 w-3 shelf-side rounded-sm hidden sm:block" />
          <div className="absolute inset-y-0 -right-2 w-3 shelf-side rounded-sm hidden sm:block" />

          <div className="py-4">
            <Shelf>
              {BOOKS.map((book, idx) => (
                <BookSpine
                  key={book.id}
                  book={book}
                  onOpen={() => handleBookClick(book)}
                  leaning={idx === BOOKS.length - 1}
                  locked={restricted.has(book.id) && !canOpen(book.id)}
                />
              ))}
            </Shelf>
          </div>
        </div>

        {/* Index discret des ouvrages sous l'étagère */}
        <div className="mt-8 pt-5 border-t border-sky-200/70 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {BOOKS.map((book) => {
            const lockedForMe = restricted.has(book.id) && !canOpen(book.id);
            return (
              <button
                key={book.id}
                type="button"
                onClick={() => handleBookClick(book)}
                className="flex items-start gap-3 p-3 rounded-xl bg-white/60 border border-sky-200/70 hover:border-sky-400 text-left transition-all"
              >
                <span
                  className="h-9 w-3 rounded-xs shrink-0 mt-0.5 shadow-xs"
                  style={{ background: book.spineColor }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-sm font-semibold text-sky-900 truncate">
                      {book.title}
                    </span>
                    {lockedForMe && (
                      <Lock className="h-3.5 w-3.5 text-gold-700 shrink-0" />
                    )}
                  </div>
                  {book.summary && (
                    <div className="text-xs text-ink-soft line-clamp-2 mt-0.5">
                      {book.summary}
                    </div>
                  )}
                  <div className="text-[11px] text-ink-soft/60 italic mt-1 inline-flex items-center gap-1">
                    <BookOpen className="h-3 w-3" />
                    <span>{book.author ?? "Auteur inconnu"}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-6 text-center font-body italic text-xs text-ink-soft">
        « Que le vent porte vos lectures. »
      </p>

      <AnimatePresence>
        {openBook && (
          <BookReader book={openBook} onClose={() => setOpenBook(null)} />
        )}
      </AnimatePresence>
    </section>
  );
}
