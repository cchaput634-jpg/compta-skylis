/**
 * Config front — Trésor de Skylis.
 *
 * CURRENCY : unité monétaire affichée (ex: "Souffles", "Zéphyrs"...).
 * Change-la ici et toute l'application se met à jour.
 */

export const CURRENCY = "Couronnes";
export const CURRENCY_SHORT = "⚜"; // symbole doré compact

/* Libellé des permissions, pour l'admin et les tooltips. */
export const PERMISSION_LABELS: Record<string, string> = {
  manage_users: "Gérer utilisateurs & rôles",
  "logs.view": "Consulter les journaux d'activité (Logs)",
  "citizens.view": "Voir les Skyborns",
  "citizens.edit": "Ajouter / modifier les Skyborns",
  "points.view": "Voir les points & historiques",
  "points.edit": "Ajouter / retirer / modifier les points & rangs",
  "missions.view": "Voir toutes les missions (hors confidentielles)",
  "missions.manage": "Créer / modifier / valider les missions",
  "missions.confidential": "Voir & gérer les missions confidentielles",
  "reports.view": "Voir les rapports des Nébuleuses",
  "reports.create": "Rédiger un rapport (et éditer les siens)",
  "reports.manage": "Gérer / classer / supprimer tous les rapports",
  "reports.confidential": "Voir & rédiger les rapports confidentiels",
  "research.view": "Voir les rapports de Recherche",
  "research.create": "Rédiger un rapport de Recherche (et éditer les siens)",
  "research.manage": "Gérer / classer / supprimer tous les rapports de Recherche",
  "intel.create": "Rédiger un rapport de Renseignement sous pseudonyme (ne voir que les siens)",
  "intel.view_all": "Lire tous les rapports de Renseignement (Lumio / Seraph)",
  "intel.manage": "Gérer / classer / supprimer tous les rapports de Renseignement",
  "notes.nation.edit": "Créer / modifier les notes de la Nation",
  "notes.council.view": "Voir les notes du Haut Conseil",
  "notes.council.edit": "Créer / modifier les notes du Haut Conseil",
  "announcements.citoyen": "Publier dans Annonce Citoyen (@Skyborn)",
  "announcements.nebuleuse": "Publier dans Annonce Nébuleuse (@Nébuleuse)",
  "announcements.rituel": "Publier dans Annonce Rituel (@Skyborn)",
  "open_book:grimoire-runes": "Ouvrir « Grimoire des Runes » (si restreint)",
  "open_book:oracle-ombrum": "Ouvrir « Oracle Ombrum » (si restreint)",
  "open_book:runes-divination": "Ouvrir « Les Runes de Divination » (si restreint)",
  "open_book:cristallomancie": "Ouvrir « Cristallomancie » (si restreint)",
  "open_book:livre-des-rituels": "Ouvrir « Livre des Rituels de Skylis » (si restreint)",
  "donations.view": "Voir les dons",
  "donations.edit": "Enregistrer / modifier les dons",
  "gains.view": "Voir les gains",
  "gains.edit": "Enregistrer / modifier les gains",
  "expenses.view": "Voir les dépenses",
  "expenses.edit": "Enregistrer / modifier les dépenses",
  "taxes.view": "Voir les impôts par membre",
  "taxes.edit": "Gérer les impôts par membre",
};

/* Groupes affichés dans l'éditeur de rôle. */
export const PERMISSION_GROUPS: Array<{
  title: string;
  perms: Array<{ key: string; view?: boolean }>;
}> = [
  {
    title: "Skyborns (Membres)",
    perms: [{ key: "citizens.view" }, { key: "citizens.edit" }],
  },
  {
    title: "Points & Rangs",
    perms: [{ key: "points.view" }, { key: "points.edit" }],
  },
  {
    title: "Missions",
    perms: [
      { key: "missions.view" },
      { key: "missions.manage" },
      { key: "missions.confidential" },
    ],
  },
  {
    title: "Rapports (Nébuleuses)",
    perms: [
      { key: "reports.view" },
      { key: "reports.create" },
      { key: "reports.manage" },
      { key: "reports.confidential" },
    ],
  },
  {
    title: "Recherche",
    perms: [
      { key: "research.view" },
      { key: "research.create" },
      { key: "research.manage" },
    ],
  },
  {
    title: "Renseignement",
    perms: [
      { key: "intel.create" },
      { key: "intel.view_all" },
      { key: "intel.manage" },
    ],
  },
  {
    title: "Notes (Post-it)",
    perms: [
      { key: "notes.nation.edit" },
      { key: "notes.council.view" },
      { key: "notes.council.edit" },
    ],
  },
  {
    title: "Annonces Discord",
    perms: [
      { key: "announcements.citoyen" },
      { key: "announcements.nebuleuse" },
      { key: "announcements.rituel" },
    ],
  },
  {
    title: "Bibliothèque (livres restreints)",
    perms: [
      { key: "open_book:grimoire-runes" },
      { key: "open_book:oracle-ombrum" },
      { key: "open_book:runes-divination" },
      { key: "open_book:cristallomancie" },
      { key: "open_book:livre-des-rituels" },
    ],
  },
  {
    title: "Économie — Dons",
    perms: [{ key: "donations.view" }, { key: "donations.edit" }],
  },
  {
    title: "Économie — Gains",
    perms: [{ key: "gains.view" }, { key: "gains.edit" }],
  },
  {
    title: "Économie — Dépenses",
    perms: [{ key: "expenses.view" }, { key: "expenses.edit" }],
  },
  {
    title: "Économie — Impôts",
    perms: [{ key: "taxes.view" }, { key: "taxes.edit" }],
  },
  {
    title: "Administration",
    perms: [{ key: "manage_users" }, { key: "logs.view" }],
  },
];
