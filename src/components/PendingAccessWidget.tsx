import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Check, ChevronDown, Trash2, UserPlus } from "lucide-react";
import {
  approvePendingUser,
  fetchCitizens,
  fetchPendingUsers,
  fetchRoleOptions,
  rejectPendingUser,
  type PendingUser,
  type RoleOption,
} from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { Citizen } from "@/types";
import { InlineConfirmButton, showToastMessage } from "./InlineConfirmButton";

interface Props {
  refreshKey?: number;
  onApproved?: () => void;
}

export function PendingAccessWidget({ refreshKey = 0, onApproved }: Props) {
  const [pending, setPending] = useState<PendingUser[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [unlinkedCitizens, setUnlinkedCitizens] = useState<Citizen[]>([]);
  const [selectedRoles, setSelectedRoles] = useState<Record<string, string>>({});
  const [selectedCitizens, setSelectedCitizens] = useState<Record<string, string>>({});
  const [brokenAvatars, setBrokenAvatars] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [p, r, c] = await Promise.all([
      fetchPendingUsers(),
      fetchRoleOptions(),
      fetchCitizens(),
    ]);
    const unlinked = c.filter(
      (item) => !item.discord_id || !item.discord_id.trim(),
    );
    setPending(p);
    setRoles(r);
    setUnlinkedCitizens(unlinked);

    const defaultRole =
      r.find((x) => x.name.toLowerCase() === "skyborn")?.id ?? r[0]?.id ?? "";
    if (defaultRole) {
      setSelectedRoles((prev) => {
        const next = { ...prev };
        for (const u of p) {
          if (!next[u.discord_id]) next[u.discord_id] = defaultRole;
        }
        return next;
      });
    }

    // Pré-remplit automatiquement le Skyborn que le joueur a déclaré dans sa demande
    setSelectedCitizens((prev) => {
      const next = { ...prev };
      for (const u of p) {
        if (
          !next[u.discord_id] &&
          u.requested_citizen_id &&
          unlinked.some((cItem) => cItem.id === u.requested_citizen_id)
        ) {
          next[u.discord_id] = u.requested_citizen_id;
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 45000);
    return () => clearInterval(timer);
  }, [load, refreshKey]);

  if (pending.length === 0) return null;

  async function handleApprove(u: PendingUser) {
    const roleId = selectedRoles[u.discord_id] || undefined;
    const citizenId = selectedCitizens[u.discord_id] || undefined;
    if (!roleId && !citizenId) {
      showToastMessage(
        "Choisis au moins un rôle ou un Skyborn pour valider cet accès.",
      );
      return;
    }
    setBusyId(u.discord_id);
    const res = await approvePendingUser(u.discord_id, {
      role_id: roleId,
      citizen_id: citizenId,
    });
    setBusyId(null);
    if ("error" in res) {
      showToastMessage(res.error);
      return;
    }
    await load();
    onApproved?.();
  }

  async function handleReject(u: PendingUser) {
    setBusyId(u.discord_id);
    await rejectPendingUser(u.discord_id);
    setBusyId(null);
    await load();
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 max-w-[calc(100vw-2rem)]">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="card-gold w-[360px] max-w-full max-h-[70vh] flex flex-col p-0 overflow-hidden"
          >
            <header className="px-4 py-3 border-b border-sky-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-gold-700" />
                <h3 className="font-display text-sm text-gold-gradient tracking-wider uppercase">
                  Demandes d'accès ({pending.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg text-ink-soft hover:bg-sky-50"
                aria-label="Réduire"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </header>

            <div className="flex-1 min-h-0 overflow-auto p-3 space-y-2.5 fancy-scroll">
              {pending.map((u) => {
                const isBusy = busyId === u.discord_id;
                const showAvatar =
                  Boolean(u.avatar) && !brokenAvatars.has(u.discord_id);

                return (
                  <div
                    key={u.discord_id}
                    className="p-3 rounded-xl bg-white/75 border border-sky-200/80 space-y-2"
                  >
                    <div className="flex items-center gap-2.5">
                      {showAvatar ? (
                        <img
                          src={`https://cdn.discordapp.com/avatars/${u.discord_id}/${u.avatar}.png?size=64`}
                          alt=""
                          onError={() =>
                            setBrokenAvatars((prev) =>
                              new Set(prev).add(u.discord_id),
                            )
                          }
                          className="h-8 w-8 rounded-full shrink-0 object-cover"
                        />
                      ) : (
                        <span className="h-8 w-8 rounded-full bg-sky-100 border border-sky-300/60 grid place-items-center text-sky-800 text-xs font-display shrink-0">
                          {u.username.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-ink truncate">
                          {u.username}
                        </div>
                        <div className="text-[11px] text-ink-soft">
                          Inscrit le {formatDate(u.created_at)}
                        </div>
                        {(u.requested_citizen_name || u.requested_name) && (
                          <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-gold-100 text-gold-800 border border-gold-300 font-medium">
                            Déclare être :{" "}
                            {u.requested_citizen_name ?? u.requested_name}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Choix du Skyborn à lier */}
                    <div>
                      <select
                        className="select py-1.5 text-xs"
                        value={selectedCitizens[u.discord_id] ?? ""}
                        disabled={isBusy}
                        onChange={(e) =>
                          setSelectedCitizens((prev) => ({
                            ...prev,
                            [u.discord_id]: e.target.value,
                          }))
                        }
                      >
                        <option value="">
                          — Lier à un Skyborn (ou laisser choisir) —
                        </option>
                        {unlinkedCitizens.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Choix du rôle + boutons Valider / Refuser */}
                    <div className="flex items-center gap-1.5">
                      <select
                        className="select py-1.5 text-xs flex-1"
                        value={selectedRoles[u.discord_id] ?? ""}
                        disabled={isBusy || roles.length === 0}
                        onChange={(e) =>
                          setSelectedRoles((prev) => ({
                            ...prev,
                            [u.discord_id]: e.target.value,
                          }))
                        }
                      >
                        {roles.length === 0 ? (
                          <option value="">Aucun rôle créé</option>
                        ) : (
                          roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))
                        )}
                      </select>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleApprove(u)}
                        className="btn-primary py-1.5 px-2.5 text-xs shrink-0"
                        title="Valider l'accès"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Valider</span>
                      </button>

                      <InlineConfirmButton
                        disabled={isBusy}
                        onConfirm={() => handleReject(u)}
                        className="btn-danger py-1.5 px-2 text-xs shrink-0"
                        title="Refuser et supprimer"
                        confirmText="Refuser ?"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </InlineConfirmButton>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pastille discrète dans le coin */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="btn-gold rounded-full px-4 py-2 text-sm shadow-lg flex items-center gap-2"
      >
        <span className="relative flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600" />
        </span>
        <Bell className="h-4 w-4" />
        <span>
          {pending.length} demande{pending.length > 1 ? "s" : ""} d'accès
        </span>
      </button>
    </div>
  );
}
