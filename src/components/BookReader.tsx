import { useEffect } from "react";
import { motion } from "motion/react";
import { X } from "lucide-react";
import type { Book } from "@/types";

export function BookReader({
  book,
  onClose,
}: {
  book: Book;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <motion.div
      key="reader"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-0 z-[80] flex flex-col bg-black/75 backdrop-blur-md"
      onClick={onClose}
    >
      <motion.header
        initial={{ y: -30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.25 }}
        className="flex items-center justify-between gap-4 px-5 sm:px-8 py-3.5 border-b border-sky-200 bg-white/90 shadow-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <h3 className="font-display text-lg sm:text-2xl tracking-wider text-sky-gradient truncate">
            {book.title}
          </h3>
          <p className="font-body italic text-xs sm:text-sm text-ink-soft truncate">
            {book.author ? `écrit par ${book.author}` : "Auteur inconnu"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le livre"
          className="shrink-0 grid h-9 w-9 place-items-center rounded-full btn-ghost p-0"
        >
          <X className="h-5 w-5" />
        </button>
      </motion.header>

      <div
        className="flex-1 min-h-0 bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <iframe
          src={book.source}
          title={book.title}
          className="w-full h-full border-0 bg-white"
          allow="fullscreen"
        />
      </div>
    </motion.div>
  );
}
