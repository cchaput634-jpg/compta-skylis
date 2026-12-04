import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Info, X } from "lucide-react";

interface Props {
  onConfirm: () => void | Promise<void>;
  /** Contenu du bouton initial (ex: icône poubelle) */
  children: React.ReactNode;
  className?: string;
  title?: string;
  ariaLabel?: string;
  disabled?: boolean;
  /** Libellé court affiché au 2e clic */
  confirmText?: string;
  /** Style du bouton de confirmation */
  tone?: "danger" | "primary";
}

/**
 * Bouton de confirmation directement sur place (zéro popup / zéro fenêtre).
 * 1er clic → se transforme en [Confirmer] [✕] pendant 4 secondes.
 * 2e clic → exécute l'action.
 */
export function InlineConfirmButton({
  onConfirm,
  children,
  className = "btn-danger",
  title,
  ariaLabel,
  disabled = false,
  confirmText = "Confirmer ?",
  tone = "danger",
}: Props) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4500);
    return () => clearTimeout(t);
  }, [armed]);

  async function handleConfirm(e: React.MouseEvent) {
    e.stopPropagation();
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
      setArmed(false);
    }
  }

  if (armed) {
    return (
      <span
        className="inline-flex items-center gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={busy}
          onClick={handleConfirm}
          className={
            tone === "danger"
              ? "inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700 transition-colors shrink-0"
              : "inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shrink-0"
          }
        >
          <Check className="h-3 w-3" />
          <span>{busy ? "…" : confirmText}</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            setArmed(false);
          }}
          className="p-1 rounded-lg bg-black/15 hover:bg-black/25 text-current transition-colors shrink-0"
          title="Annuler"
          aria-label="Annuler"
        >
          <X className="h-3 w-3" />
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        setArmed(true);
      }}
      className={className}
      title={title}
      aria-label={ariaLabel}
    >
      {children}
    </button>
  );
}

/* ===== Petit toast discret (remplace alert(), zéro fenêtre) ===== */

interface ToastItem {
  id: number;
  message: string;
}

type ToastListener = (item: ToastItem | null) => void;
let toastListener: ToastListener | null = null;

export function showToastMessage(message: string) {
  toastListener?.({ id: Date.now(), message });
}

export function ToastHost() {
  const [toast, setToast] = useState<ToastItem | null>(null);

  useEffect(() => {
    toastListener = setToast;
    return () => {
      toastListener = null;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="fixed bottom-4 left-4 z-[95] pointer-events-none max-w-sm">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="pointer-events-auto card px-4 py-3 flex items-center gap-2.5 text-sm text-ink shadow-xl"
          >
            <Info className="h-4 w-4 text-sky-600 shrink-0" />
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
