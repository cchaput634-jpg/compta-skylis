import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Info, Trash2, X } from "lucide-react";

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  /** Si true, un seul bouton "OK" (remplace alert()) */
  alertOnly?: boolean;
}

interface ActiveDialog extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

type Listener = (dialog: ActiveDialog | null) => void;
let listener: Listener | null = null;
let pendingResolve: ((value: boolean) => void) | null = null;

/** Affiche une modale de confirmation intégrée au thème Skylis (remplace window.confirm). */
export function confirmAction(
  input: string | ConfirmOptions,
): Promise<boolean> {
  const opts: ConfirmOptions =
    typeof input === "string" ? { message: input } : input;

  return new Promise<boolean>((resolve) => {
    if (pendingResolve) {
      pendingResolve(false);
    }
    pendingResolve = resolve;
    if (listener) {
      listener({ ...opts, resolve });
    } else {
      resolve(false);
    }
  });
}

/** Affiche une modale d'information intégrée au thème Skylis (remplace window.alert). */
export async function notifyDialog(
  message: string,
  title = "Information",
): Promise<void> {
  await confirmAction({
    title,
    message,
    confirmLabel: "Compris",
    tone: "primary",
    alertOnly: true,
  });
}

export function ConfirmDialogHost() {
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);

  useEffect(() => {
    listener = setDialog;
    return () => {
      listener = null;
    };
  }, []);

  function close(result: boolean) {
    if (!dialog) return;
    const res = dialog.resolve;
    pendingResolve = null;
    setDialog(null);
    res(result);
  }

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(false);
      if (e.key === "Enter") close(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog]);

  const tone = dialog?.tone ?? "danger";
  const isDanger = tone === "danger" && !dialog?.alertOnly;

  return (
    <AnimatePresence>
      {dialog && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => close(false)}
        >
          <motion.div
            initial={{ scale: 0.94, y: 14, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 14, opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full max-w-md p-6 ${
              isDanger ? "card border-red-400/50" : "card-gold"
            }`}
          >
            <button
              type="button"
              onClick={() => close(false)}
              aria-label="Fermer"
              className="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-full text-sky-700/70 hover:bg-sky-50"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-start gap-3.5">
              <div
                className={`h-11 w-11 shrink-0 rounded-xl grid place-items-center border ${
                  dialog.alertOnly
                    ? "bg-sky-100 text-sky-700 border-sky-300"
                    : isDanger
                      ? "bg-red-100 text-red-700 border-red-300"
                      : "bg-gold-100 text-gold-700 border-gold-300"
                }`}
              >
                {dialog.alertOnly ? (
                  <Info className="h-5 w-5" />
                ) : isDanger ? (
                  <AlertTriangle className="h-5 w-5" />
                ) : (
                  <CheckCircle2 className="h-5 w-5" />
                )}
              </div>

              <div className="min-w-0 flex-1 pr-4">
                <h3 className="font-display text-lg text-sky-gradient tracking-wider">
                  {dialog.title ??
                    (dialog.alertOnly
                      ? "Information"
                      : isDanger
                        ? "Confirmer la suppression"
                        : "Confirmation")}
                </h3>
                <p className="mt-1.5 text-sm text-ink leading-relaxed">
                  {dialog.message}
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              {!dialog.alertOnly && (
                <button
                  type="button"
                  onClick={() => close(false)}
                  className="btn-ghost text-sm"
                >
                  {dialog.cancelLabel ?? "Annuler"}
                </button>
              )}
              <button
                type="button"
                onClick={() => close(true)}
                autoFocus
                className={
                  isDanger
                    ? "btn-danger text-sm font-semibold px-4 py-2"
                    : "btn-primary text-sm"
                }
              >
                {isDanger && <Trash2 className="h-4 w-4" />}
                <span>
                  {dialog.confirmLabel ??
                    (dialog.alertOnly
                      ? "OK"
                      : isDanger
                        ? "Supprimer"
                        : "Confirmer")}
                </span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
