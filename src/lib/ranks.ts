/**
 * Référentiel dynamique des rangs — Skylis.
 * Les rangs sont stockés en base D1 et modifiables depuis l'interface.
 */

export type RankId = string;

export type RankColor =
  | "slate"
  | "sky"
  | "teal"
  | "emerald"
  | "amber"
  | "gold"
  | "purple"
  | "rose";

export interface RankInfo {
  id: RankId;
  sort_order: number;
  name: string;
  /** Null si l'utilisateur courant n'a pas accès à la vision des points */
  points_required: number | null;
  missions_required: number;
  extra_condition: string | null;
  unlocks: string | null;
  color: string;
}

export const RANK_COLOR_OPTIONS: ReadonlyArray<{
  value: RankColor;
  label: string;
  badgeClass: string;
}> = [
  {
    value: "slate",
    label: "Ardoise",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
  },
  {
    value: "sky",
    label: "Azur",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-300",
  },
  {
    value: "teal",
    label: "Turquoise",
    badgeClass: "bg-teal-100 text-teal-800 border-teal-300",
  },
  {
    value: "emerald",
    label: "Émeraude",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
  {
    value: "amber",
    label: "Ambre",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
  },
  {
    value: "gold",
    label: "Or",
    badgeClass:
      "bg-gradient-to-r from-amber-200 to-yellow-100 text-amber-900 border-amber-400 font-semibold",
  },
  {
    value: "purple",
    label: "Améthyste",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-300",
  },
  {
    value: "rose",
    label: "Rose",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
  },
];

export const DEFAULT_RANKS: readonly RankInfo[] = [
  {
    id: "citoyen",
    sort_order: 0,
    name: "Citoyen",
    points_required: 0,
    missions_required: 0,
    extra_condition: "Aucune",
    unlocks: "Membre de la nation",
    color: "slate",
  },
  {
    id: "eveille",
    sort_order: 1,
    name: "Éveillé",
    points_required: 500,
    missions_required: 2,
    extra_condition: "2 missions + Aider la nation de manière volontaire (hors mission)",
    unlocks: "—",
    color: "sky",
  },
  {
    id: "aspirant",
    sort_order: 2,
    name: "Aspirant",
    points_required: 1000,
    missions_required: 3,
    extra_condition: "3 missions + Avoir assisté à une réunion politique de la nation",
    unlocks: "Peut avoir des missions personnalisées",
    color: "teal",
  },
  {
    id: "confirme",
    sort_order: 3,
    name: "Confirmé",
    points_required: 2000,
    missions_required: 4,
    extra_condition: "4 missions + Participer régulièrement aux activités de la nation",
    unlocks: "Peut assister et participer aux jugements + Requis pour être Nébuleuse",
    color: "emerald",
  },
  {
    id: "herault",
    sort_order: 4,
    name: "Hérault",
    points_required: 3500,
    missions_required: 5,
    extra_condition: "5 missions + Avoir assisté et participé à un jugement de la nation",
    unlocks: "Peut avoir un soutien financier et logistique pour des projets",
    color: "amber",
  },
  {
    id: "eminence",
    sort_order: 5,
    name: "Éminence",
    points_required: 5000,
    missions_required: 6,
    extra_condition: "6 missions + Être recommandé pour une éminence",
    unlocks:
      "Peut diriger une section de la nation sous la supervision des Lunos + Requis pour être Lunos et +",
    color: "gold",
  },
];

export function getRankBadgeClass(color: string | null | undefined): string {
  return (
    RANK_COLOR_OPTIONS.find((c) => c.value === color)?.badgeClass ??
    RANK_COLOR_OPTIONS[1].badgeClass
  );
}

export function getRank(
  ranks: readonly RankInfo[],
  rankId: string | null | undefined,
): RankInfo {
  const list = ranks.length > 0 ? ranks : DEFAULT_RANKS;
  return list.find((r) => r.id === rankId) ?? list[0];
}

export function getNextRank(
  ranks: readonly RankInfo[],
  rankId: string | null | undefined,
): RankInfo | null {
  const list = ranks.length > 0 ? ranks : DEFAULT_RANKS;
  const idx = list.findIndex((r) => r.id === rankId);
  const currentIdx = idx >= 0 ? idx : 0;
  return list[currentIdx + 1] ?? null;
}

export function getPrevRank(
  ranks: readonly RankInfo[],
  rankId: string | null | undefined,
): RankInfo | null {
  const list = ranks.length > 0 ? ranks : DEFAULT_RANKS;
  const idx = list.findIndex((r) => r.id === rankId);
  return idx > 0 ? list[idx - 1] : null;
}
