/**
 * Référentiel des rangs des Skyborns — Nation de Skylis.
 */

export type RankId =
  | "citoyen"
  | "eveille"
  | "aspirant"
  | "confirme"
  | "herault"
  | "eminence";

export interface RankInfo {
  id: RankId;
  order: number;
  name: string;
  pointsRequired: number;
  missionsRequired: number;
  extraCondition: string;
  unlocks: string;
  /** Classes Tailwind pour le badge de rang */
  badgeClass: string;
}

export const RANKS: readonly RankInfo[] = [
  {
    id: "citoyen",
    order: 0,
    name: "Citoyen",
    pointsRequired: 0,
    missionsRequired: 0,
    extraCondition: "Aucune",
    unlocks: "Membre de la nation",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
  },
  {
    id: "eveille",
    order: 1,
    name: "Éveillé",
    pointsRequired: 500,
    missionsRequired: 2,
    extraCondition: "2 missions + Aider la nation de manière volontaire (hors mission)",
    unlocks: "—",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-300",
  },
  {
    id: "aspirant",
    order: 2,
    name: "Aspirant",
    pointsRequired: 1000,
    missionsRequired: 3,
    extraCondition: "3 missions + Avoir assisté à une réunion politique de la nation",
    unlocks: "Peut avoir des missions personnalisées",
    badgeClass: "bg-teal-100 text-teal-800 border-teal-300",
  },
  {
    id: "confirme",
    order: 3,
    name: "Confirmé",
    pointsRequired: 2000,
    missionsRequired: 4,
    extraCondition: "4 missions + Participer régulièrement aux activités de la nation",
    unlocks: "Peut assister et participer aux jugements + Requis pour être Nébuleuse",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
  {
    id: "herault",
    order: 4,
    name: "Hérault",
    pointsRequired: 3500,
    missionsRequired: 5,
    extraCondition: "5 missions + Avoir assisté et participé à un jugement de la nation",
    unlocks: "Peut avoir un soutien financier et logistique pour des projets",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
  },
  {
    id: "eminence",
    order: 5,
    name: "Éminence",
    pointsRequired: 5000,
    missionsRequired: 6,
    extraCondition: "6 missions + Être recommandé pour une éminence",
    unlocks:
      "Peut diriger une section de la nation sous la supervision des Lunos + Requis pour être Lunos et +",
    badgeClass:
      "bg-gradient-to-r from-amber-200 to-yellow-100 text-amber-900 border-amber-400 font-semibold",
  },
];

export function getRank(rankId: string | null | undefined): RankInfo {
  return RANKS.find((r) => r.id === rankId) ?? RANKS[0];
}

export function getNextRank(rankId: string | null | undefined): RankInfo | null {
  const cur = getRank(rankId);
  return RANKS[cur.order + 1] ?? null;
}

export function getPrevRank(rankId: string | null | undefined): RankInfo | null {
  const cur = getRank(rankId);
  return cur.order > 0 ? RANKS[cur.order - 1] : null;
}
