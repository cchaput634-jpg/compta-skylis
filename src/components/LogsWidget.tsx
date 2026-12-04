import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RefreshCw, Terminal, X } from "lucide-react";
import { fetchLogs } from "@/lib/api";
import type { AuditLog } from "@/types";

const CATEGORY_LABELS: Record<string, { label: string; cls: string }> = {
  members: { label: "Membres", cls: "bg-sky-100 text-sky-800 border-sky-300" },
  points: { label: "Points", cls: "bg-gold-100 text-gold-800 border-gold-300" },
  missions: {
    label: "Missions",
    cls: "bg-teal-100 text-teal-800 border-teal-300",
  },
  reports: {
    label: "Rapports",
    cls: "bg-rose-100 text-rose-800 border-rose-300",
  },
  notes: {
    label: "Notes",
    cls: "bg-purple-100 text-purple-800 border-purple-300",
  },
  announcements: {
    label: "Annonces",
    cls: "bg-amber-100 text-amber-800 border-amber-300",
  },
  economy: {
    label: "Économie",
    cls: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
  admin: {
    label: "Admin",
    cls: "bg-amber-100 text-amber-800 border-amber-300",
  },
};

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function LogsWidget() {
  const [open, setOpen] = useState(false);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState<string>("all");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLogs(await fetchLogs(200));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((l) => {
      if (category !== "all" && l.category !== category) return false;
      if (!q) return true;
      const h = `${l.action} ${l.details ?? ""} ${l.actor_name ?? ""} ${l.category}`.toLowerCase();
      return h.includes(q);
    });
  }, [logs, category, query]);

  return (
    <>
      {/* Bouton discret en bas à gauche */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-4 left-4 z-40 btn-ghost rounded-full px-3 py-1.5 text-xs opacity-75 hover:opacity-100 shadow-md backdrop-blur-sm"
        title="Ouvrir les journaux d'activité (Logs)"
      >
        <Terminal className="h-3.5 w-3.5" />
        <span>Logs</span>
      </button>

      {/* Modale des journaux */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[75] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 16, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 16, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="card relative w-full max-w-3xl max-h-[85vh] flex flex-col p-0 overflow-hidden"
            >
              <header className="px-5 pt-5 pb-3 border-b border-sky-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Terminal className="h-5 w-5 text-sky-700" />
                  <div>
                    <h2 className="font-display text-xl text-sky-gradient tracking-wider">
                      Journaux d'activité
                    </h2>
                    <p className="text-xs text-ink-soft">
                      Historique des actions effectuées sur le portail.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void load()}
                    className="btn-ghost p-2"
                    title="Rafraîchir"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="btn-ghost p-2"
                    aria-label="Fermer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </header>

              {/* Filtres */}
              <div className="px-5 py-3 border-b border-sky-200/70 flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  className="input max-w-[240px] py-1.5 text-sm"
                  placeholder="Rechercher auteur, action…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <select
                  className="select max-w-[170px] py-1.5 text-sm"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="all">Toutes catégories</option>
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-ink-soft ml-auto">
                  {filtered.length} entrée{filtered.length > 1 ? "s" : ""}
                </span>
              </div>

              {/* Liste */}
              <div className="flex-1 min-h-0 overflow-auto p-4 space-y-1.5 fancy-scroll">
                {loading && logs.length === 0 ? (
                  <div className="text-center text-ink-soft py-8 text-sm">
                    Chargement…
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="text-center text-ink-soft italic py-8 text-sm">
                    Aucune entrée enregistrée pour l'instant.
                  </div>
                ) : (
                  filtered.map((l) => {
                    const cat = CATEGORY_LABELS[l.category] ?? {
                      label: l.category,
                      cls: "bg-slate-100 text-slate-700 border-slate-300",
                    };
                    return (
                      <div
                        key={l.id}
                        className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 px-3 py-2 rounded-xl bg-white/70 border border-sky-200/60 text-sm"
                      >
                        <span className="text-[11px] font-mono text-ink-soft shrink-0 w-24">
                          {formatDateTime(l.created_at)}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] border shrink-0 self-start sm:self-auto ${cat.cls}`}
                        >
                          {cat.label}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="font-medium text-ink">
                            {l.action}
                          </span>
                          {l.details && (
                            <span className="text-ink-soft"> — {l.details}</span>
                          )}
                        </div>
                        <span className="text-xs text-sky-700 font-medium shrink-0">
                          {l.actor_name || l.actor_id}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
