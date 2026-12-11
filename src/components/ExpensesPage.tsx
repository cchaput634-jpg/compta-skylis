import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Bookmark,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Layers,
  Minus,
  Pencil,
  Plus,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  createExpense,
  createExpensePreset,
  deleteExpense,
  deleteExpensePreset,
  fetchExpensePresets,
  fetchExpenses,
  updateExpense,
  updateExpensePreset,
} from "@/lib/api";
import { dateInputValue, formatDate, parseDateInput } from "@/lib/format";
import type { Expense, ExpensePreset } from "@/types";
import { Amount } from "./Amount";
import { InlineConfirmButton, showToastMessage } from "./InlineConfirmButton";

interface Props {
  canEdit: boolean;
}

const nf = new Intl.NumberFormat("fr-FR");

function getCurrentWeekKey(nowMs = Date.now()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(nowMs));
  const y = Number(parts.find((p) => p.type === "year")?.value ?? "2026");
  const m = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const d = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Dim, 1=Lun
  const diff = dow === 0 ? -6 : 1 - dow;
  const mon = new Date(Date.UTC(y, m - 1, d + diff));
  const yy = mon.getUTCFullYear();
  const mm = String(mon.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(mon.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function shiftWeekKey(weekKey: string, deltaDays: number): string {
  const [y, m, d] = weekKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function formatWeekRange(weekKey: string): string {
  const [y, m, d] = weekKey.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  const end = new Date(Date.UTC(y, m - 1, d + 6));
  const fmtStart = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const fmtEnd = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `Semaine du ${fmtStart.format(start)} au ${fmtEnd.format(end)}`;
}

function getWeekBoundsMs(weekKey: string): { start: number; end: number } {
  const [y, m, d] = weekKey.split("-").map(Number);
  // Lundi 00:00:00 → Dimanche 23:59:59 en heure locale
  const start = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
  const end = new Date(y, m - 1, d + 7, 0, 0, 0, 0).getTime() - 1;
  return { start, end };
}

function defaultTimestampForWeek(weekKey: string, currentWeekKey: string): number {
  if (weekKey === currentWeekKey) return Date.now();
  const [y, m, d] = weekKey.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0).getTime();
}

export function ExpensesPage({ canEdit }: Props) {
  const currentWeekKey = useMemo(() => getCurrentWeekKey(), []);
  const [viewMode, setViewMode] = useState<"week" | "all">("week");
  const [weekKey, setWeekKey] = useState<string>(currentWeekKey);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [presets, setPresets] = useState<ExpensePreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const [editingPreset, setEditingPreset] = useState<ExpensePreset | "new" | null>(
    null,
  );
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [busyPresetId, setBusyPresetId] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    const [e, p] = await Promise.all([fetchExpenses(), fetchExpensePresets()]);
    setExpenses(e);
    setPresets(p);
    setLoading(false);
  }

  useEffect(() => {
    void refresh();
  }, []);

  const totalAll = useMemo(
    () => expenses.reduce((s, e) => s + e.amount, 0),
    [expenses],
  );

  const periodExpenses = useMemo(() => {
    if (viewMode === "all") return expenses;
    const { start, end } = getWeekBoundsMs(weekKey);
    return expenses.filter((e) => e.occurred_at >= start && e.occurred_at <= end);
  }, [expenses, viewMode, weekKey]);

  const filteredExpenses = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return periodExpenses;
    return periodExpenses.filter((e) =>
      `${e.label} ${e.category ?? ""} ${e.description ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [periodExpenses, query]);

  const periodTotal = useMemo(
    () => periodExpenses.reduce((s, e) => s + e.amount, 0),
    [periodExpenses],
  );

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of periodExpenses) {
      const cat = e.category?.trim() || "Sans catégorie";
      map.set(cat, (map.get(cat) ?? 0) + e.amount);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [periodExpenses]);

  async function handleDelete(e: Expense) {
    await deleteExpense(e.id);
    await refresh();
  }

  async function handleDeletePreset(p: ExpensePreset) {
    await deleteExpensePreset(p.id);
    showToastMessage(`Preset « ${p.name} » supprimé.`);
    await refresh();
  }

  function getQty(presetId: string): number {
    return Math.max(1, quantities[presetId] ?? 1);
  }

  function setQty(presetId: string, next: number) {
    const clamped = Math.max(1, Math.min(9999, Math.floor(next) || 1));
    setQuantities((prev) => ({ ...prev, [presetId]: clamped }));
  }

  async function handleQuickAddPreset(preset: ExpensePreset) {
    const qty = getQty(preset.id);
    const totalAmount = preset.unit_price * qty;
    const label = qty > 1 ? `${preset.name} ×${qty}` : preset.name;
    const targetTs =
      viewMode === "week"
        ? defaultTimestampForWeek(weekKey, currentWeekKey)
        : Date.now();
    const descParts: string[] = [];
    if (qty > 1) {
      descParts.push(`${qty} × ${nf.format(preset.unit_price)} C`);
    }
    if (preset.description) descParts.push(preset.description);

    setBusyPresetId(preset.id);
    const res = await createExpense({
      label,
      category: preset.category ?? undefined,
      amount: totalAmount,
      occurred_at: targetTs,
      description: descParts.join(" · ") || undefined,
    });
    setBusyPresetId(null);
    if ("error" in res) {
      showToastMessage(`Erreur : ${res.error}`);
      return;
    }
    setQuantities((prev) => ({ ...prev, [preset.id]: 1 }));
    showToastMessage(
      `Dépense ajoutée : ${label} (-${nf.format(totalAmount)} C)`,
    );
    await refresh();
  }

  return (
    <section className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6 space-y-5">
      {/* En-tête + sélecteur semaine / historique */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-sky-gradient tracking-wider title-shimmer">
            Dépenses de la Nation
          </h1>
          <p className="text-ink-soft italic mt-1">
            Suivi hebdomadaire des sorties d&apos;or et ajout rapide par presets.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <div className="inline-flex rounded-xl bg-white/80 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-700/60 p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setViewMode("week")}
              className={`px-3 py-1.5 rounded-lg text-xs font-display tracking-wider transition-colors cursor-pointer ${
                viewMode === "week"
                  ? "bg-sky-700 text-white"
                  : "text-sky-800 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-900/50"
              }`}
            >
              Par semaine
            </button>
            <button
              type="button"
              onClick={() => setViewMode("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-display tracking-wider transition-colors cursor-pointer ${
                viewMode === "all"
                  ? "bg-sky-700 text-white"
                  : "text-sky-800 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-900/50"
              }`}
            >
              Tout l&apos;historique
            </button>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => setEditing("new")}
              className="btn-primary text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Dépense libre</span>
            </button>
          )}
        </div>
      </div>

      {/* Navigation de semaine */}
      {viewMode === "week" && (
        <div className="flex items-center flex-wrap gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl bg-white/80 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-700/60 p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setWeekKey(shiftWeekKey(weekKey, -7))}
              title="Semaine précédente"
              className="btn-ghost p-1.5"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="px-3 py-1 text-center min-w-[210px]">
              <div className="text-sm font-display text-sky-900 dark:text-sky-100 leading-tight">
                {formatWeekRange(weekKey)}
              </div>
              <div className="text-[11px] text-ink-soft">
                {weekKey === currentWeekKey
                  ? "Semaine en cours"
                  : weekKey < currentWeekKey
                    ? "Semaine passée"
                    : "Semaine à venir"}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setWeekKey(shiftWeekKey(weekKey, 7))}
              title="Semaine suivante"
              className="btn-ghost p-1.5"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {weekKey !== currentWeekKey && (
            <button
              type="button"
              onClick={() => setWeekKey(currentWeekKey)}
              className="btn-ghost text-xs py-2"
            >
              <Calendar className="h-3.5 w-3.5" />
              Cette semaine
            </button>
          )}
        </div>
      )}

      {/* KPIs de la période */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card p-4">
          <div className="text-xs text-ink-soft font-medium">
            {viewMode === "week" ? "Dépenses de la semaine" : "Total affiché"}
          </div>
          <div className="mt-1">
            <Amount n={periodTotal} size="md" />
          </div>
          <div className="text-[11px] text-ink-soft mt-1.5">
            {periodExpenses.length} dépense{periodExpenses.length > 1 ? "s" : ""}
          </div>
        </div>

        <div className="card p-4">
          <div className="text-xs text-ink-soft font-medium">Total cumulé</div>
          <div className="mt-1">
            <Amount n={totalAll} size="md" />
          </div>
          <div className="text-[11px] text-ink-soft mt-1.5">
            {expenses.length} enregistrement{expenses.length > 1 ? "s" : ""} au total
          </div>
        </div>

        <div className="card p-4">
          <div className="text-xs text-ink-soft font-medium flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
            <span>Par catégorie</span>
          </div>
          {categoryBreakdown.length === 0 ? (
            <div className="text-xs italic text-ink-soft mt-2">
              Aucune dépense sur cette période.
            </div>
          ) : (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {categoryBreakdown.slice(0, 5).map(([cat, sum]) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-sky-100/80 dark:bg-sky-900/50 text-sky-900 dark:text-sky-100 border border-sky-300/60 dark:border-sky-700/50"
                >
                  <span>{cat}</span>
                  <strong className="font-display">{nf.format(sum)} C</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Presets de dépenses (prix unitaire × quantité) */}
      {(canEdit || presets.length > 0) && (
        <div className="card-gold p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div className="flex items-center gap-2 font-display text-lg text-gold-gradient tracking-wider">
                <Bookmark className="h-4 w-4 text-gold-700 dark:text-gold-400" />
                <span>Presets de dépenses ({presets.length})</span>
              </div>
              <p className="text-xs text-ink-soft italic">
                Définis un prix unitaire (ex : Affiches, Frais avocat…) puis indique simplement la quantité pour ajouter la dépense.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => setEditingPreset("new")}
                className="btn-gold text-xs py-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nouveau preset</span>
              </button>
            )}
          </div>

          {presets.length === 0 ? (
            <div className="text-xs italic text-ink-soft py-2">
              Aucun preset enregistré pour le moment. Clique sur « Nouveau preset » pour créer tes postes habituels (ex: Affiches, Frais avocat…).
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {presets.map((p) => {
                const qty = getQty(p.id);
                const computed = p.unit_price * qty;
                const isBusy = busyPresetId === p.id;
                return (
                  <div
                    key={p.id}
                    className="rounded-xl border border-gold-300/60 dark:border-gold-500/30 bg-white/80 dark:bg-[#0b1f25]/80 p-3.5 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-display text-sm text-sky-900 dark:text-sky-100 truncate">
                          {p.name}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span className="text-xs font-semibold text-gold-700 dark:text-gold-300">
                            {nf.format(p.unit_price)} C / unité
                          </span>
                          {p.category && (
                            <span className="badge text-[10px] py-0">
                              {p.category}
                            </span>
                          )}
                        </div>
                      </div>

                      {canEdit && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingPreset(p)}
                            title="Modifier le preset"
                            className="btn-ghost p-1"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <InlineConfirmButton
                            onConfirm={() => handleDeletePreset(p)}
                            className="btn-danger p-1"
                            title="Supprimer le preset"
                          >
                            <Trash2 className="h-3 w-3" />
                          </InlineConfirmButton>
                        </div>
                      )}
                    </div>

                    {p.description && (
                      <p className="text-[11px] text-ink-soft italic line-clamp-2">
                        {p.description}
                      </p>
                    )}

                    {canEdit && (
                      <div className="mt-auto pt-2 border-t border-sky-200/60 dark:border-sky-800/50 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center rounded-lg border border-sky-300/70 dark:border-sky-700/60 bg-white/70 dark:bg-sky-950/60 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setQty(p.id, qty - 1)}
                            disabled={qty <= 1}
                            aria-label="Diminuer la quantité"
                            className="px-2 py-1 text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/60 disabled:opacity-30 cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={9999}
                            value={qty}
                            onChange={(e) => setQty(p.id, Number(e.target.value))}
                            aria-label={`Quantité pour ${p.name}`}
                            className="w-12 text-center text-xs font-semibold bg-transparent text-sky-900 dark:text-sky-100 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setQty(p.id, qty + 1)}
                            aria-label="Augmenter la quantité"
                            className="px-2 py-1 text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/60 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleQuickAddPreset(p)}
                          className="btn-primary text-xs py-1 px-2.5 shrink-0"
                        >
                          <Zap className="h-3 w-3" />
                          <span>
                            {isBusy ? "Ajout…" : `+ ${nf.format(computed)} C`}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Recherche + Tableau des dépenses */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher une dépense, une catégorie…"
          className="input max-w-[280px]"
        />
        <span className="text-xs text-ink-soft">
          {filteredExpenses.length} résultat{filteredExpenses.length > 1 ? "s" : ""}
        </span>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto fancy-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Intitulé</th>
                <th>Catégorie</th>
                <th className="text-right">Montant</th>
                <th>Description</th>
                {canEdit && <th className="w-32 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={canEdit ? 6 : 5}
                    className="text-center text-ink-soft py-6"
                  >
                    Chargement…
                  </td>
                </tr>
              ) : filteredExpenses.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 6 : 5}
                    className="text-center text-ink-soft py-6 italic"
                  >
                    {viewMode === "week"
                      ? "Aucune dépense enregistrée sur cette semaine."
                      : "Aucune dépense enregistrée."}
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap text-sm">
                      {formatDate(e.occurred_at)}
                    </td>
                    <td className="font-medium">{e.label}</td>
                    <td>
                      {e.category ? (
                        <span className="badge">{e.category}</span>
                      ) : (
                        <span className="text-ink-soft/60">—</span>
                      )}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <span className="font-display text-sky-gradient text-lg">
                        <Amount n={e.amount} size="sm" />
                      </span>
                    </td>
                    <td className="text-sm text-ink-soft max-w-sm truncate">
                      {e.description || "—"}
                    </td>
                    {canEdit && (
                      <td className="text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditing(e)}
                            className="btn-ghost"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <InlineConfirmButton
                            onConfirm={() => handleDelete(e)}
                            className="btn-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </InlineConfirmButton>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AnimatePresence>
        {editing && (
          <ExpenseFormModal
            expense={editing === "new" ? null : editing}
            defaultTimestamp={
              viewMode === "week"
                ? defaultTimestampForWeek(weekKey, currentWeekKey)
                : Date.now()
            }
            onClose={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              await refresh();
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editingPreset && (
          <ExpensePresetModal
            preset={editingPreset === "new" ? null : editingPreset}
            onClose={() => setEditingPreset(null)}
            onSaved={async () => {
              setEditingPreset(null);
              await refresh();
            }}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

function ExpenseFormModal({
  expense,
  defaultTimestamp,
  onClose,
  onSaved,
}: {
  expense: Expense | null;
  defaultTimestamp: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [label, setLabel] = useState(expense?.label ?? "");
  const [category, setCategory] = useState(expense?.category ?? "");
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [occurredDate, setOccurredDate] = useState(
    dateInputValue(expense?.occurred_at ?? defaultTimestamp),
  );
  const [description, setDescription] = useState(expense?.description ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    setError(null);
    if (!label.trim()) {
      setError("L'intitulé est requis.");
      return;
    }
    const amt = parseInt(amount, 10);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Montant invalide.");
      return;
    }
    const occurredAt = parseDateInput(occurredDate) ?? Date.now();
    const payload = {
      label: label.trim(),
      category: category.trim() || undefined,
      amount: amt,
      occurred_at: occurredAt,
      description: description.trim() || undefined,
    };
    setSaving(true);
    if (expense) {
      await updateExpense(expense.id, payload);
    } else {
      const res = await createExpense(payload);
      if ("error" in res) {
        setError(res.error);
        setSaving(false);
        return;
      }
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
          {expense ? "Modifier la dépense" : "Nouvelle dépense"}
        </h2>
        <hr className="section-divider" />
        <div className="space-y-3">
          <div>
            <label className="label">Intitulé *</label>
            <input
              className="input"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ex: Festivités du solstice, Réfection du temple…"
              autoFocus
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Montant *</label>
              <input
                className="input"
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Date</label>
              <input
                className="input"
                type="date"
                value={occurredDate}
                onChange={(e) => setOccurredDate(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="label">Catégorie</label>
            <input
              className="input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Festivités, Fournitures, Diplomatie…"
            />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea
              className="textarea"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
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

function ExpensePresetModal({
  preset,
  onClose,
  onSaved,
}: {
  preset: ExpensePreset | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(preset?.name ?? "");
  const [unitPrice, setUnitPrice] = useState(
    preset ? String(preset.unit_price) : "",
  );
  const [category, setCategory] = useState(preset?.category ?? "");
  const [description, setDescription] = useState(preset?.description ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    setError(null);
    if (!name.trim()) {
      setError("Le nom du preset est requis.");
      return;
    }
    const price = parseInt(unitPrice, 10);
    if (!Number.isFinite(price) || price <= 0) {
      setError("Prix unitaire invalide.");
      return;
    }
    setSaving(true);
    const res = preset
      ? await updateExpensePreset(preset.id, {
          name: name.trim(),
          unit_price: price,
          category: category.trim() || null,
          description: description.trim() || null,
        })
      : await createExpensePreset({
          name: name.trim(),
          unit_price: price,
          category: category.trim() || undefined,
          description: description.trim() || undefined,
        });
    if ("error" in res) {
      setError(res.error);
      setSaving(false);
      return;
    }
    showToastMessage(
      preset ? `Preset « ${name.trim()} » modifié.` : `Preset « ${name.trim()} » créé !`,
    );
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
        className="card relative w-full max-w-md p-6"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-full text-sky-700/70 hover:bg-sky-50"
        >
          <X className="h-4 w-4" />
        </button>
        <h2 className="font-display text-2xl text-gold-gradient tracking-wider">
          {preset ? "Modifier le preset" : "Nouveau preset de dépense"}
        </h2>
        <hr className="section-divider" />
        <div className="space-y-3">
          <div>
            <label className="label">Nom *</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Affiches, Frais avocat, Potions…"
              autoFocus
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Prix unitaire (Couronnes) *</label>
              <input
                className="input"
                type="number"
                min={1}
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="Ex: 250"
              />
            </div>
            <div>
              <label className="label">Catégorie</label>
              <input
                className="input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Ex: Communication, Justice…"
              />
            </div>
          </div>
          <div>
            <label className="label">Note / description (optionnel)</label>
            <input
              className="input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Détail ajouté automatiquement à la dépense…"
            />
          </div>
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
              className="btn-gold"
            >
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
