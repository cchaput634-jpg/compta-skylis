import { useEffect, useMemo, useState } from "react";
import { Calendar, Clock, Plus, Trash2, User } from "lucide-react";
import {
  createGuardShift,
  deleteGuardShift,
  fetchCitizenOptions,
  fetchGuardShifts,
} from "@/lib/api";
import { dateInputValue, formatDate, parseDateInput } from "@/lib/format";
import type { CitizenOption, GuardShift } from "@/types";
import { InlineConfirmButton } from "./InlineConfirmButton";

interface Props {
  currentUserId: string;
  canCreate: boolean;
  canManage: boolean;
}

function computeDurationMinutes(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff <= 0) diff += 24 * 60;
  return diff;
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, "0")}`;
}

export function GuardShiftsPage({
  currentUserId,
  canCreate,
  canManage,
}: Props) {
  const [shifts, setShifts] = useState<GuardShift[]>([]);
  const [citizens, setCitizens] = useState<CitizenOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [citizenId, setCitizenId] = useState("");
  const [shiftDate, setShiftDate] = useState(() => dateInputValue(Date.now()));
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [memberFilter, setMemberFilter] = useState<string>("all");

  async function refresh() {
    setLoading(true);
    const [s, c] = await Promise.all([
      fetchGuardShifts(),
      fetchCitizenOptions(),
    ]);
    setShifts(s);
    setCitizens(c);
    setCitizenId((prev) => {
      if (prev) return prev;
      const mine = c.find((x) => x.discord_id === currentUserId);
      return mine ? mine.id : "";
    });
    setLoading(false);
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!citizenId) {
      setError("Sélectionne un nom dans la liste.");
      return;
    }
    if (!startTime || !endTime) {
      setError("Indique l'heure de début et l'heure de fin.");
      return;
    }
    if (startTime === endTime) {
      setError("L'heure de fin doit être différente de l'heure de début.");
      return;
    }

    setSaving(true);
    const res = await createGuardShift({
      citizen_id: citizenId,
      shift_date: (shiftDate ? parseDateInput(shiftDate) : null) ?? Date.now(),
      start_time: startTime,
      end_time: endTime,
    });
    setSaving(false);

    if ("error" in res) {
      setError(res.error);
      return;
    }

    setStartTime("");
    setEndTime("");
    await refresh();
  }

  async function handleDelete(s: GuardShift) {
    await deleteGuardShift(s.id);
    await refresh();
  }

  const filtered = useMemo(() => {
    if (memberFilter === "all") return shifts;
    return shifts.filter((s) => s.citizen_id === memberFilter);
  }, [shifts, memberFilter]);

  const totalMinutes = useMemo(
    () =>
      filtered.reduce(
        (sum, s) => sum + computeDurationMinutes(s.start_time, s.end_time),
        0,
      ),
    [filtered],
  );

  const previewDuration =
    startTime && endTime && startTime !== endTime
      ? formatDuration(computeDurationMinutes(startTime, endTime))
      : null;

  return (
    <section className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6">
      <div>
        <h1 className="font-display text-3xl text-sky-gradient tracking-wider title-shimmer">
          Tours de garde — Nébuleuses
        </h1>
        <p className="text-ink-soft italic mt-1">
          Déclare ton tour de garde en indiquant ton nom et tes horaires.
        </p>
      </div>

      {(canCreate || canManage) && (
        <form onSubmit={handleSubmit} className="card mt-5 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-4">
              <label className="label">Nom *</label>
              <select
                className="select"
                value={citizenId}
                onChange={(e) => setCitizenId(e.target.value)}
              >
                <option value="">— Sélectionner un nom —</option>
                {citizens.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.title ? ` — ${c.title}` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label className="label">Date</label>
              <input
                type="date"
                className="input"
                value={shiftDate}
                onChange={(e) => setShiftDate(e.target.value)}
              />
            </div>

            <div className="lg:col-span-2">
              <label className="label">De *</label>
              <input
                type="time"
                className="input"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>

            <div className="lg:col-span-2">
              <label className="label">À *</label>
              <input
                type="time"
                className="input"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>

            <div className="lg:col-span-1 flex">
              <button
                type="submit"
                disabled={saving}
                className="btn-gold w-full justify-center"
                title="Enregistrer le tour de garde"
              >
                <Plus className="h-4 w-4" />
                <span className="lg:hidden">
                  {saving ? "Enregistrement…" : "Ajouter"}
                </span>
              </button>
            </div>
          </div>

          {previewDuration && (
            <div className="text-xs text-ink-soft flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-sky-600" />
              <span>
                Durée estimée :{" "}
                <strong className="text-ink">{previewDuration}</strong>
              </span>
            </div>
          )}

          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
              {error}
            </div>
          )}
        </form>
      )}

      {/* Filtre + résumé */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <select
            className="select max-w-[240px]"
            value={memberFilter}
            onChange={(e) => setMemberFilter(e.target.value)}
          >
            <option value="all">Tous les membres</option>
            {citizens.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="text-sm text-ink-soft">
          {filtered.length} tour{filtered.length > 1 ? "s" : ""} de garde
          {totalMinutes > 0 && (
            <>
              {" · "}
              <strong className="text-ink">
                {formatDuration(totalMinutes)}
              </strong>{" "}
              au total
            </>
          )}
        </div>
      </div>

      <hr className="section-divider" />

      {loading ? (
        <div className="card p-8 text-center text-ink-soft">Chargement…</div>
      ) : filtered.length === 0 ? (
        <div className="card p-10 text-center text-ink-soft italic">
          <Clock className="h-8 w-8 mx-auto mb-2 opacity-50" />
          Aucun tour de garde enregistré pour le moment.
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((s) => {
            const mins = computeDurationMinutes(s.start_time, s.end_time);
            const canDeleteThis =
              canManage ||
              (canCreate &&
                (s.created_by === currentUserId ||
                  s.citizen_discord_id === currentUserId));

            return (
              <div
                key={s.id}
                className="card px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
                  <span className="inline-flex items-center gap-1.5 font-medium text-sky-900">
                    <User className="h-4 w-4 text-sky-600 shrink-0" />
                    <span>{s.citizen_name || "Inconnu"}</span>
                  </span>

                  <span className="inline-flex items-center gap-1.5 text-sm text-ink-soft">
                    <Calendar className="h-3.5 w-3.5 shrink-0" />
                    <span>{formatDate(s.shift_date)}</span>
                  </span>

                  <span className="inline-flex items-center gap-1.5 text-sm text-ink">
                    <Clock className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                    <span>
                      De <strong>{s.start_time}</strong> à{" "}
                      <strong>{s.end_time}</strong>
                    </span>
                  </span>

                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs border bg-sky-100 text-sky-800 border-sky-300 font-medium">
                    {formatDuration(mins)}
                  </span>
                </div>

                {canDeleteThis && (
                  <InlineConfirmButton
                    onConfirm={() => handleDelete(s)}
                    className="btn-danger p-1.5 shrink-0"
                    title="Supprimer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </InlineConfirmButton>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
