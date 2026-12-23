/**
 * Catch-all Pages Function pour /api/* (hors /api/auth/*).
 *
 * Gère :
 *   - citoyens (GET/POST/PATCH/DELETE)
 *   - dons (GET/POST/PATCH/DELETE)
 *   - dépenses (GET/POST/PATCH/DELETE)
 *   - résumé (GET /api/summary)
 *   - admin : rôles + utilisateurs
 *
 * Permissions :
 *   manage_users, citizens.view, citizens.edit,
 *   donations.view, donations.edit, expenses.view, expenses.edit
 * Super Admin a tous les droits implicitement.
 */

import { getSessionUser } from "./auth/me";
import {
  getUserPermissions,
  hasPortalAccess,
  PERMISSIONS,
  requirePermission,
} from "./_perms";

interface Env {
  DB: D1Database;
}

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, { headers: CORS_HEADERS });
  }
  try {
    return await route(request, env, new URL(request.url));
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
};

async function route(request: Request, env: Env, url: URL): Promise<Response> {
  if (!env.DB) return json({ error: "Base D1 non liée." }, 503);
  await ensureSchema(env);

  const parts = url.pathname.split("/").filter(Boolean); // ["api", ...]
  const section = parts[1];

  // GET /api/permissions — liste des permissions disponibles (pour l'admin)
  if (section === "permissions" && !parts[2] && request.method === "GET") {
    return json({ permissions: PERMISSIONS });
  }

  // Garde globale : toute route /api/* exige une session Discord
  const sessionUser = await getSessionUser(env, request);
  if (!sessionUser) return json({ error: "Non connecté" }, 401);

  // Route accessible AVANT validation : un nouvel arrivant indique quel Skyborn il est
  if (section === "access-request") {
    return handleAccessRequest(request, env, sessionUser);
  }

  // Toutes les autres routes exigent un compte validé
  const accessOk = await hasPortalAccess(env, sessionUser.discord_id);
  if (!accessOk) {
    return json({ error: "Compte en attente de validation par le Haut Conseil." }, 403);
  }

  if (section === "ranks") return handleRanks(request, env, parts);
  if (section === "citizens") return handleCitizens(request, env, parts);
  if (section === "pending-users") return handlePendingUsers(request, env, parts);
  if (section === "missions") return handleMissions(request, env, parts);
  if (section === "reports") return handleReports(request, env, parts);
  if (section === "guard-shifts") return handleGuardShifts(request, env, parts);
  if (section === "research") return handleResearch(request, env, parts);
  if (section === "intel") return handleIntel(request, env, parts);
  if (section === "notes") return handleNotes(request, env, parts);
  if (section === "announcements") return handleAnnouncements(request, env, parts);
  if (section === "books") return handleBooks(request, env, parts);
  if (section === "logs") return handleLogs(request, env, parts);
  if (section === "donations") return handleDonations(request, env, parts);
  if (section === "gains") return handleGains(request, env, parts);
  if (section === "expenses") return handleExpenses(request, env, parts);
  if (section === "taxes") return handleTaxes(request, env, parts);
  if (section === "summary") return handleSummary(request, env, parts);
  if (section === "stats") return handleStats(request, env, parts);
  if (section === "options") return handleOptions(request, env, parts);
  if (section === "admin") return handleAdmin(request, env, parts);

  return json({ error: "Route inconnue" }, 404);
}

async function handleAccessRequest(
  request: Request,
  env: Env,
  user: { discord_id: string; username: string; avatar: string | null },
): Promise<Response> {
  if (request.method === "GET") {
    const [uRow, avail] = await Promise.all([
      env.DB.prepare(
        "SELECT requested_citizen_id, requested_name FROM users WHERE discord_id = ?",
      )
        .bind(user.discord_id)
        .first<{
          requested_citizen_id: string | null;
          requested_name: string | null;
        }>(),
      env.DB.prepare(
        `SELECT id, name
           FROM citizens
          WHERE discord_id IS NULL OR TRIM(discord_id) = ''
          ORDER BY name COLLATE NOCASE`,
      ).all<{ id: string; name: string }>(),
    ]);

    return json({
      requested_citizen_id: uRow?.requested_citizen_id ?? null,
      requested_name: uRow?.requested_name ?? null,
      available: avail.results ?? [],
    });
  }

  if (request.method === "POST") {
    const body = await readJsonBody(request);
    const citizenId = str(body.citizen_id);
    const customName = str(body.custom_name);

    if (!citizenId && !customName) {
      return json({ error: "Sélectionne ou indique ton nom de Skyborn." }, 400);
    }

    if (citizenId) {
      const target = await env.DB.prepare(
        "SELECT id, discord_id FROM citizens WHERE id = ?",
      )
        .bind(citizenId)
        .first<{ id: string; discord_id: string | null }>();
      if (!target) return json({ error: "Skyborn introuvable." }, 404);
      if (target.discord_id && target.discord_id.trim()) {
        return json(
          { error: "Ce Skyborn est déjà associé à un autre compte Discord." },
          409,
        );
      }
      await env.DB.prepare(
        "UPDATE users SET requested_citizen_id = ?, requested_name = NULL WHERE discord_id = ?",
      )
        .bind(citizenId, user.discord_id)
        .run();
      return json({ ok: true });
    }

    await env.DB.prepare(
      "UPDATE users SET requested_citizen_id = NULL, requested_name = ? WHERE discord_id = ?",
    )
      .bind(customName, user.discord_id)
      .run();
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

async function logAction(
  env: Env,
  actor: { discord_id: string; username: string },
  category: string,
  action: string,
  details?: string | null,
): Promise<void> {
  try {
    await env.DB.prepare(
      `INSERT INTO audit_logs (id, category, action, details, actor_id, actor_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        crypto.randomUUID(),
        category,
        action,
        details ?? null,
        actor.discord_id,
        actor.username,
        Date.now(),
      )
      .run();
  } catch {
    // ne bloque jamais une action métier si le log échoue
  }
}

const ANNOUNCEMENT_COLORS: Record<string, number> = {
  sky: 0x2dd4bf,
  gold: 0xf59e0b,
  emerald: 0x10b981,
  red: 0xef4444,
  purple: 0xa855f7,
};

async function sendAnnouncementDiscordWebhook(
  env: Env,
  payload: {
    channel: string;
    title: string;
    content: string;
    color: string;
    pingRole: boolean;
    authorName: string;
  },
  originUrl: string,
): Promise<{ ok: boolean; error?: string; channelLabel: string }> {
  const ch =
    ANNOUNCEMENT_CHANNELS[payload.channel] ?? ANNOUNCEMENT_CHANNELS.citoyen;
  const webhookUrl = await getSetting(env, ch.settingKey);
  if (!webhookUrl) {
    return {
      ok: false,
      error: `Aucun webhook configuré pour ${ch.label} — configure-le dans Admin → Discord.`,
      channelLabel: ch.label,
    };
  }
  if (!webhookUrl) {
    return {
      ok: false,
      channelLabel: ch.label,
      error: `Le webhook du salon ${ch.label} n'est pas configuré.`,
    };
  }

  const siteUrl = originUrl.replace(/\/$/, "");
  const logoUrl = `${siteUrl}/logo.png`;
  const embedColor = ANNOUNCEMENT_COLORS[payload.color] ?? ANNOUNCEMENT_COLORS.sky;

  const embed = {
    author: {
      name: ch.authorLine,
      url: siteUrl,
      icon_url: logoUrl,
    },
    title: `${ch.emoji} ${payload.title}`,
    url: siteUrl,
    description: payload.content.slice(0, 3900),
    color: embedColor,
    thumbnail: { url: logoUrl },
    footer: {
      text: `Publié par ${payload.authorName} · Portail des Skyborns`,
      icon_url: logoUrl,
    },
    timestamp: new Date().toISOString(),
  };

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: ch.username,
        avatar_url: logoUrl,
        content: payload.pingRole ? ch.pingRole : undefined,
        allowed_mentions: { parse: ["roles", "everyone", "users"] },
        embeds: [embed],
      }),
    });
    if (!res.ok) {
      return {
        ok: false,
        channelLabel: ch.label,
        error: `Discord a refusé l'envoi (HTTP ${res.status}). Vérifie l'URL du webhook.`,
      };
    }
    return { ok: true, channelLabel: ch.label };
  } catch (err) {
    return { ok: false, channelLabel: ch.label, error: String(err) };
  }
}

function getAllowedAnnouncementChannels(
  isSuper: boolean,
  permissions: Set<string>,
): Set<string> {
  if (isSuper) return new Set(["citoyen", "nebuleuse", "rituel"]);
  const allowed = new Set<string>();
  if (permissions.has("announcements.citoyen") || permissions.has("announcements.send")) {
    allowed.add("citoyen");
  }
  if (permissions.has("announcements.nebuleuse")) {
    allowed.add("nebuleuse");
  }
  if (permissions.has("announcements.rituel")) {
    allowed.add("rituel");
  }
  return allowed;
}

async function handleAnnouncements(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  const guard = await requirePermissionAny(env, request, [
    "announcements.citoyen",
    "announcements.nebuleuse",
    "announcements.rituel",
    "announcements.send",
  ]);
  if (guard instanceof Response) return guard;

  const allowedChannels = getAllowedAnnouncementChannels(
    guard.isSuper,
    guard.permissions,
  );

  // POST /api/announcements/send — envoie l'annonce sur Discord
  if (parts[2] === "send" && !parts[3] && request.method === "POST") {
    const body = await readJsonBody(request);
    const title = str(body.title);
    const content = str(body.content);
    if (!title) return json({ error: "Titre manquant" }, 400);
    if (!content) return json({ error: "Contenu manquant" }, 400);

    const channelRaw = str(body.channel) ?? "citoyen";
    const channel = channelRaw in ANNOUNCEMENT_CHANNELS ? channelRaw : "citoyen";
    if (!allowedChannels.has(channel)) {
      return json(
        { error: "Tu n'as pas la permission de publier dans ce canal." },
        403,
      );
    }

    const colorRaw = str(body.color) ?? "sky";
    const color = colorRaw in ANNOUNCEMENT_COLORS ? colorRaw : "sky";
    const pingRole = body.ping_skyborn !== false;

    const citizen = await env.DB.prepare(
      "SELECT name FROM citizens WHERE discord_id = ? LIMIT 1",
    )
      .bind(guard.user.discord_id)
      .first<{ name: string }>();
    const authorName = citizen?.name ?? guard.user.username;

    const result = await sendAnnouncementDiscordWebhook(
      env,
      { channel, title, content, color, pingRole, authorName },
      new URL(request.url).origin,
    );
    if (!result.ok) {
      return json({ error: result.error ?? "Échec de l'envoi Discord." }, 400);
    }

    await logAction(
      env,
      guard.user,
      "announcements",
      `${result.channelLabel} publiée`,
      title,
    );
    return json({ ok: true });
  }

  // GET /api/announcements/presets — liste des presets (filtrés sur les canaux autorisés)
  if (parts[2] === "presets" && !parts[3] && request.method === "GET") {
    const rows = await env.DB.prepare(
      `SELECT id, name, channel, title, content, color, created_by, created_at, updated_at
         FROM announcement_presets
        ORDER BY updated_at DESC, name COLLATE NOCASE`,
    ).all();
    return json(
      (rows.results ?? [])
        .map((r: Record<string, unknown>) => ({
          ...r,
          channel:
            typeof r.channel === "string" && r.channel in ANNOUNCEMENT_CHANNELS
              ? r.channel
              : "citoyen",
        }))
        .filter((r) => allowedChannels.has(r.channel)),
    );
  }

  // POST /api/announcements/presets — créer un preset
  if (parts[2] === "presets" && !parts[3] && request.method === "POST") {
    const body = await readJsonBody(request);
    const name = str(body.name);
    const title = str(body.title);
    const content = str(body.content);
    if (!name) return json({ error: "Nom du preset manquant" }, 400);
    if (!title) return json({ error: "Titre manquant" }, 400);
    if (!content) return json({ error: "Contenu manquant" }, 400);
    const channelRaw = str(body.channel) ?? "citoyen";
    const channel = channelRaw in ANNOUNCEMENT_CHANNELS ? channelRaw : "citoyen";
    if (!allowedChannels.has(channel)) {
      return json({ error: "Canal non autorisé pour ton rôle." }, 403);
    }
    const colorRaw = str(body.color) ?? "sky";
    const color = colorRaw in ANNOUNCEMENT_COLORS ? colorRaw : "sky";
    const id = crypto.randomUUID();
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO announcement_presets
         (id, name, channel, title, content, color, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, name, channel, title, content, color, guard.user.discord_id, now, now)
      .run();
    return json({ id });
  }

  // PATCH /api/announcements/presets/:id — modifier un preset
  if (parts[2] === "presets" && parts[3] && request.method === "PATCH") {
    const id = decodeURIComponent(parts[3]);
    const existing = await env.DB.prepare(
      "SELECT id, name, channel, title, content, color FROM announcement_presets WHERE id = ?",
    )
      .bind(id)
      .first<{
        id: string;
        name: string;
        channel: string | null;
        title: string;
        content: string;
        color: string;
      }>();
    if (!existing) return json({ error: "Preset inconnu" }, 404);

    const existingChannel = existing.channel ?? "citoyen";
    if (!allowedChannels.has(existingChannel)) {
      return json({ error: "Canal non autorisé pour ton rôle." }, 403);
    }

    const body = await readJsonBody(request);
    const nextName = str(body.name) ?? existing.name;
    const channelRaw = str(body.channel);
    const nextChannel =
      channelRaw && channelRaw in ANNOUNCEMENT_CHANNELS
        ? channelRaw
        : existingChannel;
    if (!allowedChannels.has(nextChannel)) {
      return json({ error: "Canal non autorisé pour ton rôle." }, 403);
    }
    const nextTitle = str(body.title) ?? existing.title;
    const nextContent = str(body.content) ?? existing.content;
    const colorRaw = str(body.color);
    const nextColor =
      colorRaw && colorRaw in ANNOUNCEMENT_COLORS ? colorRaw : existing.color;

    await env.DB.prepare(
      `UPDATE announcement_presets
          SET name = ?, channel = ?, title = ?, content = ?, color = ?, updated_at = ?
        WHERE id = ?`,
    )
      .bind(nextName, nextChannel, nextTitle, nextContent, nextColor, Date.now(), id)
      .run();
    return json({ ok: true });
  }

  // DELETE /api/announcements/presets/:id — supprimer un preset
  if (parts[2] === "presets" && parts[3] && request.method === "DELETE") {
    const id = decodeURIComponent(parts[3]);
    const existing = await env.DB.prepare(
      "SELECT channel FROM announcement_presets WHERE id = ?",
    )
      .bind(id)
      .first<{ channel: string | null }>();
    if (existing && !allowedChannels.has(existing.channel ?? "citoyen")) {
      return json({ error: "Canal non autorisé pour ton rôle." }, 403);
    }
    await env.DB.prepare("DELETE FROM announcement_presets WHERE id = ?")
      .bind(id)
      .run();
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

async function handleBooks(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // GET /api/books/locks — livres restreints + livres autorisés pour l'utilisateur courant
  if (parts[2] === "locks" && !parts[3] && request.method === "GET") {
    const user = await getSessionUser(env, request);
    if (!user) return json({ error: "Non connecté" }, 401);

    const [{ permissions, isSuper }, rows] = await Promise.all([
      getUserPermissions(env, user.discord_id),
      env.DB.prepare("SELECT book_id FROM restricted_books").all<{
        book_id: string;
      }>(),
    ]);

    const restrictedBookIds = (rows.results ?? []).map((r) => r.book_id);
    const allowedBookIds = isSuper
      ? restrictedBookIds
      : restrictedBookIds.filter((bid) => permissions.has(`open_book:${bid}`));

    return json({ restrictedBookIds, allowedBookIds });
  }

  // PUT /api/books/:bookId/restricted — verrouiller / déverrouiller un livre (Admin)
  if (parts[2] && parts[3] === "restricted" && request.method === "PUT") {
    const guard = await requirePermission(env, request, "manage_users");
    if (guard instanceof Response) return guard;
    const bookId = decodeURIComponent(parts[2]);
    const body = await readJsonBody(request);
    const restricted = Boolean(body.restricted);

    if (restricted) {
      await env.DB.prepare(
        "INSERT OR REPLACE INTO restricted_books (book_id, marked_at) VALUES (?, ?)",
      )
        .bind(bookId, Date.now())
        .run();
    } else {
      await env.DB.prepare("DELETE FROM restricted_books WHERE book_id = ?")
        .bind(bookId)
        .run();
    }
    await logAction(
      env,
      guard.user,
      "admin",
      restricted ? "Livre verrouillé" : "Livre rendu public",
      bookId,
    );
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

async function handleLogs(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  if (parts[2] || request.method !== "GET") {
    return json({ error: "Route inconnue" }, 404);
  }
  const guard = await requirePermission(env, request, "logs.view");
  if (guard instanceof Response) return guard;

  const url = new URL(request.url);
  const limit = Math.min(
    300,
    Math.max(10, parseInt(url.searchParams.get("limit") ?? "150", 10) || 150),
  );

  const rows = await env.DB.prepare(
    `SELECT l.id, l.category, l.action, l.details, l.actor_id,
            COALESCE(c.name, l.actor_name) AS actor_name,
            l.created_at
       FROM audit_logs l
       LEFT JOIN citizens c ON c.discord_id = l.actor_id
      ORDER BY l.created_at DESC
      LIMIT ?`,
  )
    .bind(limit)
    .all();

  return json(rows.results ?? []);
}

/* =========================================================
   RANGS (dynamiques en base D1, pré-remplis par défaut)
   ========================================================= */

interface RankRow {
  id: string;
  sort_order: number;
  name: string;
  points_required: number;
  missions_required: number;
  extra_condition: string | null;
  unlocks: string | null;
  color: string;
}

const DEFAULT_RANKS: readonly RankRow[] = [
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

const VALID_RANK_COLORS = new Set([
  "slate",
  "sky",
  "teal",
  "emerald",
  "amber",
  "gold",
  "purple",
  "rose",
]);

async function loadRanks(env: Env): Promise<RankRow[]> {
  const res = await env.DB.prepare(
    `SELECT id, sort_order, name, points_required, missions_required,
            extra_condition, unlocks, color
       FROM ranks
      ORDER BY sort_order ASC, points_required ASC, name COLLATE NOCASE`,
  ).all<RankRow>();
  return res.results && res.results.length > 0 ? res.results : [...DEFAULT_RANKS];
}

function computeRankStatus(
  ranks: RankRow[],
  rankId: string,
  points: number,
): "eligible" | "demote" | "ok" {
  const idx = ranks.findIndex((r) => r.id === rankId);
  const currentIdx = idx >= 0 ? idx : 0;
  const current = ranks[currentIdx];
  if (!current) return "ok";
  if (points < current.points_required) return "demote";
  const next = ranks[currentIdx + 1];
  if (next && points >= next.points_required) return "eligible";
  return "ok";
}

function normalizeRankId(ranks: RankRow[], v: unknown): string {
  const s = str(v);
  if (s && ranks.some((r) => r.id === s)) return s;
  return ranks[0]?.id ?? "citoyen";
}

/** Rôles secrets (ex: Renseignement) : uniquement visibles par Lumio/Seraph (intel.view_all / intel.manage / Super Admin). */
async function getHiddenIntelRoleIds(
  env: Env,
): Promise<{ ids: Set<string>; namesLower: Set<string> }> {
  const rows = await env.DB.prepare(
    `SELECT r.id, r.name
       FROM roles r
      WHERE r.is_super = 0
        AND (
          (EXISTS (SELECT 1 FROM role_permissions rp WHERE rp.role_id = r.id AND rp.permission = 'intel.create')
           AND NOT EXISTS (SELECT 1 FROM role_permissions rp WHERE rp.role_id = r.id AND rp.permission IN ('intel.view_all', 'intel.manage')))
          OR LOWER(r.name) LIKE '%renseignement%'
        )`,
  ).all<{ id: string; name: string }>();
  const ids = new Set<string>();
  const namesLower = new Set<string>();
  for (const r of rows.results ?? []) {
    ids.add(r.id);
    namesLower.add(r.name.trim().toLowerCase());
  }
  return { ids, namesLower };
}

function canSeeHiddenIntelRoles(
  isSuper: boolean,
  permissions: Set<string>,
): boolean {
  return (
    isSuper ||
    permissions.has("intel.view_all") ||
    permissions.has("intel.manage")
  );
}

function stripHiddenRoleNames(
  joined: string | null,
  hiddenNamesLower: Set<string>,
): string | null {
  if (!joined || hiddenNamesLower.size === 0) return joined;
  const kept = joined
    .split(" · ")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !hiddenNamesLower.has(s.toLowerCase()));
  return kept.length > 0 ? kept.join(" · ") : null;
}

/** Met à jour les rôles non-Super-Admin d'un utilisateur Discord (source unique avec Admin). */
async function syncNonSuperUserRoles(
  env: Env,
  userId: string,
  rawRoleIds: unknown[],
  canSeeHidden = true,
): Promise<void> {
  const [validRoles, hidden] = await Promise.all([
    env.DB.prepare("SELECT id FROM roles WHERE is_super = 0").all<{ id: string }>(),
    canSeeHidden
      ? Promise.resolve({ ids: new Set<string>(), namesLower: new Set<string>() })
      : getHiddenIntelRoleIds(env),
  ]);
  const allowedIds = new Set(
    (validRoles.results ?? [])
      .map((r) => r.id)
      .filter((id) => !hidden.ids.has(id)),
  );

  // Supprime uniquement les rôles non-super visibles par l'éditeur (préserve Super Admin & rôles cachés)
  const existing = await env.DB.prepare(
    "SELECT role_id FROM user_roles WHERE user_id = ?",
  )
    .bind(userId)
    .all<{ role_id: string }>();
  for (const row of existing.results ?? []) {
    if (allowedIds.has(row.role_id)) {
      await env.DB.prepare(
        "DELETE FROM user_roles WHERE user_id = ? AND role_id = ?",
      )
        .bind(userId, row.role_id)
        .run();
    }
  }

  const now = Date.now();
  for (const rid of rawRoleIds) {
    if (typeof rid === "string" && allowedIds.has(rid)) {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO user_roles (user_id, role_id, granted_at) VALUES (?, ?, ?)",
      )
        .bind(userId, rid, now)
        .run();
    }
  }
}

async function handleRanks(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // GET /api/ranks — liste des rangs (points_required masqué si pas points.view/points.edit/manage_users)
  if (!parts[2] && request.method === "GET") {
    const user = await getSessionUser(env, request);
    if (!user) return json({ error: "Non connecté" }, 401);
    const { permissions, isSuper } = await getUserPermissions(env, user.discord_id);
    const canViewPoints =
      isSuper ||
      permissions.has("points.view") ||
      permissions.has("points.edit") ||
      permissions.has("manage_users");

    const ranks = await loadRanks(env);
    return json(
      ranks.map((r) => ({
        ...r,
        points_required: canViewPoints ? r.points_required : null,
      })),
    );
  }

  // POST /api/ranks — créer un rang
  if (!parts[2] && request.method === "POST") {
    const guard = await requirePermissionAny(env, request, [
      "points.edit",
      "manage_users",
    ]);
    if (guard instanceof Response) return guard;
    const body = await readJsonBody(request);
    const name = str(body.name);
    if (!name) return json({ error: "Nom du rang manquant" }, 400);

    const ranks = await loadRanks(env);
    const sortOrder = num(body.sort_order) ?? ranks.length;
    const pointsRequired = Math.max(0, num(body.points_required) ?? 0);
    const missionsRequired = Math.max(0, num(body.missions_required) ?? 0);
    const colorRaw = str(body.color) ?? "sky";
    const color = VALID_RANK_COLORS.has(colorRaw) ? colorRaw : "sky";
    const id = crypto.randomUUID();

    await env.DB.prepare(
      `INSERT INTO ranks
         (id, sort_order, name, points_required, missions_required, extra_condition, unlocks, color)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        sortOrder,
        name,
        pointsRequired,
        missionsRequired,
        str(body.extra_condition),
        str(body.unlocks),
        color,
      )
      .run();

    return json({ id });
  }

  // PATCH /api/ranks/:id — modifier un rang
  if (parts[2] && request.method === "PATCH") {
    const guard = await requirePermissionAny(env, request, [
      "points.edit",
      "manage_users",
    ]);
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      `SELECT id, sort_order, name, points_required, missions_required,
              extra_condition, unlocks, color
         FROM ranks
        WHERE id = ?`,
    )
      .bind(id)
      .first<RankRow>();
    if (!existing) return json({ error: "Rang inconnu" }, 404);

    const body = await readJsonBody(request);
    const nextName = str(body.name) ?? existing.name;
    const nextSort =
      body.sort_order !== undefined
        ? (num(body.sort_order) ?? existing.sort_order)
        : existing.sort_order;
    const nextPoints =
      body.points_required !== undefined
        ? Math.max(0, num(body.points_required) ?? existing.points_required)
        : existing.points_required;
    const nextMissions =
      body.missions_required !== undefined
        ? Math.max(0, num(body.missions_required) ?? existing.missions_required)
        : existing.missions_required;
    const nextCondition =
      body.extra_condition !== undefined
        ? str(body.extra_condition)
        : existing.extra_condition;
    const nextUnlocks =
      body.unlocks !== undefined ? str(body.unlocks) : existing.unlocks;
    const colorRaw = str(body.color);
    const nextColor =
      colorRaw && VALID_RANK_COLORS.has(colorRaw) ? colorRaw : existing.color;

    await env.DB.prepare(
      `UPDATE ranks
          SET sort_order        = ?,
              name              = ?,
              points_required   = ?,
              missions_required = ?,
              extra_condition   = ?,
              unlocks           = ?,
              color             = ?
        WHERE id = ?`,
    )
      .bind(
        nextSort,
        nextName,
        nextPoints,
        nextMissions,
        nextCondition,
        nextUnlocks,
        nextColor,
        id,
      )
      .run();

    return json({ ok: true });
  }

  // DELETE /api/ranks/:id — supprimer un rang (réaffecte les Skyborns au 1er rang restant)
  if (parts[2] && request.method === "DELETE") {
    const guard = await requirePermissionAny(env, request, [
      "points.edit",
      "manage_users",
    ]);
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);
    const ranks = await loadRanks(env);
    if (ranks.length <= 1) {
      return json({ error: "Impossible de supprimer le dernier rang." }, 400);
    }
    const fallback = ranks.find((r) => r.id !== id);
    if (!fallback) return json({ error: "Rang inconnu" }, 404);

    await env.DB.prepare("UPDATE citizens SET rank_id = ? WHERE rank_id = ?")
      .bind(fallback.id, id)
      .run();
    await env.DB.prepare("UPDATE missions SET min_rank = ? WHERE min_rank = ?")
      .bind(fallback.id, id)
      .run();
    await env.DB.prepare("DELETE FROM ranks WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   SKYBORNS (CITOYENS) + POINTS
   ========================================================= */

async function handleCitizens(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // GET /api/citizens/unlinked — pour le popup de bienvenue d'un nouveau connecté
  if (parts[2] === "unlinked" && !parts[3] && request.method === "GET") {
    const user = await getSessionUser(env, request);
    if (!user) return json({ error: "Non connecté" }, 401);

    const linked = await env.DB.prepare(
      "SELECT id, name FROM citizens WHERE discord_id = ? LIMIT 1",
    )
      .bind(user.discord_id)
      .first<{ id: string; name: string }>();

    if (linked) {
      return json({ linked, available: [] });
    }

    const [ranks, avail] = await Promise.all([
      loadRanks(env),
      env.DB.prepare(
        `SELECT id, name, rank_id, title
           FROM citizens
          WHERE discord_id IS NULL OR TRIM(discord_id) = ''
          ORDER BY name COLLATE NOCASE`,
      ).all<{ id: string; name: string; rank_id: string | null; title: string | null }>(),
    ]);

    return json({
      linked: null,
      available: (avail.results ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        rank_id: normalizeRankId(ranks, c.rank_id),
        title: c.title,
      })),
    });
  }

  // POST /api/citizens/claim — associer son compte Discord à une fiche Skyborn libre
  if (parts[2] === "claim" && !parts[3] && request.method === "POST") {
    const user = await getSessionUser(env, request);
    if (!user) return json({ error: "Non connecté" }, 401);

    const alreadyLinked = await env.DB.prepare(
      "SELECT id, name FROM citizens WHERE discord_id = ? LIMIT 1",
    )
      .bind(user.discord_id)
      .first<{ id: string; name: string }>();
    if (alreadyLinked) {
      return json(
        { error: `Ton compte est déjà lié à « ${alreadyLinked.name} ».` },
        409,
      );
    }

    const body = await readJsonBody(request);
    const citizenId = str(body.citizen_id);
    if (!citizenId) return json({ error: "Skyborn manquant" }, 400);

    const target = await env.DB.prepare(
      "SELECT id, name, title, discord_id FROM citizens WHERE id = ?",
    )
      .bind(citizenId)
      .first<{
        id: string;
        name: string;
        title: string | null;
        discord_id: string | null;
      }>();
    if (!target) return json({ error: "Skyborn introuvable" }, 404);
    if (target.discord_id && target.discord_id.trim()) {
      return json(
        { error: "Ce Skyborn est déjà associé à un autre compte Discord." },
        409,
      );
    }

    const now = Date.now();
    await env.DB.prepare(
      `UPDATE citizens
          SET discord_id = ?,
              title      = NULL,
              updated_at = ?
        WHERE id = ?
          AND (discord_id IS NULL OR TRIM(discord_id) = '')`,
    )
      .bind(user.discord_id, now, target.id)
      .run();

    // Si la fiche avait un rôle indicatif correspondant à un rôle non-super, on l'attribue automatiquement
    if (target.title && target.title.trim()) {
      const matchedRole = await env.DB.prepare(
        "SELECT id FROM roles WHERE is_super = 0 AND LOWER(name) = LOWER(?) LIMIT 1",
      )
        .bind(target.title.trim())
        .first<{ id: string }>();
      if (matchedRole) {
        await env.DB.prepare(
          "INSERT OR IGNORE INTO user_roles (user_id, role_id, granted_at) VALUES (?, ?, ?)",
        )
          .bind(user.discord_id, matchedRole.id, now)
          .run();
      }
    }

    return json({ ok: true, id: target.id, name: target.name });
  }

  // GET /api/citizens — liste enrichie (rangs, rôles admin, missions complétées, points si autorisé)
  if (!parts[2] && request.method === "GET") {
    const guard = await requirePermissionAny(env, request, [
      "citizens.view",
      "citizens.edit",
      "points.view",
      "points.edit",
      "missions.manage",
      "notes.council.edit",
    ]);
    if (guard instanceof Response) return guard;

    const canViewPoints =
      guard.isSuper ||
      guard.permissions.has("points.view") ||
      guard.permissions.has("points.edit");

    const [ranks, rows, roleRows, missionRows] = await Promise.all([
      loadRanks(env),
      env.DB.prepare(
        `SELECT id, name, title, rank_id, points, is_absent, absence_note,
                bipeur, discord_id, notes, created_at, updated_at
           FROM citizens
          ORDER BY name COLLATE NOCASE`,
      ).all<{
        id: string;
        name: string;
        title: string | null;
        rank_id: string | null;
        points: number | null;
        is_absent: number | null;
        absence_note: string | null;
        bipeur: string | null;
        discord_id: string | null;
        notes: string | null;
        created_at: number;
        updated_at: number;
      }>(),
      env.DB.prepare(
        `SELECT ur.user_id, r.id AS role_id, r.name, r.is_super
           FROM user_roles ur
           JOIN roles r ON r.id = ur.role_id
          ORDER BY r.is_super DESC, r.name COLLATE NOCASE`,
      ).all<{ user_id: string; role_id: string; name: string; is_super: number }>(),
      env.DB.prepare(
        `SELECT ma.citizen_id, COUNT(*) AS n
           FROM mission_assignments ma
           JOIN missions m ON m.id = ma.mission_id
          WHERE m.status = 'completed'
          GROUP BY ma.citizen_id`,
      ).all<{ citizen_id: string; n: number }>(),
    ]);

    const canSeeHidden = canSeeHiddenIntelRoles(guard.isSuper, guard.permissions);
    const hiddenRoles = canSeeHidden
      ? { ids: new Set<string>(), namesLower: new Set<string>() }
      : await getHiddenIntelRoleIds(env);

    const rolesByDiscord: Record<string, string[]> = {};
    const roleIdsByDiscord: Record<string, string[]> = {};
    for (const r of roleRows.results ?? []) {
      if (hiddenRoles.ids.has(r.role_id)) continue;
      (rolesByDiscord[r.user_id] ??= []).push(r.name);
      if (r.is_super === 0) {
        (roleIdsByDiscord[r.user_id] ??= []).push(r.role_id);
      }
    }

    const missionsByCitizen: Record<string, number> = {};
    for (const m of missionRows.results ?? []) {
      missionsByCitizen[m.citizen_id] = m.n;
    }

    return json(
      (rows.results ?? []).map((c) => {
        const rankId = normalizeRankId(ranks, c.rank_id);
        const pts = c.points ?? 0;
        const safeTitle =
          c.title && hiddenRoles.namesLower.has(c.title.trim().toLowerCase())
            ? null
            : c.title;
        return {
          id: c.id,
          name: c.name,
          title: safeTitle,
          rank_id: rankId,
          is_absent: (c.is_absent ?? 0) === 1,
          absence_note: c.absence_note ?? null,
          bipeur: c.bipeur ?? null,
          discord_id: c.discord_id,
          notes: c.notes,
          created_at: c.created_at,
          updated_at: c.updated_at,
          roles: c.discord_id ? (rolesByDiscord[c.discord_id] ?? []) : [],
          role_ids: c.discord_id ? (roleIdsByDiscord[c.discord_id] ?? []) : [],
          missions_completed: missionsByCitizen[c.id] ?? 0,
          points: canViewPoints ? pts : null,
          rank_status: canViewPoints ? computeRankStatus(ranks, rankId, pts) : null,
        };
      }),
    );
  }

  // POST /api/citizens — crée un Skyborn
  if (!parts[2] && request.method === "POST") {
    const guard = await requirePermission(env, request, "citizens.edit");
    if (guard instanceof Response) return guard;
    const body = await readJsonBody(request);
    const name = str(body.name);
    if (!name) return json({ error: "Nom manquant" }, 400);
    const ranks = await loadRanks(env);
    const id = crypto.randomUUID();
    const now = Date.now();
    const rankId = normalizeRankId(ranks, body.rank_id);
    const discordId = str(body.discord_id);
    const isAbsent = body.is_absent ? 1 : 0;
    const absenceNote = isAbsent ? str(body.absence_note) : null;
    const bipeur = str(body.bipeur);
    await env.DB.prepare(
      `INSERT INTO citizens
         (id, name, title, rank_id, points, is_absent, absence_note, bipeur, discord_id, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        name,
        discordId ? null : str(body.title),
        rankId,
        isAbsent,
        absenceNote,
        bipeur,
        discordId,
        str(body.notes),
        now,
        now,
      )
      .run();

    // Synchronise les rôles admin (hors Super Admin) si un compte Discord est lié et que l'appelant a manage_users
    if (
      discordId &&
      Array.isArray(body.role_ids) &&
      (guard.isSuper || guard.permissions.has("manage_users"))
    ) {
      await syncNonSuperUserRoles(
        env,
        discordId,
        body.role_ids as unknown[],
        canSeeHiddenIntelRoles(guard.isSuper, guard.permissions),
      );
    }
    await logAction(env, guard.user, "members", "Skyborn ajouté", name);
    return json({ id });
  }

  // GET /api/citizens/:id/points — historique des points d'un Skyborn (Seraph & Lunio)
  if (parts[2] && parts[3] === "points" && request.method === "GET") {
    const guard = await requirePermissionAny(env, request, [
      "points.view",
      "points.edit",
    ]);
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);
    const citizen = await env.DB.prepare(
      "SELECT id, name, rank_id, points FROM citizens WHERE id = ?",
    )
      .bind(id)
      .first<{ id: string; name: string; rank_id: string | null; points: number | null }>();
    if (!citizen) return json({ error: "Skyborn inconnu" }, 404);

    const history = await env.DB.prepare(
      `SELECT ph.id, ph.citizen_id, ph.delta, ph.balance_after, ph.reason, ph.mission_id,
              ph.created_by, COALESCE(actor.name, ph.created_by_name) AS created_by_name,
              ph.created_at
         FROM point_history ph
         LEFT JOIN citizens actor ON actor.discord_id = ph.created_by
        WHERE ph.citizen_id = ?
        ORDER BY ph.created_at DESC
        LIMIT 200`,
    )
      .bind(id)
      .all();

    const ranks = await loadRanks(env);
    const rankId = normalizeRankId(ranks, citizen.rank_id);
    const pts = citizen.points ?? 0;

    return json({
      citizen_id: citizen.id,
      rank_id: rankId,
      points: pts,
      rank_status: computeRankStatus(ranks, rankId, pts),
      history: history.results ?? [],
    });
  }

  // POST /api/citizens/:id/points — ajouter / retirer / définir les points (Seraph & Lunio)
  if (parts[2] && parts[3] === "points" && request.method === "POST") {
    const guard = await requirePermission(env, request, "points.edit");
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);
    const citizen = await env.DB.prepare(
      "SELECT id, name, rank_id, points FROM citizens WHERE id = ?",
    )
      .bind(id)
      .first<{ id: string; name: string; rank_id: string | null; points: number | null }>();
    if (!citizen) return json({ error: "Skyborn inconnu" }, 404);

    const body = await readJsonBody(request);
    const mode = str(body.mode);
    const amount = num(body.amount);
    if (amount === null || amount < 0) {
      return json({ error: "Montant de points invalide" }, 400);
    }

    const currentPoints = citizen.points ?? 0;
    let newPoints = currentPoints;
    if (mode === "add") {
      if (amount === 0) return json({ error: "Montant nul" }, 400);
      newPoints = currentPoints + amount;
    } else if (mode === "remove") {
      if (amount === 0) return json({ error: "Montant nul" }, 400);
      newPoints = Math.max(0, currentPoints - amount);
    } else if (mode === "set") {
      newPoints = Math.max(0, amount);
    } else {
      return json({ error: "Mode invalide (add | remove | set)" }, 400);
    }

    const delta = newPoints - currentPoints;
    const now = Date.now();
    const reason =
      str(body.reason) ??
      (mode === "add"
        ? "Ajout manuel"
        : mode === "remove"
          ? "Retrait manuel"
          : "Modification manuelle");

    await env.DB.prepare(
      "UPDATE citizens SET points = ?, updated_at = ? WHERE id = ?",
    )
      .bind(newPoints, now, id)
      .run();

    await env.DB.prepare(
      `INSERT INTO point_history
         (id, citizen_id, delta, balance_after, reason, mission_id, created_by, created_by_name, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
    )
      .bind(
        crypto.randomUUID(),
        id,
        delta,
        newPoints,
        reason,
        guard.user.discord_id,
        guard.user.username,
        now,
      )
      .run();

    const ranks = await loadRanks(env);
    const rankId = normalizeRankId(ranks, citizen.rank_id);
    await logAction(
      env,
      guard.user,
      "points",
      `Points ${delta >= 0 ? `+${delta}` : delta}`,
      `${citizen.name} (${newPoints} pts) — ${reason}`,
    );
    return json({
      points: newPoints,
      delta,
      rank_id: rankId,
      rank_status: computeRankStatus(ranks, rankId, newPoints),
    });
  }

  // PATCH /api/citizens/:id — édite (ou met à jour uniquement rank_id si points.edit)
  if (parts[2] && !parts[3] && request.method === "PATCH") {
    const id = decodeURIComponent(parts[2]);
    const body = await readJsonBody(request);
    const keys = Object.keys(body);
    const isRankOnly = keys.length === 1 && keys[0] === "rank_id";

    const guard = isRankOnly
      ? await requirePermissionAny(env, request, ["citizens.edit", "points.edit"])
      : await requirePermission(env, request, "citizens.edit");
    if (guard instanceof Response) return guard;

    const existing = await env.DB.prepare(
      "SELECT id, name, rank_id, is_absent, absence_note, bipeur FROM citizens WHERE id = ?",
    )
      .bind(id)
      .first<{
        id: string;
        name: string;
        rank_id: string | null;
        is_absent: number | null;
        absence_note: string | null;
        bipeur: string | null;
      }>();
    if (!existing) return json({ error: "Skyborn inconnu" }, 404);

    const ranks = await loadRanks(env);
    const now = Date.now();
    if (isRankOnly) {
      const rankId = normalizeRankId(ranks, body.rank_id);
      const rankName = ranks.find((r) => r.id === rankId)?.name ?? rankId;
      await env.DB.prepare(
        "UPDATE citizens SET rank_id = ?, updated_at = ? WHERE id = ?",
      )
        .bind(rankId, now, id)
        .run();
      await logAction(
        env,
        guard.user,
        "points",
        "Rang modifié",
        `${existing.name} → ${rankName}`,
      );
      return json({ ok: true, rank_id: rankId });
    }

    // Toggle rapide absence
    const isAbsenceOnly =
      keys.length > 0 &&
      keys.every((k) => k === "is_absent" || k === "absence_note");
    if (isAbsenceOnly) {
      const nextAbsent = body.is_absent ? 1 : 0;
      const nextNote = nextAbsent ? str(body.absence_note) : null;
      await env.DB.prepare(
        "UPDATE citizens SET is_absent = ?, absence_note = ?, updated_at = ? WHERE id = ?",
      )
        .bind(nextAbsent, nextNote, now, id)
        .run();
      await logAction(
        env,
        guard.user,
        "members",
        nextAbsent ? "Marqué absent" : "Retour d'absence",
        nextNote ? `${existing.name} (${nextNote})` : existing.name,
      );
      return json({ ok: true });
    }

    const rankId =
      body.rank_id !== undefined
        ? normalizeRankId(ranks, body.rank_id)
        : normalizeRankId(ranks, existing.rank_id);
    const nextAbsent =
      body.is_absent !== undefined
        ? body.is_absent
          ? 1
          : 0
        : (existing.is_absent ?? 0);
    const nextAbsenceNote = nextAbsent
      ? body.absence_note !== undefined
        ? str(body.absence_note)
        : existing.absence_note
      : null;

    const discordId = str(body.discord_id);
    const nextBipeur =
      body.bipeur !== undefined ? str(body.bipeur) : existing.bipeur;
    await env.DB.prepare(
      `UPDATE citizens
          SET name         = COALESCE(?, name),
              title        = ?,
              rank_id      = ?,
              is_absent    = ?,
              absence_note = ?,
              bipeur       = ?,
              discord_id   = ?,
              notes        = ?,
              updated_at   = ?
        WHERE id = ?`,
    )
      .bind(
        str(body.name) || null,
        discordId ? null : str(body.title),
        rankId,
        nextAbsent,
        nextAbsenceNote,
        nextBipeur,
        discordId,
        str(body.notes),
        now,
        id,
      )
      .run();

    if (
      discordId &&
      Array.isArray(body.role_ids) &&
      (guard.isSuper || guard.permissions.has("manage_users"))
    ) {
      await syncNonSuperUserRoles(
        env,
        discordId,
        body.role_ids as unknown[],
        canSeeHiddenIntelRoles(guard.isSuper, guard.permissions),
      );
    }
    await logAction(
      env,
      guard.user,
      "members",
      "Skyborn modifié",
      str(body.name) ?? existing.name,
    );
    return json({ ok: true });
  }

  // DELETE /api/citizens/:id
  if (parts[2] && !parts[3] && request.method === "DELETE") {
    const guard = await requirePermission(env, request, "citizens.edit");
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);
    const victim = await env.DB.prepare("SELECT name FROM citizens WHERE id = ?")
      .bind(id)
      .first<{ name: string }>();
    await env.DB.prepare("DELETE FROM point_history WHERE citizen_id = ?")
      .bind(id)
      .run();
    await env.DB.prepare("DELETE FROM mission_assignments WHERE citizen_id = ?")
      .bind(id)
      .run();
    await env.DB.prepare("DELETE FROM citizens WHERE id = ?").bind(id).run();
    await logAction(env, guard.user, "members", "Skyborn retiré", victim?.name ?? id);
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   UTILISATEURS EN ATTENTE DE VALIDATION (coin gestionnaires)
   ========================================================= */

async function handlePendingUsers(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  const guard = await requirePermissionAny(env, request, [
    "citizens.edit",
    "manage_users",
  ]);
  if (guard instanceof Response) return guard;

  // GET /api/pending-users — comptes Discord sans rôle et sans fiche Skyborn liée
  if (!parts[2] && request.method === "GET") {
    const rows = await env.DB.prepare(
      `SELECT u.discord_id, u.username, u.avatar, u.created_at, u.last_seen,
              u.requested_citizen_id, u.requested_name,
              c.name AS requested_citizen_name
         FROM users u
         LEFT JOIN citizens c ON c.id = u.requested_citizen_id
        WHERE NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.discord_id)
          AND NOT EXISTS (SELECT 1 FROM citizens ci WHERE ci.discord_id = u.discord_id)
        ORDER BY u.created_at DESC`,
    ).all<{
      discord_id: string;
      username: string;
      avatar: string | null;
      created_at: number;
      last_seen: number;
      requested_citizen_id: string | null;
      requested_name: string | null;
      requested_citizen_name: string | null;
    }>();
    return json(rows.results ?? []);
  }

  // POST /api/pending-users/:discordId/approve — valide en attribuant un rôle non-super (et/ou liant une fiche)
  if (parts[2] && parts[3] === "approve" && request.method === "POST") {
    const targetId = decodeURIComponent(parts[2]);
    const body = await readJsonBody(request);
    const roleId = str(body.role_id);
    const citizenId = str(body.citizen_id);

    if (!roleId && !citizenId) {
      return json({ error: "Choisis au moins un rôle ou une fiche Skyborn." }, 400);
    }

    const now = Date.now();
    if (roleId) {
      const validRole = await env.DB.prepare(
        "SELECT id FROM roles WHERE id = ? AND is_super = 0",
      )
        .bind(roleId)
        .first<{ id: string }>();
      if (!validRole) return json({ error: "Rôle invalide" }, 400);
      await env.DB.prepare(
        "INSERT OR IGNORE INTO user_roles (user_id, role_id, granted_at) VALUES (?, ?, ?)",
      )
        .bind(targetId, roleId, now)
        .run();
    }

    if (citizenId) {
      await env.DB.prepare(
        `UPDATE citizens
            SET discord_id = ?, title = NULL, updated_at = ?
          WHERE id = ? AND (discord_id IS NULL OR TRIM(discord_id) = '')`,
      )
        .bind(targetId, now, citizenId)
        .run();
    }

    await env.DB.prepare(
      "UPDATE users SET requested_citizen_id = NULL, requested_name = NULL WHERE discord_id = ?",
    )
      .bind(targetId)
      .run();

    await logAction(env, guard.user, "admin", "Accès validé", `Compte Discord ${targetId}`);
    return json({ ok: true });
  }

  // DELETE /api/pending-users/:discordId — refuse / supprime un compte en attente
  if (parts[2] && !parts[3] && request.method === "DELETE") {
    const targetId = decodeURIComponent(parts[2]);
    // Sécurité : ne supprime que si le compte est effectivement encore en attente
    const stillPending = await env.DB.prepare(
      `SELECT 1 FROM users u
        WHERE u.discord_id = ?
          AND NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.discord_id)
          AND NOT EXISTS (SELECT 1 FROM citizens c WHERE c.discord_id = u.discord_id)`,
    )
      .bind(targetId)
      .first();
    if (!stillPending) {
      return json({ error: "Ce compte est déjà validé." }, 409);
    }
    await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?")
      .bind(targetId)
      .run();
    await env.DB.prepare("DELETE FROM users WHERE discord_id = ?")
      .bind(targetId)
      .run();
    await logAction(env, guard.user, "admin", "Demande d'accès refusée", `Discord ${targetId}`);
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   MISSIONS
   ========================================================= */

const VALID_MISSION_STATUSES = new Set([
  "open",
  "in_progress",
  "completed",
  "failed",
]);

async function creditMissionPoints(
  env: Env,
  missionId: string,
  missionTitle: string,
  pointsReward: number,
  actor: { discord_id: string; username: string },
) {
  if (pointsReward <= 0) return;
  const assigned = await env.DB.prepare(
    `SELECT c.id, c.points
       FROM mission_assignments ma
       JOIN citizens c ON c.id = ma.citizen_id
      WHERE ma.mission_id = ?`,
  )
    .bind(missionId)
    .all<{ id: string; points: number | null }>();

  const now = Date.now();
  for (const c of assigned.results ?? []) {
    const nextPoints = (c.points ?? 0) + pointsReward;
    await env.DB.prepare(
      "UPDATE citizens SET points = ?, updated_at = ? WHERE id = ?",
    )
      .bind(nextPoints, now, c.id)
      .run();
    await env.DB.prepare(
      `INSERT INTO point_history
         (id, citizen_id, delta, balance_after, reason, mission_id, created_by, created_by_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        crypto.randomUUID(),
        c.id,
        pointsReward,
        nextPoints,
        `Mission terminée : ${missionTitle}`,
        missionId,
        actor.discord_id,
        actor.username,
        now,
      )
      .run();
  }
}

/* ===== Helper Webhook Discord pour missions libres ===== */

async function getSetting(env: Env, key: string): Promise<string | null> {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = ?")
    .bind(key)
    .first<{ value: string }>();
  return row?.value ?? null;
}

async function setSetting(env: Env, key: string, value: string | null) {
  if (!value || !value.trim()) {
    await env.DB.prepare("DELETE FROM settings WHERE key = ?").bind(key).run();
    return;
  }
  await env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  )
    .bind(key, value.trim(), Date.now())
    .run();
}

const DEFAULT_MISSIONS_PING = "<@&1552483145524187217>";

interface AnnouncementChannelConfig {
  id: "citoyen" | "nebuleuse" | "rituel";
  label: string;
  settingKey: string;
  pingRole: string;
  authorLine: string;
  emoji: string;
  username: string;
}

const ANNOUNCEMENT_CHANNELS: Record<string, AnnouncementChannelConfig> = {
  citoyen: {
    id: "citoyen",
    label: "Annonce Citoyen",
    settingKey: "discord_webhook_announcements",
    pingRole: "<@&1552483145524187217>", // @Skyborn
    authorLine: "✦ SKYLIS · ANNONCE CITOYEN",
    emoji: "📢",
    username: "Skylis · Annonces",
  },
  nebuleuse: {
    id: "nebuleuse",
    label: "Annonce Nébuleuse",
    settingKey: "discord_webhook_announcements_nebuleuse",
    pingRole: "<@&1552484323901308978>", // @Nébuleuse
    authorLine: "✦ SKYLIS · MILICE DES NÉBULEUSES",
    emoji: "🛡️",
    username: "Skylis · Nébuleuses",
  },
  rituel: {
    id: "rituel",
    label: "Annonce Rituel",
    settingKey: "discord_webhook_announcements_rituel",
    pingRole: "<@&1552483145524187217>", // @Skyborn
    authorLine: "✦ SKYLIS · RITUEL DE LA NATION",
    emoji: "✨",
    username: "Skylis · Rituels",
  },
};

async function sendFreeMissionDiscordWebhook(
  env: Env,
  mission: {
    title: string;
    description: string | null;
    min_rank_name: string;
    money_reward: number;
    max_participants?: number | null;
    due_at: number | null;
  },
  originUrl: string,
): Promise<boolean> {
  const webhookUrl = await getSetting(env, "discord_webhook_missions");
  if (!webhookUrl) return false;
  const storedPing = await getSetting(env, "discord_webhook_missions_ping");
  const ping = storedPing !== null ? storedPing : DEFAULT_MISSIONS_PING;

  const siteUrl = originUrl.replace(/\/$/, "");
  const logoUrl = `${siteUrl}/logo.png`;

  const fields: Array<{ name: string; value: string; inline?: boolean }> = [
    { name: "🏅 Rang minimum", value: `**${mission.min_rank_name}**`, inline: true },
  ];
  if (mission.max_participants && mission.max_participants > 0) {
    fields.push({
      name: "👥 Places",
      value: `**${mission.max_participants} participant${mission.max_participants > 1 ? "s" : ""} max**`,
      inline: true,
    });
  }
  if (mission.money_reward > 0) {
    fields.push({
      name: "⚜️ Récompense",
      value: `**${new Intl.NumberFormat("fr-FR").format(mission.money_reward)} Couronnes**`,
      inline: true,
    });
  }
  if (mission.due_at) {
    const unix = Math.floor(mission.due_at / 1000);
    fields.push({
      name: "⏳ Échéance",
      value: `<t:${unix}:D> (<t:${unix}:R>)`,
      inline: true,
    });
  }

  const rawDesc =
    mission.description?.trim().slice(0, 1600) ||
    "Une nouvelle mission libre vient d'être affichée sur le tableau de la Nation.";
  const quotedDesc = rawDesc
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");

  const embed = {
    author: {
      name: "✦ SKYLIS · NATION DU VENT",
      url: siteUrl,
      icon_url: logoUrl,
    },
    title: `📜 ${mission.title}`,
    url: siteUrl,
    description: `${quotedDesc}\n\n[🌬️ **Ouvrir le Portail des Skyborns pour prendre la mission →**](${siteUrl})`,
    color: 0x2dd4bf, // Turquoise lumineux Skylis
    thumbnail: {
      url: logoUrl,
    },
    fields,
    footer: {
      text: "Portail des Skyborns · Mission libre ouverte à tous les membres éligibles",
      icon_url: logoUrl,
    },
    timestamp: new Date().toISOString(),
  };

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "Skylis · Tableau des Missions",
        avatar_url: logoUrl,
        content: ping ? ping : undefined,
        allowed_mentions: { parse: ["roles", "everyone", "users"] },
        embeds: [embed],
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function parseMaxParticipants(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = num(val);
  if (n === null || n <= 0) return null;
  return Math.min(999, Math.floor(n));
}

async function replaceMissionSteps(
  env: Env,
  missionId: string,
  rawSteps: unknown[],
  now: number,
): Promise<void> {
  await env.DB.prepare(
    `DELETE FROM mission_step_assignees
      WHERE step_id IN (SELECT id FROM mission_steps WHERE mission_id = ?)`,
  )
    .bind(missionId)
    .run();
  await env.DB.prepare("DELETE FROM mission_steps WHERE mission_id = ?")
    .bind(missionId)
    .run();

  let pos = 0;
  for (const item of rawSteps) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const title = str(obj.title);
    if (!title) continue;
    const stepId = str(obj.id) || crypto.randomUUID();
    const isDone = obj.is_done ? 1 : 0;
    await env.DB.prepare(
      `INSERT INTO mission_steps (id, mission_id, position, title, is_done, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(stepId, missionId, pos++, title, isDone, now)
      .run();

    const stepAssignees = Array.isArray(obj.assignee_ids)
      ? (obj.assignee_ids as unknown[]).filter(
          (x): x is string => typeof x === "string" && x.trim().length > 0,
        )
      : [];
    for (const cid of stepAssignees) {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO mission_step_assignees (step_id, citizen_id) VALUES (?, ?)",
      )
        .bind(stepId, cid)
        .run();
    }
  }
}

async function handleMissions(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // PATCH /api/missions/:id/steps/:stepId — cocher/éditer rapidement une étape (gestionnaires uniquement)
  if (parts[2] && parts[3] === "steps" && parts[4] && request.method === "PATCH") {
    const guard = await requirePermission(env, request, "missions.manage");
    if (guard instanceof Response) return guard;
    const missionId = decodeURIComponent(parts[2]);
    const stepId = decodeURIComponent(parts[4]);

    const mission = await env.DB.prepare(
      "SELECT id, title, is_confidential FROM missions WHERE id = ?",
    )
      .bind(missionId)
      .first<{ id: string; title: string; is_confidential: number }>();
    if (!mission) return json({ error: "Mission inconnue" }, 404);
    const canConfidential =
      guard.isSuper || guard.permissions.has("missions.confidential");
    if (mission.is_confidential === 1 && !canConfidential) {
      return json({ error: "Accès refusé aux missions confidentielles." }, 403);
    }

    const step = await env.DB.prepare(
      "SELECT id, title, is_done FROM mission_steps WHERE id = ? AND mission_id = ?",
    )
      .bind(stepId, missionId)
      .first<{ id: string; title: string; is_done: number }>();
    if (!step) return json({ error: "Étape introuvable" }, 404);

    const body = await readJsonBody(request);
    const nextTitle = body.title !== undefined ? str(body.title) ?? step.title : step.title;
    const nextDone =
      body.is_done !== undefined ? (body.is_done ? 1 : 0) : step.is_done;

    await env.DB.prepare(
      "UPDATE mission_steps SET title = ?, is_done = ? WHERE id = ?",
    )
      .bind(nextTitle, nextDone, stepId)
      .run();

    if (Array.isArray(body.assignee_ids)) {
      await env.DB.prepare("DELETE FROM mission_step_assignees WHERE step_id = ?")
        .bind(stepId)
        .run();
      const ids = (body.assignee_ids as unknown[]).filter(
        (x): x is string => typeof x === "string" && x.trim().length > 0,
      );
      for (const cid of ids) {
        await env.DB.prepare(
          "INSERT OR IGNORE INTO mission_step_assignees (step_id, citizen_id) VALUES (?, ?)",
        )
          .bind(stepId, cid)
          .run();
      }
    }

    return json({ ok: true, is_done: nextDone === 1 });
  }

  // POST /api/missions/:id/join — un Skyborn prend une mission libre
  if (parts[2] && parts[3] === "join" && request.method === "POST") {
    const user = await getSessionUser(env, request);
    if (!user) return json({ error: "Non connecté" }, 401);
    const id = decodeURIComponent(parts[2]);

    const [ranks, citizen, mission] = await Promise.all([
      loadRanks(env),
      env.DB.prepare(
        "SELECT id, name, rank_id FROM citizens WHERE discord_id = ? LIMIT 1",
      )
        .bind(user.discord_id)
        .first<{ id: string; name: string; rank_id: string | null }>(),
      env.DB.prepare(
        "SELECT id, is_free, is_confidential, status, min_rank, max_participants FROM missions WHERE id = ?",
      )
        .bind(id)
        .first<{
          id: string;
          is_free: number;
          is_confidential: number;
          status: string;
          min_rank: string;
          max_participants: number | null;
        }>(),
    ]);

    if (!citizen) {
      return json(
        { error: "Ton compte Discord n'est pas encore associé à une fiche Skyborn." },
        400,
      );
    }
    if (!mission) return json({ error: "Mission inconnue" }, 404);
    if (mission.is_free !== 1 || mission.is_confidential === 1) {
      return json({ error: "Cette mission n'est pas en accès libre." }, 403);
    }
    if (mission.status !== "open" && mission.status !== "in_progress") {
      return json({ error: "Cette mission n'est plus ouverte." }, 400);
    }

    const myRankIdx = ranks.findIndex(
      (r) => r.id === normalizeRankId(ranks, citizen.rank_id),
    );
    const minRankIdx = ranks.findIndex(
      (r) => r.id === normalizeRankId(ranks, mission.min_rank),
    );
    if (minRankIdx >= 0 && myRankIdx >= 0 && myRankIdx < minRankIdx) {
      const reqName = ranks[minRankIdx]?.name ?? "supérieur";
      return json(
        { error: `Rang minimum requis pour cette mission : ${reqName}.` },
        403,
      );
    }

    if (mission.max_participants && mission.max_participants > 0) {
      const already = await env.DB.prepare(
        "SELECT 1 AS ok FROM mission_assignments WHERE mission_id = ? AND citizen_id = ?",
      )
        .bind(id, citizen.id)
        .first<{ ok: number }>();
      if (!already) {
        const countRow = await env.DB.prepare(
          "SELECT COUNT(*) AS cnt FROM mission_assignments WHERE mission_id = ?",
        )
          .bind(id)
          .first<{ cnt: number }>();
        if ((countRow?.cnt ?? 0) >= mission.max_participants) {
          return json(
            { error: "Cette mission est complète (nombre maximum de participants atteint)." },
            400,
          );
        }
      }
    }

    await env.DB.prepare(
      "INSERT OR IGNORE INTO mission_assignments (mission_id, citizen_id, assigned_at) VALUES (?, ?, ?)",
    )
      .bind(id, citizen.id, Date.now())
      .run();

    return json({ ok: true });
  }

  // POST /api/missions/:id/leave — un Skyborn quitte une mission libre (si non terminée)
  if (parts[2] && parts[3] === "leave" && request.method === "POST") {
    const user = await getSessionUser(env, request);
    if (!user) return json({ error: "Non connecté" }, 401);
    const id = decodeURIComponent(parts[2]);

    const [citizen, mission] = await Promise.all([
      env.DB.prepare("SELECT id FROM citizens WHERE discord_id = ? LIMIT 1")
        .bind(user.discord_id)
        .first<{ id: string }>(),
      env.DB.prepare("SELECT id, is_free, status FROM missions WHERE id = ?")
        .bind(id)
        .first<{ id: string; is_free: number; status: string }>(),
    ]);
    if (!citizen) return json({ error: "Aucune fiche Skyborn liée." }, 400);
    if (!mission) return json({ error: "Mission inconnue" }, 404);
    if (mission.is_free !== 1) {
      return json({ error: "Tu ne peux pas quitter une mission assignée." }, 403);
    }
    if (mission.status === "completed") {
      return json({ error: "Cette mission est déjà terminée." }, 400);
    }

    await env.DB.prepare(
      "DELETE FROM mission_assignments WHERE mission_id = ? AND citizen_id = ?",
    )
      .bind(id, citizen.id)
      .run();
    await env.DB.prepare(
      `DELETE FROM mission_step_assignees
        WHERE citizen_id = ?
          AND step_id IN (SELECT id FROM mission_steps WHERE mission_id = ?)`,
    )
      .bind(citizen.id, id)
      .run();
    return json({ ok: true });
  }

  // GET /api/missions — accessible à tous les membres validés (filtré selon rôle, confidentialité & missions libres)
  if (!parts[2] && request.method === "GET") {
    const user = await getSessionUser(env, request);
    if (!user) return json({ error: "Non connecté" }, 401);
    const { permissions, isSuper } = await getUserPermissions(env, user.discord_id);

    const canViewAll =
      isSuper ||
      permissions.has("missions.view") ||
      permissions.has("missions.manage");
    const canConfidential = isSuper || permissions.has("missions.confidential");
    const canViewPoints =
      isSuper || permissions.has("points.view") || permissions.has("points.edit");

    // Skyborn(s) liés au compte Discord connecté
    const myCitizensRes = await env.DB.prepare(
      "SELECT id FROM citizens WHERE discord_id = ?",
    )
      .bind(user.discord_id)
      .all<{ id: string }>();
    const myCitizenIds = new Set((myCitizensRes.results ?? []).map((c) => c.id));

    const [ranks, missionsRes, assignRes, stepsRes, stepAssignRes] = await Promise.all([
      loadRanks(env),
      env.DB.prepare(
        `SELECT id, title, description, points_reward, money_reward, min_rank,
                max_participants, is_custom, is_free, is_confidential, status, due_at,
                created_by, created_at, completed_at, points_credited
           FROM missions
          ORDER BY
            CASE status
              WHEN 'in_progress' THEN 0
              WHEN 'open' THEN 1
              WHEN 'completed' THEN 2
              ELSE 3
            END,
            created_at DESC`,
      ).all<{
        id: string;
        title: string;
        description: string | null;
        points_reward: number;
        money_reward: number;
        min_rank: string;
        max_participants: number | null;
        is_custom: number;
        is_free: number;
        is_confidential: number;
        status: string;
        due_at: number | null;
        created_by: string;
        created_at: number;
        completed_at: number | null;
        points_credited: number;
      }>(),
      env.DB.prepare(
        `SELECT ma.mission_id, c.id AS citizen_id, c.name, c.rank_id
           FROM mission_assignments ma
           JOIN citizens c ON c.id = ma.citizen_id
          ORDER BY c.name COLLATE NOCASE`,
      ).all<{
        mission_id: string;
        citizen_id: string;
        name: string;
        rank_id: string | null;
      }>(),
      env.DB.prepare(
        `SELECT id, mission_id, position, title, is_done
           FROM mission_steps
          ORDER BY position ASC, created_at ASC`,
      ).all<{
        id: string;
        mission_id: string;
        position: number;
        title: string;
        is_done: number;
      }>(),
      env.DB.prepare(
        `SELECT msa.step_id, c.id AS citizen_id, c.name, c.rank_id
           FROM mission_step_assignees msa
           JOIN citizens c ON c.id = msa.citizen_id
          ORDER BY c.name COLLATE NOCASE`,
      ).all<{
        step_id: string;
        citizen_id: string;
        name: string;
        rank_id: string | null;
      }>(),
    ]);

    const assigneesByMission: Record<
      string,
      Array<{ id: string; name: string; rank_id: string }>
    > = {};
    for (const a of assignRes.results ?? []) {
      (assigneesByMission[a.mission_id] ??= []).push({
        id: a.citizen_id,
        name: a.name,
        rank_id: normalizeRankId(ranks, a.rank_id),
      });
    }

    const assigneesByStep: Record<
      string,
      Array<{ id: string; name: string; rank_id: string }>
    > = {};
    for (const sa of stepAssignRes.results ?? []) {
      (assigneesByStep[sa.step_id] ??= []).push({
        id: sa.citizen_id,
        name: sa.name,
        rank_id: normalizeRankId(ranks, sa.rank_id),
      });
    }

    const stepsByMission: Record<
      string,
      Array<{
        id: string;
        position: number;
        title: string;
        is_done: boolean;
        assignees: Array<{ id: string; name: string; rank_id: string }>;
      }>
    > = {};
    for (const s of stepsRes.results ?? []) {
      (stepsByMission[s.mission_id] ??= []).push({
        id: s.id,
        position: s.position,
        title: s.title,
        is_done: s.is_done === 1,
        assignees: assigneesByStep[s.id] ?? [],
      });
    }

    const visible = (missionsRes.results ?? []).filter((m) => {
      const assignees = assigneesByMission[m.id] ?? [];
      const isAssignedToMe = assignees.some((a) => myCitizenIds.has(a.id));

      if (canViewAll) {
        if (m.is_confidential === 1 && !canConfidential && !isAssignedToMe) {
          return false;
        }
        return true;
      }

      // Membre classique : voit ses propres missions + les missions libres actives (non confidentielles)
      if (isAssignedToMe) return true;
      if (
        m.is_free === 1 &&
        m.is_confidential === 0 &&
        (m.status === "open" || m.status === "in_progress")
      ) {
        return true;
      }
      return false;
    });

    return json(
      visible.map((m) => {
        const assignees = assigneesByMission[m.id] ?? [];
        return {
          ...m,
          min_rank: normalizeRankId(ranks, m.min_rank),
          max_participants: m.max_participants ?? null,
          is_custom: m.is_custom === 1,
          is_free: m.is_free === 1,
          is_confidential: m.is_confidential === 1,
          points_credited: m.points_credited === 1,
          points_reward: canViewPoints ? m.points_reward : null,
          is_joined: assignees.some((a) => myCitizenIds.has(a.id)),
          assignees,
          steps: stepsByMission[m.id] ?? [],
        };
      }),
    );
  }

  // POST /api/missions — créer une mission (Haut Conseil)
  if (!parts[2] && request.method === "POST") {
    const guard = await requirePermission(env, request, "missions.manage");
    if (guard instanceof Response) return guard;
    const body = await readJsonBody(request);
    const title = str(body.title);
    if (!title) return json({ error: "Titre de mission manquant" }, 400);

    const isConfidential = body.is_confidential ? 1 : 0;
    const canConfidential =
      guard.isSuper || guard.permissions.has("missions.confidential");
    if (isConfidential === 1 && !canConfidential) {
      return json(
        { error: "Permission insuffisante pour créer une mission confidentielle." },
        403,
      );
    }

    const ranks = await loadRanks(env);
    const statusRaw = str(body.status) ?? "open";
    const status = VALID_MISSION_STATUSES.has(statusRaw) ? statusRaw : "open";
    const pointsReward = Math.max(0, num(body.points_reward) ?? 0);
    const moneyReward = Math.max(0, num(body.money_reward) ?? 0);
    const minRank = normalizeRankId(ranks, body.min_rank);
    const maxParticipants = parseMaxParticipants(body.max_participants);
    const isCustom = body.is_custom ? 1 : 0;
    const isFree = body.is_free && isConfidential === 0 ? 1 : 0;
    const dueAt = num(body.due_at);
    const id = crypto.randomUUID();
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO missions
         (id, title, description, points_reward, money_reward, min_rank, max_participants,
          is_custom, is_free, is_confidential, status, due_at, created_by, created_at, completed_at, points_credited)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    )
      .bind(
        id,
        title,
        str(body.description),
        pointsReward,
        moneyReward,
        minRank,
        maxParticipants,
        isCustom,
        isFree,
        isConfidential,
        status,
        dueAt,
        guard.user.discord_id,
        now,
        status === "completed" ? now : null,
      )
      .run();

    const assigneeIds = Array.isArray(body.assignee_ids)
      ? (body.assignee_ids as unknown[]).filter(
          (x): x is string => typeof x === "string" && x.trim().length > 0,
        )
      : [];
    for (const cid of assigneeIds) {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO mission_assignments (mission_id, citizen_id, assigned_at) VALUES (?, ?, ?)",
      )
        .bind(id, cid, now)
        .run();
    }

    if (Array.isArray(body.steps)) {
      await replaceMissionSteps(env, id, body.steps, now);
    }

    if (status === "completed") {
      await creditMissionPoints(env, id, title, pointsReward, guard.user);
      await env.DB.prepare("UPDATE missions SET points_credited = 1 WHERE id = ?")
        .bind(id)
        .run();
    }

    // Notification Discord automatique pour les missions libres publiées
    let discordNotified = false;
    if (
      isFree === 1 &&
      isConfidential === 0 &&
      (status === "open" || status === "in_progress")
    ) {
      const minRankName = ranks.find((r) => r.id === minRank)?.name ?? "Citoyen";
      discordNotified = await sendFreeMissionDiscordWebhook(
        env,
        {
          title,
          description: str(body.description),
          min_rank_name: minRankName,
          money_reward: moneyReward,
          max_participants: maxParticipants,
          due_at: dueAt,
        },
        new URL(request.url).origin,
      );
    }

    await logAction(
      env,
      guard.user,
      "missions",
      isFree === 1 ? "Mission libre publiée" : "Mission créée",
      title,
    );
    return json({ id, discord_notified: discordNotified });
  }

  // PATCH /api/missions/:id — éditer / changer le statut (Haut Conseil)
  if (parts[2] && !parts[3] && request.method === "PATCH") {
    const guard = await requirePermission(env, request, "missions.manage");
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);

    const existing = await env.DB.prepare(
      `SELECT id, title, description, points_reward, money_reward, min_rank, max_participants,
              is_custom, is_free, is_confidential, status, due_at, completed_at, points_credited
         FROM missions
        WHERE id = ?`,
    )
      .bind(id)
      .first<{
        id: string;
        title: string;
        description: string | null;
        points_reward: number;
        money_reward: number;
        min_rank: string;
        max_participants: number | null;
        is_custom: number;
        is_free: number;
        is_confidential: number;
        status: string;
        due_at: number | null;
        completed_at: number | null;
        points_credited: number;
      }>();
    if (!existing) return json({ error: "Mission inconnue" }, 404);

    const canConfidential =
      guard.isSuper || guard.permissions.has("missions.confidential");
    const body = await readJsonBody(request);

    const nextConfidential =
      body.is_confidential !== undefined
        ? body.is_confidential
          ? 1
          : 0
        : existing.is_confidential;

    if ((existing.is_confidential === 1 || nextConfidential === 1) && !canConfidential) {
      return json(
        { error: "Accès refusé aux missions confidentielles." },
        403,
      );
    }

    const nextTitle = str(body.title) ?? existing.title;
    const nextDescription =
      body.description !== undefined ? str(body.description) : existing.description;
    const nextPoints =
      body.points_reward !== undefined
        ? Math.max(0, num(body.points_reward) ?? 0)
        : existing.points_reward;
    const nextMoney =
      body.money_reward !== undefined
        ? Math.max(0, num(body.money_reward) ?? 0)
        : existing.money_reward;
    const ranks = await loadRanks(env);
    const nextMinRank =
      body.min_rank !== undefined
        ? normalizeRankId(ranks, body.min_rank)
        : existing.min_rank;
    const nextMaxParticipants =
      body.max_participants !== undefined
        ? parseMaxParticipants(body.max_participants)
        : existing.max_participants;
    const nextCustom =
      body.is_custom !== undefined ? (body.is_custom ? 1 : 0) : existing.is_custom;
    const nextFree =
      nextConfidential === 1
        ? 0
        : body.is_free !== undefined
          ? body.is_free
            ? 1
            : 0
          : existing.is_free;
    const nextDue =
      body.due_at !== undefined ? num(body.due_at) : existing.due_at;
    const rawStatus = str(body.status);
    const nextStatus =
      rawStatus && VALID_MISSION_STATUSES.has(rawStatus)
        ? rawStatus
        : existing.status;

    const now = Date.now();
    const nextCompletedAt =
      nextStatus === "completed"
        ? existing.completed_at ?? now
        : existing.completed_at;

    await env.DB.prepare(
      `UPDATE missions
          SET title            = ?,
              description      = ?,
              points_reward    = ?,
              money_reward     = ?,
              min_rank         = ?,
              max_participants = ?,
              is_custom        = ?,
              is_free          = ?,
              is_confidential  = ?,
              status           = ?,
              due_at           = ?,
              completed_at     = ?
        WHERE id = ?`,
    )
      .bind(
        nextTitle,
        nextDescription,
        nextPoints,
        nextMoney,
        nextMinRank,
        nextMaxParticipants,
        nextCustom,
        nextFree,
        nextConfidential,
        nextStatus,
        nextDue,
        nextCompletedAt,
        id,
      )
      .run();

    if (Array.isArray(body.assignee_ids)) {
      await env.DB.prepare("DELETE FROM mission_assignments WHERE mission_id = ?")
        .bind(id)
        .run();
      const assigneeIds = (body.assignee_ids as unknown[]).filter(
        (x): x is string => typeof x === "string" && x.trim().length > 0,
      );
      for (const cid of assigneeIds) {
        await env.DB.prepare(
          "INSERT OR IGNORE INTO mission_assignments (mission_id, citizen_id, assigned_at) VALUES (?, ?, ?)",
        )
          .bind(id, cid, now)
          .run();
      }
      if (!Array.isArray(body.steps)) {
        if (assigneeIds.length === 0) {
          await env.DB.prepare(
            `DELETE FROM mission_step_assignees
              WHERE step_id IN (SELECT id FROM mission_steps WHERE mission_id = ?)`,
          )
            .bind(id)
            .run();
        } else {
          const placeholders = assigneeIds.map(() => "?").join(", ");
          await env.DB.prepare(
            `DELETE FROM mission_step_assignees
              WHERE step_id IN (SELECT id FROM mission_steps WHERE mission_id = ?)
                AND citizen_id NOT IN (${placeholders})`,
          )
            .bind(id, ...assigneeIds)
            .run();
        }
      }
    }

    if (Array.isArray(body.steps)) {
      await replaceMissionSteps(env, id, body.steps, now);
    }

    // Crédit automatique des points à la première validation "completed"
    let credited = false;
    if (nextStatus === "completed" && existing.points_credited === 0) {
      await creditMissionPoints(env, id, nextTitle, nextPoints, guard.user);
      await env.DB.prepare("UPDATE missions SET points_credited = 1 WHERE id = ?")
        .bind(id)
        .run();
      credited = true;
    }

    if (credited) {
      await logAction(env, guard.user, "missions", "Mission terminée & créditée", nextTitle);
    } else if (nextStatus !== existing.status) {
      await logAction(env, guard.user, "missions", `Mission → ${nextStatus}`, nextTitle);
    }
    return json({ ok: true, credited });
  }

  // DELETE /api/missions/:id
  if (parts[2] && request.method === "DELETE") {
    const guard = await requirePermission(env, request, "missions.manage");
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      "SELECT id, is_confidential FROM missions WHERE id = ?",
    )
      .bind(id)
      .first<{ id: string; is_confidential: number }>();
    if (!existing) return json({ error: "Mission inconnue" }, 404);
    const canConfidential =
      guard.isSuper || guard.permissions.has("missions.confidential");
    if (existing.is_confidential === 1 && !canConfidential) {
      return json({ error: "Accès refusé aux missions confidentielles." }, 403);
    }
    await env.DB.prepare(
      `DELETE FROM mission_step_assignees
        WHERE step_id IN (SELECT id FROM mission_steps WHERE mission_id = ?)`,
    )
      .bind(id)
      .run();
    await env.DB.prepare("DELETE FROM mission_steps WHERE mission_id = ?")
      .bind(id)
      .run();
    await env.DB.prepare("DELETE FROM mission_assignments WHERE mission_id = ?")
      .bind(id)
      .run();
    await env.DB.prepare("DELETE FROM missions WHERE id = ?").bind(id).run();
    await logAction(env, guard.user, "missions", "Mission supprimée", id);
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   RAPPORTS DES NÉBULEUSES (milice)
   ========================================================= */

const VALID_REPORT_CATEGORIES = new Set(["mission", "incident", "situation"]);
const VALID_REPORT_SEVERITIES = new Set(["low", "normal", "high", "critical"]);
const VALID_REPORT_STATUSES = new Set(["open", "reviewed", "closed"]);

async function handleReports(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // GET /api/reports
  if (!parts[2] && request.method === "GET") {
    const guard = await requirePermissionAny(env, request, [
      "reports.view",
      "reports.create",
      "reports.manage",
    ]);
    if (guard instanceof Response) return guard;

    const canConfidential =
      guard.isSuper || guard.permissions.has("reports.confidential");

    const rows = await env.DB.prepare(
      `SELECT r.id, r.category, r.severity, r.status, r.title, r.location,
              r.occurred_at, r.content, r.mission_id, r.is_confidential,
              r.author_id, COALESCE(author.name, r.author_name) AS author_name,
              r.created_at, r.updated_at,
              m.title AS mission_title
         FROM reports r
         LEFT JOIN missions m ON m.id = r.mission_id
         LEFT JOIN citizens author ON author.discord_id = r.author_id
        ORDER BY
          CASE r.status WHEN 'open' THEN 0 WHEN 'reviewed' THEN 1 ELSE 2 END,
          r.occurred_at DESC,
          r.created_at DESC`,
    ).all<{
      id: string;
      category: string;
      severity: string;
      status: string;
      title: string;
      location: string | null;
      occurred_at: number;
      content: string;
      mission_id: string | null;
      is_confidential: number;
      author_id: string;
      author_name: string | null;
      created_at: number;
      updated_at: number;
      mission_title: string | null;
    }>();

    const visible = (rows.results ?? []).filter((r) => {
      if (r.is_confidential === 1 && !canConfidential && r.author_id !== guard.user.discord_id) {
        return false;
      }
      return true;
    });

    return json(
      visible.map((r) => ({
        ...r,
        is_confidential: r.is_confidential === 1,
      })),
    );
  }

  // POST /api/reports
  if (!parts[2] && request.method === "POST") {
    const guard = await requirePermissionAny(env, request, [
      "reports.create",
      "reports.manage",
    ]);
    if (guard instanceof Response) return guard;

    const body = await readJsonBody(request);
    const title = str(body.title);
    const content = str(body.content);
    if (!title) return json({ error: "Titre du rapport manquant" }, 400);
    if (!content) return json({ error: "Contenu du rapport manquant" }, 400);

    const isConfidential = body.is_confidential ? 1 : 0;
    const canConfidential =
      guard.isSuper || guard.permissions.has("reports.confidential");
    if (isConfidential === 1 && !canConfidential) {
      return json(
        { error: "Permission insuffisante pour créer un rapport confidentiel." },
        403,
      );
    }

    const catRaw = str(body.category) ?? "situation";
    const category = VALID_REPORT_CATEGORIES.has(catRaw) ? catRaw : "situation";
    const sevRaw = str(body.severity) ?? "normal";
    const severity = VALID_REPORT_SEVERITIES.has(sevRaw) ? sevRaw : "normal";
    const occurredAt = num(body.occurred_at) ?? Date.now();
    const missionId = str(body.mission_id);
    const id = crypto.randomUUID();
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO reports
         (id, category, severity, status, title, location, occurred_at, content,
          mission_id, is_confidential, author_id, author_name, created_at, updated_at)
       VALUES (?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        category,
        severity,
        title,
        str(body.location),
        occurredAt,
        content,
        missionId,
        isConfidential,
        guard.user.discord_id,
        guard.user.username,
        now,
        now,
      )
      .run();

    await logAction(
      env,
      guard.user,
      "reports",
      `Rapport rédigé (${category})`,
      title,
    );
    return json({ id });
  }

  // PATCH /api/reports/:id
  if (parts[2] && request.method === "PATCH") {
    const guard = await requirePermissionAny(env, request, [
      "reports.create",
      "reports.manage",
    ]);
    if (guard instanceof Response) return guard;

    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      `SELECT id, category, severity, status, title, location, occurred_at,
              content, mission_id, is_confidential, author_id
         FROM reports
        WHERE id = ?`,
    )
      .bind(id)
      .first<{
        id: string;
        category: string;
        severity: string;
        status: string;
        title: string;
        location: string | null;
        occurred_at: number;
        content: string;
        mission_id: string | null;
        is_confidential: number;
        author_id: string;
      }>();
    if (!existing) return json({ error: "Rapport inconnu" }, 404);

    const canManage = guard.isSuper || guard.permissions.has("reports.manage");
    const isAuthor = existing.author_id === guard.user.discord_id;
    if (!canManage && !isAuthor) {
      return json({ error: "Tu ne peux modifier que tes propres rapports." }, 403);
    }

    const canConfidential =
      guard.isSuper || guard.permissions.has("reports.confidential");
    const body = await readJsonBody(request);
    const nextConfidential =
      body.is_confidential !== undefined
        ? body.is_confidential
          ? 1
          : 0
        : existing.is_confidential;
    if (
      (existing.is_confidential === 1 || nextConfidential === 1) &&
      !canConfidential &&
      !isAuthor
    ) {
      return json({ error: "Accès refusé aux rapports confidentiels." }, 403);
    }

    const catRaw = str(body.category);
    const nextCategory =
      catRaw && VALID_REPORT_CATEGORIES.has(catRaw) ? catRaw : existing.category;
    const sevRaw = str(body.severity);
    const nextSeverity =
      sevRaw && VALID_REPORT_SEVERITIES.has(sevRaw) ? sevRaw : existing.severity;
    const stRaw = str(body.status);
    const nextStatus =
      stRaw && VALID_REPORT_STATUSES.has(stRaw) && canManage
        ? stRaw
        : existing.status;

    const nextTitle = str(body.title) ?? existing.title;
    const nextLocation =
      body.location !== undefined ? str(body.location) : existing.location;
    const nextOccurred =
      body.occurred_at !== undefined
        ? (num(body.occurred_at) ?? existing.occurred_at)
        : existing.occurred_at;
    const nextContent =
      body.content !== undefined
        ? (str(body.content) ?? existing.content)
        : existing.content;
    const nextMissionId =
      body.mission_id !== undefined ? str(body.mission_id) : existing.mission_id;

    await env.DB.prepare(
      `UPDATE reports
          SET category        = ?,
              severity        = ?,
              status          = ?,
              title           = ?,
              location        = ?,
              occurred_at     = ?,
              content         = ?,
              mission_id      = ?,
              is_confidential = ?,
              updated_at      = ?
        WHERE id = ?`,
    )
      .bind(
        nextCategory,
        nextSeverity,
        nextStatus,
        nextTitle,
        nextLocation,
        nextOccurred,
        nextContent,
        nextMissionId,
        nextConfidential,
        Date.now(),
        id,
      )
      .run();

    return json({ ok: true });
  }

  // DELETE /api/reports/:id
  if (parts[2] && request.method === "DELETE") {
    const guard = await requirePermissionAny(env, request, [
      "reports.create",
      "reports.manage",
    ]);
    if (guard instanceof Response) return guard;

    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      "SELECT id, author_id, is_confidential FROM reports WHERE id = ?",
    )
      .bind(id)
      .first<{ id: string; author_id: string; is_confidential: number }>();
    if (!existing) return json({ error: "Rapport inconnu" }, 404);

    const canManage = guard.isSuper || guard.permissions.has("reports.manage");
    const isAuthor = existing.author_id === guard.user.discord_id;
    if (!canManage && !isAuthor) {
      return json({ error: "Permission insuffisante." }, 403);
    }

    await env.DB.prepare("DELETE FROM reports WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   TOURS DE GARDE DES NÉBULEUSES
   ========================================================= */

const TIME_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

async function handleGuardShifts(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // GET /api/guard-shifts
  if (!parts[2] && request.method === "GET") {
    const guard = await requirePermissionAny(env, request, [
      "reports.view",
      "reports.create",
      "reports.manage",
    ]);
    if (guard instanceof Response) return guard;

    const rows = await env.DB.prepare(
      `SELECT gs.id, gs.citizen_id,
              COALESCE(c.name, gs.citizen_name) AS citizen_name,
              c.discord_id AS citizen_discord_id,
              gs.shift_date, gs.start_time, gs.end_time,
              gs.created_by, gs.created_at
         FROM guard_shifts gs
         LEFT JOIN citizens c ON c.id = gs.citizen_id
        ORDER BY gs.shift_date DESC, gs.start_time DESC, gs.created_at DESC`,
    ).all<{
      id: string;
      citizen_id: string;
      citizen_name: string | null;
      citizen_discord_id: string | null;
      shift_date: number;
      start_time: string;
      end_time: string;
      created_by: string;
      created_at: number;
    }>();

    return json(rows.results ?? []);
  }

  // POST /api/guard-shifts
  if (!parts[2] && request.method === "POST") {
    const guard = await requirePermissionAny(env, request, [
      "reports.create",
      "reports.manage",
    ]);
    if (guard instanceof Response) return guard;

    const body = await readJsonBody(request);
    const citizenId = str(body.citizen_id);
    const startTime = str(body.start_time);
    const endTime = str(body.end_time);
    const shiftDate = num(body.shift_date) ?? Date.now();

    if (!citizenId) return json({ error: "Nom requis" }, 400);
    if (!startTime || !TIME_HHMM_RE.test(startTime)) {
      return json({ error: "Heure de début invalide (format HH:MM)" }, 400);
    }
    if (!endTime || !TIME_HHMM_RE.test(endTime)) {
      return json({ error: "Heure de fin invalide (format HH:MM)" }, 400);
    }
    if (startTime === endTime) {
      return json(
        { error: "L'heure de fin doit être différente de l'heure de début." },
        400,
      );
    }

    const citizen = await env.DB.prepare(
      "SELECT id, name FROM citizens WHERE id = ?",
    )
      .bind(citizenId)
      .first<{ id: string; name: string }>();
    if (!citizen) return json({ error: "Membre introuvable" }, 404);

    const id = crypto.randomUUID();
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO guard_shifts
         (id, citizen_id, citizen_name, shift_date, start_time, end_time, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        citizen.id,
        citizen.name,
        shiftDate,
        startTime,
        endTime,
        guard.user.discord_id,
        now,
      )
      .run();

    await logAction(
      env,
      guard.user,
      "reports",
      "Tour de garde enregistré",
      `${citizen.name} (${startTime} – ${endTime})`,
    );
    return json({ id });
  }

  // DELETE /api/guard-shifts/:id
  if (parts[2] && request.method === "DELETE") {
    const guard = await requirePermissionAny(env, request, [
      "reports.create",
      "reports.manage",
    ]);
    if (guard instanceof Response) return guard;

    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      `SELECT gs.id, gs.created_by, COALESCE(c.name, gs.citizen_name) AS citizen_name,
              c.discord_id AS citizen_discord_id, gs.start_time, gs.end_time
         FROM guard_shifts gs
         LEFT JOIN citizens c ON c.id = gs.citizen_id
        WHERE gs.id = ?`,
    )
      .bind(id)
      .first<{
        id: string;
        created_by: string;
        citizen_name: string | null;
        citizen_discord_id: string | null;
        start_time: string;
        end_time: string;
      }>();
    if (!existing) return json({ error: "Tour de garde introuvable" }, 404);

    const canManage = guard.isSuper || guard.permissions.has("reports.manage");
    const isOwner =
      existing.created_by === guard.user.discord_id ||
      existing.citizen_discord_id === guard.user.discord_id;
    if (!canManage && !isOwner) {
      return json({ error: "Permission insuffisante." }, 403);
    }

    await env.DB.prepare("DELETE FROM guard_shifts WHERE id = ?").bind(id).run();
    await logAction(
      env,
      guard.user,
      "reports",
      "Tour de garde supprimé",
      `${existing.citizen_name ?? "Inconnu"} (${existing.start_time} – ${existing.end_time})`,
    );
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   RECHERCHE (Rapports du groupe de recherche)
   ========================================================= */

const VALID_RESEARCH_CATEGORIES = new Set(["decouverte", "experience", "analyse"]);

async function handleResearch(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // GET /api/research
  if (!parts[2] && request.method === "GET") {
    const guard = await requirePermissionAny(env, request, [
      "research.view",
      "research.create",
      "research.manage",
    ]);
    if (guard instanceof Response) return guard;

    const rows = await env.DB.prepare(
      `SELECT r.id, r.category, r.status, r.title, r.subject,
              r.occurred_at, r.content, r.author_id,
              COALESCE(author.name, r.author_name) AS author_name,
              r.created_at, r.updated_at
         FROM research_reports r
         LEFT JOIN citizens author ON author.discord_id = r.author_id
        ORDER BY
          CASE r.status WHEN 'open' THEN 0 WHEN 'reviewed' THEN 1 ELSE 2 END,
          r.occurred_at DESC,
          r.created_at DESC`,
    ).all();
    return json(rows.results ?? []);
  }

  // POST /api/research
  if (!parts[2] && request.method === "POST") {
    const guard = await requirePermissionAny(env, request, [
      "research.create",
      "research.manage",
    ]);
    if (guard instanceof Response) return guard;

    const body = await readJsonBody(request);
    const title = str(body.title);
    const content = str(body.content);
    if (!title) return json({ error: "Titre du rapport manquant" }, 400);
    if (!content) return json({ error: "Contenu du rapport manquant" }, 400);

    const catRaw = str(body.category) ?? "decouverte";
    const category = VALID_RESEARCH_CATEGORIES.has(catRaw) ? catRaw : "decouverte";
    const subject = str(body.subject);
    const occurredAt = num(body.occurred_at) ?? Date.now();
    const id = crypto.randomUUID();
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO research_reports
         (id, category, status, title, subject, occurred_at, content, author_id, author_name, created_at, updated_at)
       VALUES (?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        category,
        title,
        subject,
        occurredAt,
        content,
        guard.user.discord_id,
        guard.user.username,
        now,
        now,
      )
      .run();

    await logAction(env, guard.user, "research", "Rapport de recherche créé", title);
    return json({ id });
  }

  // PATCH /api/research/:id
  if (parts[2] && request.method === "PATCH") {
    const guard = await requirePermissionAny(env, request, [
      "research.create",
      "research.manage",
    ]);
    if (guard instanceof Response) return guard;

    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      `SELECT id, category, status, title, subject, occurred_at, content, author_id
         FROM research_reports WHERE id = ?`,
    )
      .bind(id)
      .first<{
        id: string;
        category: string;
        status: string;
        title: string;
        subject: string | null;
        occurred_at: number;
        content: string;
        author_id: string;
      }>();
    if (!existing) return json({ error: "Rapport de recherche inconnu" }, 404);

    const canManage = guard.isSuper || guard.permissions.has("research.manage");
    const isAuthor = existing.author_id === guard.user.discord_id;
    if (!canManage && !isAuthor) {
      return json({ error: "Permission insuffisante." }, 403);
    }

    const body = await readJsonBody(request);
    const catRaw = str(body.category);
    const nextCategory =
      catRaw && VALID_RESEARCH_CATEGORIES.has(catRaw) ? catRaw : existing.category;
    const stRaw = str(body.status);
    const nextStatus =
      stRaw && VALID_REPORT_STATUSES.has(stRaw) && canManage
        ? stRaw
        : existing.status;
    const nextTitle = str(body.title) ?? existing.title;
    const nextSubject =
      body.subject !== undefined ? str(body.subject) : existing.subject;
    const nextOccurred =
      body.occurred_at !== undefined
        ? (num(body.occurred_at) ?? existing.occurred_at)
        : existing.occurred_at;
    const nextContent =
      body.content !== undefined
        ? (str(body.content) ?? existing.content)
        : existing.content;

    await env.DB.prepare(
      `UPDATE research_reports
          SET category    = ?,
              status      = ?,
              title       = ?,
              subject     = ?,
              occurred_at = ?,
              content     = ?,
              updated_at  = ?
        WHERE id = ?`,
    )
      .bind(
        nextCategory,
        nextStatus,
        nextTitle,
        nextSubject,
        nextOccurred,
        nextContent,
        Date.now(),
        id,
      )
      .run();

    return json({ ok: true });
  }

  // DELETE /api/research/:id
  if (parts[2] && request.method === "DELETE") {
    const guard = await requirePermissionAny(env, request, [
      "research.create",
      "research.manage",
    ]);
    if (guard instanceof Response) return guard;

    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      "SELECT id, author_id FROM research_reports WHERE id = ?",
    )
      .bind(id)
      .first<{ id: string; author_id: string }>();
    if (!existing) return json({ error: "Rapport de recherche inconnu" }, 404);

    const canManage = guard.isSuper || guard.permissions.has("research.manage");
    const isAuthor = existing.author_id === guard.user.discord_id;
    if (!canManage && !isAuthor) {
      return json({ error: "Permission insuffisante." }, 403);
    }

    await env.DB.prepare("DELETE FROM research_reports WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   RENSEIGNEMENT (Rapports sous pseudonyme, lecture restreinte)
   ========================================================= */

const VALID_INTEL_CATEGORIES = new Set(["observation", "infiltration", "alerte"]);

async function handleIntel(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // GET /api/intel
  if (!parts[2] && request.method === "GET") {
    const guard = await requirePermissionAny(env, request, [
      "intel.create",
      "intel.view_all",
      "intel.manage",
    ]);
    if (guard instanceof Response) return guard;

    const canViewAll =
      guard.isSuper ||
      guard.permissions.has("intel.view_all") ||
      guard.permissions.has("intel.manage");

    const rows = canViewAll
      ? await env.DB.prepare(
          `SELECT id, category, severity, status, title, location,
                  occurred_at, content, pseudonym, author_id,
                  created_at, updated_at
             FROM intel_reports
            ORDER BY
              CASE status WHEN 'open' THEN 0 WHEN 'reviewed' THEN 1 ELSE 2 END,
              occurred_at DESC,
              created_at DESC`,
        ).all<{
          id: string;
          category: string;
          severity: string;
          status: string;
          title: string;
          location: string | null;
          occurred_at: number;
          content: string;
          pseudonym: string;
          author_id: string;
          created_at: number;
          updated_at: number;
        }>()
      : await env.DB.prepare(
          `SELECT id, category, severity, status, title, location,
                  occurred_at, content, pseudonym, author_id,
                  created_at, updated_at
             FROM intel_reports
            WHERE author_id = ?
            ORDER BY
              CASE status WHEN 'open' THEN 0 WHEN 'reviewed' THEN 1 ELSE 2 END,
              occurred_at DESC,
              created_at DESC`,
        )
          .bind(guard.user.discord_id)
          .all<{
            id: string;
            category: string;
            severity: string;
            status: string;
            title: string;
            location: string | null;
            occurred_at: number;
            content: string;
            pseudonym: string;
            author_id: string;
            created_at: number;
            updated_at: number;
          }>();

    // Ne jamais exposer author_id (anonymat des agents garanti)
    return json(
      (rows.results ?? []).map((r) => ({
        id: r.id,
        category: r.category,
        severity: r.severity,
        status: r.status,
        title: r.title,
        location: r.location,
        occurred_at: r.occurred_at,
        content: r.content,
        pseudonym: r.pseudonym,
        is_mine: r.author_id === guard.user.discord_id,
        created_at: r.created_at,
        updated_at: r.updated_at,
      })),
    );
  }

  // POST /api/intel
  if (!parts[2] && request.method === "POST") {
    const guard = await requirePermissionAny(env, request, [
      "intel.create",
      "intel.manage",
    ]);
    if (guard instanceof Response) return guard;

    const body = await readJsonBody(request);
    const title = str(body.title);
    const content = str(body.content);
    const pseudonym = str(body.pseudonym);
    if (!title) return json({ error: "Titre du rapport manquant" }, 400);
    if (!content) return json({ error: "Contenu du rapport manquant" }, 400);
    if (!pseudonym) return json({ error: "Pseudonyme / nom de code requis" }, 400);

    const catRaw = str(body.category) ?? "observation";
    const category = VALID_INTEL_CATEGORIES.has(catRaw) ? catRaw : "observation";
    const sevRaw = str(body.severity) ?? "normal";
    const severity = VALID_REPORT_SEVERITIES.has(sevRaw) ? sevRaw : "normal";
    const location = str(body.location);
    const occurredAt = num(body.occurred_at) ?? Date.now();
    const id = crypto.randomUUID();
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO intel_reports
         (id, category, severity, status, title, location, occurred_at, content, pseudonym, author_id, created_at, updated_at)
       VALUES (?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        category,
        severity,
        title,
        location,
        occurredAt,
        content,
        pseudonym,
        guard.user.discord_id,
        now,
        now,
      )
      .run();

    // Pas de log nominatif dans audit_logs pour préserver l'anonymat des agents
    return json({ id });
  }

  // PATCH /api/intel/:id
  if (parts[2] && request.method === "PATCH") {
    const guard = await requirePermissionAny(env, request, [
      "intel.create",
      "intel.manage",
    ]);
    if (guard instanceof Response) return guard;

    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      `SELECT id, category, severity, status, title, location, occurred_at, content, pseudonym, author_id
         FROM intel_reports WHERE id = ?`,
    )
      .bind(id)
      .first<{
        id: string;
        category: string;
        severity: string;
        status: string;
        title: string;
        location: string | null;
        occurred_at: number;
        content: string;
        pseudonym: string;
        author_id: string;
      }>();
    if (!existing) return json({ error: "Rapport de renseignement inconnu" }, 404);

    const canManage = guard.isSuper || guard.permissions.has("intel.manage");
    const isAuthor = existing.author_id === guard.user.discord_id;
    if (!canManage && !isAuthor) {
      return json({ error: "Permission insuffisante." }, 403);
    }

    const body = await readJsonBody(request);
    const catRaw = str(body.category);
    const nextCategory =
      catRaw && VALID_INTEL_CATEGORIES.has(catRaw) ? catRaw : existing.category;
    const sevRaw = str(body.severity);
    const nextSeverity =
      sevRaw && VALID_REPORT_SEVERITIES.has(sevRaw) ? sevRaw : existing.severity;
    const stRaw = str(body.status);
    const nextStatus =
      stRaw && VALID_REPORT_STATUSES.has(stRaw) && canManage
        ? stRaw
        : existing.status;
    const nextTitle = str(body.title) ?? existing.title;
    const nextLocation =
      body.location !== undefined ? str(body.location) : existing.location;
    const nextOccurred =
      body.occurred_at !== undefined
        ? (num(body.occurred_at) ?? existing.occurred_at)
        : existing.occurred_at;
    const nextContent =
      body.content !== undefined
        ? (str(body.content) ?? existing.content)
        : existing.content;
    const nextPseudonym = str(body.pseudonym) ?? existing.pseudonym;

    await env.DB.prepare(
      `UPDATE intel_reports
          SET category    = ?,
              severity    = ?,
              status      = ?,
              title       = ?,
              location    = ?,
              occurred_at = ?,
              content     = ?,
              pseudonym   = ?,
              updated_at  = ?
        WHERE id = ?`,
    )
      .bind(
        nextCategory,
        nextSeverity,
        nextStatus,
        nextTitle,
        nextLocation,
        nextOccurred,
        nextContent,
        nextPseudonym,
        Date.now(),
        id,
      )
      .run();

    return json({ ok: true });
  }

  // DELETE /api/intel/:id
  if (parts[2] && request.method === "DELETE") {
    const guard = await requirePermissionAny(env, request, [
      "intel.create",
      "intel.manage",
    ]);
    if (guard instanceof Response) return guard;

    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      "SELECT id, author_id FROM intel_reports WHERE id = ?",
    )
      .bind(id)
      .first<{ id: string; author_id: string }>();
    if (!existing) return json({ error: "Rapport de renseignement inconnu" }, 404);

    const canManage = guard.isSuper || guard.permissions.has("intel.manage");
    const isAuthor = existing.author_id === guard.user.discord_id;
    if (!canManage && !isAuthor) {
      return json({ error: "Permission insuffisante." }, 403);
    }

    await env.DB.prepare("DELETE FROM intel_reports WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   NOTES (Post-it Nation & Haut Conseil)
   ========================================================= */

const VALID_NOTE_SCOPES = new Set(["nation", "council"]);
const VALID_NOTE_COLORS = new Set([
  "amber",
  "sky",
  "emerald",
  "rose",
  "purple",
  "slate",
]);

async function handleNotes(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // GET /api/notes — retourne les notes Nation (pour tous) + Haut Conseil (si autorisé ou partagé individuellement)
  if (!parts[2] && request.method === "GET") {
    const user = await getSessionUser(env, request);
    if (!user) return json({ error: "Non connecté" }, 401);
    const { permissions, isSuper } = await getUserPermissions(env, user.discord_id);
    const canViewCouncil =
      isSuper ||
      permissions.has("notes.council.view") ||
      permissions.has("notes.council.edit");

    const [myCitizensRes, notesRes, sharesRes] = await Promise.all([
      env.DB.prepare("SELECT id FROM citizens WHERE discord_id = ?")
        .bind(user.discord_id)
        .all<{ id: string }>(),
      env.DB.prepare(
        `SELECT n.id, n.scope, n.title, n.content, n.color, n.pinned, n.pos_x, n.pos_y,
                n.created_by, COALESCE(c.name, n.created_by_name) AS created_by_name,
                n.created_at, n.updated_at
           FROM notes n
           LEFT JOIN citizens c ON c.discord_id = n.created_by
          ORDER BY n.pinned DESC, n.updated_at DESC`,
      ).all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT ns.note_id, c.id AS citizen_id, c.name
           FROM note_shares ns
           JOIN citizens c ON c.id = ns.citizen_id
          ORDER BY c.name COLLATE NOCASE`,
      ).all<{ note_id: string; citizen_id: string; name: string }>(),
    ]);

    const myCitizenIds = new Set((myCitizensRes.results ?? []).map((c) => c.id));
    const sharesByNote: Record<string, Array<{ id: string; name: string }>> = {};
    for (const s of sharesRes.results ?? []) {
      (sharesByNote[s.note_id] ??= []).push({ id: s.citizen_id, name: s.name });
    }

    const visible = (notesRes.results ?? []).filter((n) => {
      if (n.scope === "nation") return true;
      if (canViewCouncil) return true;
      const shared = sharesByNote[String(n.id)] ?? [];
      return shared.some((s) => myCitizenIds.has(s.id));
    });

    return json(
      visible.map((n) => ({
        ...n,
        pinned: n.pinned === 1,
        shared_with: sharesByNote[String(n.id)] ?? [],
      })),
    );
  }

  // POST /api/notes — créer un post-it
  if (!parts[2] && request.method === "POST") {
    const user = await getSessionUser(env, request);
    if (!user) return json({ error: "Non connecté" }, 401);
    const { permissions, isSuper } = await getUserPermissions(env, user.discord_id);

    const body = await readJsonBody(request);
    const scopeRaw = str(body.scope) ?? "nation";
    const scope = VALID_NOTE_SCOPES.has(scopeRaw) ? scopeRaw : "nation";

    if (scope === "council") {
      if (!isSuper && !permissions.has("notes.council.edit")) {
        return json({ error: "Permission insuffisante pour les notes du Haut Conseil." }, 403);
      }
    } else {
      if (!isSuper && !permissions.has("notes.nation.edit")) {
        return json({ error: "Permission insuffisante pour créer une note de la Nation." }, 403);
      }
    }

    const title = str(body.title);
    if (!title) return json({ error: "Titre manquant" }, 400);

    const colorRaw = str(body.color) ?? "amber";
    const color = VALID_NOTE_COLORS.has(colorRaw) ? colorRaw : "amber";
    const pinned = body.pinned ? 1 : 0;
    const posX =
      typeof body.pos_x === "number" && Number.isFinite(body.pos_x)
        ? body.pos_x
        : null;
    const posY =
      typeof body.pos_y === "number" && Number.isFinite(body.pos_y)
        ? body.pos_y
        : null;
    const id = crypto.randomUUID();
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO notes
         (id, scope, title, content, color, pinned, pos_x, pos_y, created_by, created_by_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        scope,
        title,
        str(body.content),
        color,
        pinned,
        posX,
        posY,
        user.discord_id,
        user.username,
        now,
        now,
      )
      .run();

    if (scope === "council" && Array.isArray(body.shared_citizen_ids)) {
      for (const cid of body.shared_citizen_ids as unknown[]) {
        if (typeof cid === "string" && cid.trim()) {
          await env.DB.prepare(
            "INSERT OR IGNORE INTO note_shares (note_id, citizen_id) VALUES (?, ?)",
          )
            .bind(id, cid.trim())
            .run();
        }
      }
    }

    await logAction(
      env,
      user,
      "notes",
      scope === "council" ? "Post-it Haut Conseil créé" : "Post-it Nation créé",
      title,
    );
    return json({ id });
  }

  // PATCH /api/notes/:id — modifier un post-it (ou basculer pinned)
  if (parts[2] && request.method === "PATCH") {
    const user = await getSessionUser(env, request);
    if (!user) return json({ error: "Non connecté" }, 401);
    const { permissions, isSuper } = await getUserPermissions(env, user.discord_id);

    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      `SELECT id, scope, title, content, color, pinned, pos_x, pos_y FROM notes WHERE id = ?`,
    )
      .bind(id)
      .first<{
        id: string;
        scope: string;
        title: string;
        content: string | null;
        color: string;
        pinned: number;
        pos_x: number | null;
        pos_y: number | null;
      }>();
    if (!existing) return json({ error: "Note inconnue" }, 404);

    const body = await readJsonBody(request);
    const nextScopeRaw = str(body.scope);
    const nextScope =
      nextScopeRaw && VALID_NOTE_SCOPES.has(nextScopeRaw)
        ? nextScopeRaw
        : existing.scope;

    const needsCouncil = existing.scope === "council" || nextScope === "council";
    const needsNation = existing.scope === "nation" || nextScope === "nation";
    if (needsCouncil && !isSuper && !permissions.has("notes.council.edit")) {
      return json({ error: "Permission insuffisante pour les notes du Haut Conseil." }, 403);
    }
    if (needsNation && !isSuper && !permissions.has("notes.nation.edit")) {
      return json({ error: "Permission insuffisante pour les notes de la Nation." }, 403);
    }

    const nextTitle = str(body.title) ?? existing.title;
    const nextContent =
      body.content !== undefined ? str(body.content) : existing.content;
    const colorRaw = str(body.color);
    const nextColor =
      colorRaw && VALID_NOTE_COLORS.has(colorRaw) ? colorRaw : existing.color;
    const nextPinned =
      body.pinned !== undefined ? (body.pinned ? 1 : 0) : existing.pinned;
    const nextPosX =
      body.pos_x !== undefined
        ? typeof body.pos_x === "number" && Number.isFinite(body.pos_x)
          ? body.pos_x
          : null
        : existing.pos_x;
    const nextPosY =
      body.pos_y !== undefined
        ? typeof body.pos_y === "number" && Number.isFinite(body.pos_y)
          ? body.pos_y
          : null
        : existing.pos_y;

    await env.DB.prepare(
      `UPDATE notes
          SET scope      = ?,
              title      = ?,
              content    = ?,
              color      = ?,
              pinned     = ?,
              pos_x      = ?,
              pos_y      = ?,
              updated_at = ?
        WHERE id = ?`,
    )
      .bind(
        nextScope,
        nextTitle,
        nextContent,
        nextColor,
        nextPinned,
        nextPosX,
        nextPosY,
        Date.now(),
        id,
      )
      .run();

    if (nextScope !== "council") {
      await env.DB.prepare("DELETE FROM note_shares WHERE note_id = ?")
        .bind(id)
        .run();
    } else if (Array.isArray(body.shared_citizen_ids)) {
      await env.DB.prepare("DELETE FROM note_shares WHERE note_id = ?")
        .bind(id)
        .run();
      for (const cid of body.shared_citizen_ids as unknown[]) {
        if (typeof cid === "string" && cid.trim()) {
          await env.DB.prepare(
            "INSERT OR IGNORE INTO note_shares (note_id, citizen_id) VALUES (?, ?)",
          )
            .bind(id, cid.trim())
            .run();
        }
      }
    }

    return json({ ok: true });
  }

  // DELETE /api/notes/:id — supprimer un post-it
  if (parts[2] && request.method === "DELETE") {
    const user = await getSessionUser(env, request);
    if (!user) return json({ error: "Non connecté" }, 401);
    const { permissions, isSuper } = await getUserPermissions(env, user.discord_id);

    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      "SELECT id, scope FROM notes WHERE id = ?",
    )
      .bind(id)
      .first<{ id: string; scope: string }>();
    if (!existing) return json({ error: "Note inconnue" }, 404);

    if (
      existing.scope === "council" &&
      !isSuper &&
      !permissions.has("notes.council.edit")
    ) {
      return json({ error: "Permission insuffisante." }, 403);
    }
    if (
      existing.scope === "nation" &&
      !isSuper &&
      !permissions.has("notes.nation.edit")
    ) {
      return json({ error: "Permission insuffisante." }, 403);
    }

    await env.DB.prepare("DELETE FROM note_shares WHERE note_id = ?")
      .bind(id)
      .run();
    await env.DB.prepare("DELETE FROM notes WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   DONS
   ========================================================= */

async function handleDonations(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // GET /api/donations
  if (!parts[2] && request.method === "GET") {
    const guard = await requirePermissionAny(env, request, [
      "donations.view",
      "donations.edit",
    ]);
    if (guard instanceof Response) return guard;
    const canSeeHidden = canSeeHiddenIntelRoles(guard.isSuper, guard.permissions);
    const hiddenRoles = canSeeHidden
      ? { ids: new Set<string>(), namesLower: new Set<string>() }
      : await getHiddenIntelRoleIds(env);
    const rows = await env.DB.prepare(
      `SELECT d.id, d.citizen_id, d.citizen_label, d.amount, d.occurred_at,
              d.description, d.created_by, d.created_at, d.in_vault,
              c.name AS citizen_name,
              COALESCE(
                (SELECT GROUP_CONCAT(r.name, ' · ')
                   FROM user_roles ur
                   JOIN roles r ON r.id = ur.role_id
                  WHERE ur.user_id = c.discord_id AND r.is_super = 0),
                c.title
              ) AS citizen_title
         FROM donations d
         LEFT JOIN citizens c ON c.id = d.citizen_id
        ORDER BY d.occurred_at DESC, d.created_at DESC`,
    ).all<{ citizen_title: string | null; [k: string]: unknown }>();
    return json(
      (rows.results ?? []).map((row) => ({
        ...row,
        citizen_title: stripHiddenRoleNames(
          row.citizen_title,
          hiddenRoles.namesLower,
        ),
      })),
    );
  }

  // POST /api/donations
  if (!parts[2] && request.method === "POST") {
    const guard = await requirePermission(env, request, "donations.edit");
    if (guard instanceof Response) return guard;
    const body = await readJsonBody(request);
    const amount = num(body.amount);
    if (amount === null || amount <= 0) {
      return json({ error: "Montant invalide" }, 400);
    }
    const citizenId = str(body.citizen_id);
    const citizenLabel = str(body.citizen_label);
    if (!citizenId && !citizenLabel) {
      return json({ error: "Donateur manquant" }, 400);
    }
    const occurred = num(body.occurred_at) ?? Date.now();
    const now = Date.now();
    const applyLateTaxes = body.apply_late_taxes !== false;

    let remainingAmount = Math.floor(amount);
    let taxesPaidTotal = 0;
    const paidWeeks: Array<{ week_key: string; amount: number }> = [];
    let citizenName: string | null = null;

    if (citizenId) {
      const citizenRow = await env.DB.prepare(
        "SELECT id, name, created_at, is_absent FROM citizens WHERE id = ?",
      )
        .bind(citizenId)
        .first<{
          id: string;
          name: string;
          created_at: number;
          is_absent: number;
        }>();
      if (citizenRow) {
        citizenName = citizenRow.name;
        if (applyLateTaxes) {
          const currentWeekKey = getCurrentWeekKey();
          const lateMap = await computeLateTaxesByCitizen(env, currentWeekKey, [
            citizenRow,
          ]);
          const lateWeeks = (lateMap[citizenRow.id] ?? [])
            .slice()
            .sort((a, b) => a.week_key.localeCompare(b.week_key));

          for (const lw of lateWeeks) {
            if (lw.amount <= 0) continue;
            if (remainingAmount < lw.amount) break;

            const existingPay = await env.DB.prepare(
              "SELECT note FROM tax_payments WHERE week_key = ? AND citizen_id = ?",
            )
              .bind(lw.week_key, citizenRow.id)
              .first<{ note: string | null }>();
            const baseNote = existingPay?.note?.trim();
            const nextNote = baseNote
              ? baseNote.includes("Payé via don")
                ? baseNote
                : `${baseNote} · Payé via don`
              : "Payé via don";

            await env.DB.prepare(
              `INSERT INTO tax_payments (week_key, citizen_id, status, amount, note, paid_at, updated_by, updated_at)
               VALUES (?, ?, 'paid', ?, ?, ?, ?, ?)
               ON CONFLICT(week_key, citizen_id) DO UPDATE SET
                 status     = 'paid',
                 amount     = excluded.amount,
                 note       = excluded.note,
                 paid_at    = excluded.paid_at,
                 updated_by = excluded.updated_by,
                 updated_at = excluded.updated_at`,
            )
              .bind(
                lw.week_key,
                citizenRow.id,
                lw.amount,
                nextNote,
                occurred,
                guard.user.discord_id,
                now,
              )
              .run();

            remainingAmount -= lw.amount;
            taxesPaidTotal += lw.amount;
            paidWeeks.push(lw);
          }

          if (paidWeeks.length > 0) {
            await logAction(
              env,
              guard.user,
              "economy",
              `Impôts en retard réglés via don (+${taxesPaidTotal} C)`,
              `${citizenRow.name} · ${paidWeeks.map((w) => w.week_key).join(", ")}`,
            );
          }
        }
      }
    }

    let id: string | null = null;
    if (remainingAmount > 0) {
      id = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO donations
           (id, citizen_id, citizen_label, amount, occurred_at, description, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          citizenId || null,
          citizenId ? null : citizenLabel,
          remainingAmount,
          occurred,
          str(body.description),
          guard.user.discord_id,
          now,
        )
        .run();
      await logAction(
        env,
        guard.user,
        "economy",
        `Don enregistré (+${remainingAmount})`,
        citizenName ?? citizenLabel ?? str(body.description) ?? undefined,
      );
    }

    return json({
      id,
      donation_amount: remainingAmount,
      taxes_paid_amount: taxesPaidTotal,
      paid_weeks: paidWeeks,
    });
  }

  // PATCH /api/donations/:id
  if (parts[2] && request.method === "PATCH") {
    const guard = await requirePermission(env, request, "donations.edit");
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      "SELECT id FROM donations WHERE id = ?",
    )
      .bind(id)
      .first();
    if (!existing) return json({ error: "Don inconnu" }, 404);
    const body = await readJsonBody(request);

    // Toggle rapide « mis dans le coffre » : si le body ne contient QUE in_vault,
    // on fait un UPDATE léger sans toucher au reste.
    if (
      Object.prototype.hasOwnProperty.call(body, "in_vault") &&
      Object.keys(body).length === 1
    ) {
      await env.DB.prepare(
        "UPDATE donations SET in_vault = ? WHERE id = ?",
      )
        .bind(body.in_vault ? 1 : 0, id)
        .run();
      return json({ ok: true });
    }

    const amount = num(body.amount);
    const occurred = num(body.occurred_at);
    const citizenId = str(body.citizen_id);
    const citizenLabel = str(body.citizen_label);
    const inVault = Object.prototype.hasOwnProperty.call(body, "in_vault")
      ? body.in_vault
        ? 1
        : 0
      : null;
    await env.DB.prepare(
      `UPDATE donations
          SET citizen_id    = ?,
              citizen_label = ?,
              amount        = COALESCE(?, amount),
              occurred_at   = COALESCE(?, occurred_at),
              description   = ?,
              in_vault      = COALESCE(?, in_vault)
        WHERE id = ?`,
    )
      .bind(
        citizenId || null,
        citizenId ? null : citizenLabel,
        amount !== null && amount > 0 ? amount : null,
        occurred,
        str(body.description),
        inVault,
        id,
      )
      .run();
    return json({ ok: true });
  }

  // DELETE /api/donations/:id
  if (parts[2] && request.method === "DELETE") {
    const guard = await requirePermission(env, request, "donations.edit");
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);
    await env.DB.prepare("DELETE FROM donations WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   GAINS (entrées hors dons de citoyens)
   ========================================================= */

async function handleGains(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // GET /api/gains
  if (!parts[2] && request.method === "GET") {
    const guard = await requirePermissionAny(env, request, [
      "gains.view",
      "gains.edit",
    ]);
    if (guard instanceof Response) return guard;
    const rows = await env.DB.prepare(
      `SELECT id, label, category, amount, occurred_at, description, created_by, created_at
         FROM gains
        ORDER BY occurred_at DESC, created_at DESC`,
    ).all();
    return json(rows.results ?? []);
  }

  // POST /api/gains
  if (!parts[2] && request.method === "POST") {
    const guard = await requirePermission(env, request, "gains.edit");
    if (guard instanceof Response) return guard;
    const body = await readJsonBody(request);
    const label = str(body.label);
    if (!label) return json({ error: "Intitulé manquant" }, 400);
    const amount = num(body.amount);
    if (amount === null || amount <= 0) {
      return json({ error: "Montant invalide" }, 400);
    }
    const occurred = num(body.occurred_at) ?? Date.now();
    const id = crypto.randomUUID();
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO gains
         (id, label, category, amount, occurred_at, description, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        label,
        str(body.category),
        amount,
        occurred,
        str(body.description),
        guard.user.discord_id,
        now,
      )
      .run();
    await logAction(env, guard.user, "economy", `Gain enregistré (+${amount})`, label);
    return json({ id });
  }

  // PATCH /api/gains/:id
  if (parts[2] && request.method === "PATCH") {
    const guard = await requirePermission(env, request, "gains.edit");
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      "SELECT id FROM gains WHERE id = ?",
    )
      .bind(id)
      .first();
    if (!existing) return json({ error: "Gain inconnu" }, 404);
    const body = await readJsonBody(request);
    const amount = num(body.amount);
    const occurred = num(body.occurred_at);
    await env.DB.prepare(
      `UPDATE gains
          SET label       = COALESCE(?, label),
              category    = ?,
              amount      = COALESCE(?, amount),
              occurred_at = COALESCE(?, occurred_at),
              description = ?
        WHERE id = ?`,
    )
      .bind(
        str(body.label) || null,
        str(body.category),
        amount !== null && amount > 0 ? amount : null,
        occurred,
        str(body.description),
        id,
      )
      .run();
    return json({ ok: true });
  }

  // DELETE /api/gains/:id
  if (parts[2] && request.method === "DELETE") {
    const guard = await requirePermission(env, request, "gains.edit");
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);
    await env.DB.prepare("DELETE FROM gains WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   DÉPENSES
   ========================================================= */

async function handleExpenses(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // GET /api/expenses
  if (!parts[2] && request.method === "GET") {
    const guard = await requirePermissionAny(env, request, [
      "expenses.view",
      "expenses.edit",
    ]);
    if (guard instanceof Response) return guard;
    const rows = await env.DB.prepare(
      `SELECT id, label, category, amount, occurred_at, description, created_by, created_at
         FROM expenses
        ORDER BY occurred_at DESC, created_at DESC`,
    ).all();
    return json(rows.results ?? []);
  }

  // POST /api/expenses
  if (!parts[2] && request.method === "POST") {
    const guard = await requirePermission(env, request, "expenses.edit");
    if (guard instanceof Response) return guard;
    const body = await readJsonBody(request);
    const label = str(body.label);
    if (!label) return json({ error: "Intitulé manquant" }, 400);
    const amount = num(body.amount);
    if (amount === null || amount <= 0) {
      return json({ error: "Montant invalide" }, 400);
    }
    const occurred = num(body.occurred_at) ?? Date.now();
    const id = crypto.randomUUID();
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO expenses
         (id, label, category, amount, occurred_at, description, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        label,
        str(body.category),
        amount,
        occurred,
        str(body.description),
        guard.user.discord_id,
        now,
      )
      .run();
    await logAction(env, guard.user, "economy", `Dépense enregistrée (-${amount})`, label);
    return json({ id });
  }

  // PATCH /api/expenses/:id
  if (parts[2] && request.method === "PATCH") {
    const guard = await requirePermission(env, request, "expenses.edit");
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);
    const existing = await env.DB.prepare(
      "SELECT id FROM expenses WHERE id = ?",
    )
      .bind(id)
      .first();
    if (!existing) return json({ error: "Dépense inconnue" }, 404);
    const body = await readJsonBody(request);
    const amount = num(body.amount);
    const occurred = num(body.occurred_at);
    await env.DB.prepare(
      `UPDATE expenses
          SET label       = COALESCE(?, label),
              category    = ?,
              amount      = COALESCE(?, amount),
              occurred_at = COALESCE(?, occurred_at),
              description = ?
        WHERE id = ?`,
    )
      .bind(
        str(body.label) || null,
        str(body.category),
        amount !== null && amount > 0 ? amount : null,
        occurred,
        str(body.description),
        id,
      )
      .run();
    return json({ ok: true });
  }

  // DELETE /api/expenses/:id
  if (parts[2] && request.method === "DELETE") {
    const guard = await requirePermission(env, request, "expenses.edit");
    if (guard instanceof Response) return guard;
    const id = decodeURIComponent(parts[2]);
    await env.DB.prepare("DELETE FROM expenses WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   IMPÔTS HEBDOMADAIRES PAR MEMBRE (TRÉSORERIE)
   ========================================================= */

const VALID_TAX_STATUSES = new Set(["unpaid", "paid", "exempt"]);

function getParisYmd(nowMs = Date.now()): { y: number; m: number; d: number; dow: number } {
  // Date locale Europe/Paris (évite les décalages minuit UTC vs heure française)
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(nowMs));
  const y = Number(parts.find((p) => p.type === "year")?.value ?? "2026");
  const m = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const d = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Dim, 1=Lun, ...
  return { y, m, d, dow };
}

function formatYmdUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function getCurrentWeekKey(nowMs = Date.now()): string {
  const { y, m, d, dow } = getParisYmd(nowMs);
  const diff = dow === 0 ? -6 : 1 - dow;
  return formatYmdUtc(new Date(Date.UTC(y, m - 1, d + diff)));
}

function getNextMondayWeekKey(nowMs = Date.now()): string {
  const { y, m, d, dow } = getParisYmd(nowMs);
  // Si dimanche (0) -> demain lundi (+1). Sinon -> lundi de la semaine suivante (8 - dow).
  const add = dow === 0 ? 1 : 8 - dow;
  return formatYmdUtc(new Date(Date.UTC(y, m - 1, d + add)));
}

async function getOrInitTaxLateStartWeek(env: Env): Promise<string> {
  const existing = await getSetting(env, "tax_late_start_week");
  if (isValidWeekKey(existing)) return existing;
  const nextMon = getNextMondayWeekKey();
  await setSetting(env, "tax_late_start_week", nextMon);
  return nextMon;
}

function isValidWeekKey(s: string | null): s is string {
  return Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s));
}

function weekEndTimestamp(weekKey: string): number {
  const [y, m, d] = weekKey.split("-").map(Number);
  return Date.UTC(y, m - 1, d + 7) - 1;
}

async function computeLateTaxesByCitizen(
  env: Env,
  currentWeekKey: string,
  citizens: Array<{ id: string; created_at: number; is_absent?: number | null }>,
  lateStartWeek?: string,
): Promise<Record<string, Array<{ week_key: string; amount: number }>>> {
  const minWeek = lateStartWeek ?? (await getOrInitTaxLateStartWeek(env));
  const [pastWeeksRes, pastPaymentsRes] = await Promise.all([
    env.DB.prepare(
      "SELECT week_key, default_amount FROM tax_weeks WHERE week_key < ? AND week_key >= ? ORDER BY week_key DESC",
    )
      .bind(currentWeekKey, minWeek)
      .all<{ week_key: string; default_amount: number }>(),
    env.DB.prepare(
      "SELECT week_key, citizen_id, status, amount FROM tax_payments WHERE week_key < ? AND week_key >= ?",
    )
      .bind(currentWeekKey, minWeek)
      .all<{
        week_key: string;
        citizen_id: string;
        status: string;
        amount: number;
      }>(),
  ]);

  const pastWeeks = pastWeeksRes.results ?? [];
  if (pastWeeks.length === 0) return {};

  const payMap = new Map<string, { status: string; amount: number }>();
  for (const p of pastPaymentsRes.results ?? []) {
    payMap.set(`${p.week_key}:${p.citizen_id}`, {
      status: p.status,
      amount: p.amount,
    });
  }

  const result: Record<string, Array<{ week_key: string; amount: number }>> = {};
  for (const tw of pastWeeks) {
    const endTs = weekEndTimestamp(tw.week_key);
    for (const c of citizens) {
      const p = payMap.get(`${tw.week_key}:${c.id}`);
      if (!p && c.created_at > endTs) continue;
      if (!p && (c.is_absent ?? 0) === 1) continue;
      if (!p || p.status === "unpaid") {
        const owed = p && p.amount > 0 ? p.amount : tw.default_amount;
        (result[c.id] ??= []).push({ week_key: tw.week_key, amount: owed });
      }
    }
  }
  return result;
}

async function handleTaxes(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  // GET /api/taxes/late/:citizenId — retards d'impôts d'un membre (utilisé aussi par les Dons)
  if (parts[2] === "late" && parts[3] && request.method === "GET") {
    const guard = await requirePermissionAny(env, request, [
      "donations.edit",
      "taxes.view",
      "taxes.edit",
    ]);
    if (guard instanceof Response) return guard;
    const citizenId = decodeURIComponent(parts[3]);
    const citizen = await env.DB.prepare(
      "SELECT id, created_at, is_absent FROM citizens WHERE id = ?",
    )
      .bind(citizenId)
      .first<{ id: string; created_at: number; is_absent: number }>();
    if (!citizen) {
      return json({ citizen_id: citizenId, late_weeks: [], late_total: 0 });
    }
    const currentWeekKey = getCurrentWeekKey();
    const lateMap = await computeLateTaxesByCitizen(env, currentWeekKey, [
      citizen,
    ]);
    const lateWeeks = (lateMap[citizen.id] ?? [])
      .filter((lw) => lw.amount > 0)
      .sort((a, b) => a.week_key.localeCompare(b.week_key));
    const lateTotal = lateWeeks.reduce((acc, lw) => acc + lw.amount, 0);
    return json({
      citizen_id: citizen.id,
      late_weeks: lateWeeks,
      late_total: lateTotal,
    });
  }

  // GET /api/taxes?week=YYYY-MM-DD
  if (!parts[2] && request.method === "GET") {
    const user = await getSessionUser(env, request);
    if (!user) return json({ error: "Non connecté" }, 401);
    const { permissions, isSuper } = await getUserPermissions(env, user.discord_id);
    if (!isSuper && !permissions.has("taxes.view") && !permissions.has("taxes.edit")) {
      return json({ error: "Accès refusé aux impôts." }, 403);
    }

    const url = new URL(request.url);
    const reqWeek = url.searchParams.get("week");
    const currentWeekKey = getCurrentWeekKey();
    const weekKey = isValidWeekKey(reqWeek) ? reqWeek : currentWeekKey;

    const [ranks, globalDefaultStr, lateStartWeek, weeksRes, citizensRes, weekPaymentsRes] =
      await Promise.all([
        loadRanks(env),
        getSetting(env, "tax_default_amount"),
        getOrInitTaxLateStartWeek(env),
        env.DB.prepare(
          "SELECT week_key, default_amount FROM tax_weeks ORDER BY week_key DESC",
        ).all<{ week_key: string; default_amount: number }>(),
        env.DB.prepare(
          `SELECT id, name, title, rank_id, is_absent, absence_note, created_at
             FROM citizens
            ORDER BY name COLLATE NOCASE`,
        ).all<{
          id: string;
          name: string;
          title: string | null;
          rank_id: string | null;
          is_absent: number;
          absence_note: string | null;
          created_at: number;
        }>(),
        env.DB.prepare(
          `SELECT citizen_id, status, amount, note, paid_at
             FROM tax_payments
            WHERE week_key = ?`,
        )
          .bind(weekKey)
          .all<{
            citizen_id: string;
            status: string;
            amount: number;
            note: string | null;
            paid_at: number | null;
          }>(),
      ]);

    const globalDefault = Math.max(0, Number(globalDefaultStr ?? "0") || 0);
    const trackedWeeks = weeksRes.results ?? [];
    const weekRow = trackedWeeks.find((w) => w.week_key === weekKey) ?? null;
    const weekDefaultAmount = weekRow ? weekRow.default_amount : globalDefault;

    const citizens = citizensRes.results ?? [];
    const payByCitizen = new Map(
      (weekPaymentsRes.results ?? []).map((p) => [p.citizen_id, p]),
    );
    const lateByCitizen = await computeLateTaxesByCitizen(
      env,
      currentWeekKey,
      citizens,
      lateStartWeek,
    );

    let paidCount = 0;
    let unpaidCount = 0;
    let exemptCount = 0;
    let paidAmount = 0;
    let expectedUnpaidAmount = 0;
    let lateCitizensCount = 0;
    let lateTotalAmount = 0;

    const rows = citizens.map((c) => {
      const p = payByCitizen.get(c.id);
      const status =
        p && VALID_TAX_STATUSES.has(p.status)
          ? (p.status as "unpaid" | "paid" | "exempt")
          : c.is_absent === 1
            ? "exempt"
            : "unpaid";
      const amount =
        status === "exempt"
          ? 0
          : p
            ? p.amount
            : weekDefaultAmount;
      if (status === "paid") {
        paidCount++;
        paidAmount += amount;
      } else if (status === "exempt") {
        exemptCount++;
      } else {
        unpaidCount++;
        expectedUnpaidAmount += amount;
      }

      const lateWeeks = lateByCitizen[c.id] ?? [];
      const lateTotal = lateWeeks.reduce((acc, lw) => acc + lw.amount, 0);
      if (lateWeeks.length > 0) {
        lateCitizensCount++;
        lateTotalAmount += lateTotal;
      }

      return {
        citizen_id: c.id,
        name: c.name,
        title: c.title,
        rank_id: normalizeRankId(ranks, c.rank_id),
        is_absent: c.is_absent === 1,
        absence_note: c.absence_note,
        status,
        amount,
        has_custom_amount: Boolean(p && status !== "exempt" && p.amount !== weekDefaultAmount),
        note: p?.note ?? null,
        paid_at: p?.paid_at ?? null,
        late_weeks: lateWeeks,
        late_total: lateTotal,
      };
    });

    return json({
      week_key: weekKey,
      current_week_key: currentWeekKey,
      late_start_week: lateStartWeek,
      is_past: weekKey < currentWeekKey && weekKey >= lateStartWeek,
      is_tracked: Boolean(weekRow),
      default_amount: weekDefaultAmount,
      global_default_amount: globalDefault,
      tracked_weeks: trackedWeeks,
      totals: {
        paid_count: paidCount,
        unpaid_count: unpaidCount,
        exempt_count: exemptCount,
        paid_amount: paidAmount,
        expected_unpaid_amount: expectedUnpaidAmount,
        late_citizens_count: lateCitizensCount,
        late_total_amount: lateTotalAmount,
      },
      rows,
    });
  }

  // PUT /api/taxes/settings — définir le montant par défaut (global + semaine affichée)
  if (parts[2] === "settings" && request.method === "PUT") {
    const guard = await requirePermission(env, request, "taxes.edit");
    if (guard instanceof Response) return guard;
    const body = await readJsonBody(request);
    const defaultAmount = Math.max(0, Math.floor(num(body.default_amount) ?? 0));
    const weekKey = isValidWeekKey(str(body.week_key))
      ? str(body.week_key)!
      : getCurrentWeekKey();
    const lateStartWeek = str(body.late_start_week);
    const now = Date.now();

    await setSetting(env, "tax_default_amount", String(defaultAmount));
    if (isValidWeekKey(lateStartWeek)) {
      await setSetting(env, "tax_late_start_week", lateStartWeek);
    }
    await env.DB.prepare(
      `INSERT INTO tax_weeks (week_key, default_amount, created_at)
       VALUES (?, ?, ?)
       ON CONFLICT(week_key) DO UPDATE SET default_amount = excluded.default_amount`,
    )
      .bind(weekKey, defaultAmount, now)
      .run();

    await logAction(
      env,
      guard.user,
      "economy",
      "Impôts — montant par défaut",
      `${defaultAmount} C (semaine du ${weekKey})`,
    );
    return json({ ok: true, default_amount: defaultAmount, week_key: weekKey });
  }

  // PUT /api/taxes/payment — mettre à jour le statut/montant/note d'un membre pour une semaine
  if (parts[2] === "payment" && request.method === "PUT") {
    const guard = await requirePermission(env, request, "taxes.edit");
    if (guard instanceof Response) return guard;
    const body = await readJsonBody(request);
    const weekKey = str(body.week_key);
    const citizenId = str(body.citizen_id);
    const status = str(body.status);
    if (!isValidWeekKey(weekKey)) return json({ error: "Semaine invalide" }, 400);
    if (!citizenId) return json({ error: "Skyborn manquant" }, 400);
    if (!status || !VALID_TAX_STATUSES.has(status)) {
      return json({ error: "Statut invalide" }, 400);
    }

    const [citizen, weekRow, globalDefaultStr, existing] = await Promise.all([
      env.DB.prepare("SELECT id, name FROM citizens WHERE id = ?")
        .bind(citizenId)
        .first<{ id: string; name: string }>(),
      env.DB.prepare("SELECT week_key, default_amount FROM tax_weeks WHERE week_key = ?")
        .bind(weekKey)
        .first<{ week_key: string; default_amount: number }>(),
      getSetting(env, "tax_default_amount"),
      env.DB.prepare(
        "SELECT status, amount, note, paid_at FROM tax_payments WHERE week_key = ? AND citizen_id = ?",
      )
        .bind(weekKey, citizenId)
        .first<{
          status: string;
          amount: number;
          note: string | null;
          paid_at: number | null;
        }>(),
    ]);
    if (!citizen) return json({ error: "Skyborn inconnu" }, 404);

    const now = Date.now();
    const globalDefault = Math.max(0, Number(globalDefaultStr ?? "0") || 0);
    const weekDefault = weekRow ? weekRow.default_amount : globalDefault;

    if (!weekRow) {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO tax_weeks (week_key, default_amount, created_at) VALUES (?, ?, ?)",
      )
        .bind(weekKey, weekDefault, now)
        .run();
    }

    const rawAmount = body.amount !== undefined ? num(body.amount) : null;
    const nextAmount =
      status === "exempt"
        ? 0
        : rawAmount !== null
          ? Math.max(0, Math.floor(rawAmount))
          : existing && existing.status !== "exempt"
            ? existing.amount
            : weekDefault;
    const nextNote =
      body.note !== undefined ? str(body.note) : existing?.note ?? null;
    const nextPaidAt =
      status === "paid" ? existing?.paid_at ?? now : null;

    await env.DB.prepare(
      `INSERT INTO tax_payments (week_key, citizen_id, status, amount, note, paid_at, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(week_key, citizen_id) DO UPDATE SET
         status     = excluded.status,
         amount     = excluded.amount,
         note       = excluded.note,
         paid_at    = excluded.paid_at,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`,
    )
      .bind(
        weekKey,
        citizenId,
        status,
        nextAmount,
        nextNote,
        nextPaidAt,
        guard.user.discord_id,
        now,
      )
      .run();

    if (status === "paid") {
      await logAction(
        env,
        guard.user,
        "economy",
        `Impôt payé (+${nextAmount} C)`,
        `${citizen.name} · semaine ${weekKey}`,
      );
    } else if (status === "exempt") {
      await logAction(
        env,
        guard.user,
        "economy",
        "Impôt exonéré",
        `${citizen.name} · semaine ${weekKey}`,
      );
    }
    return json({ ok: true });
  }

  // POST /api/taxes/exempt-absent — exonérer tous les membres absents encore en attente sur la semaine
  if (parts[2] === "exempt-absent" && request.method === "POST") {
    const guard = await requirePermission(env, request, "taxes.edit");
    if (guard instanceof Response) return guard;
    const body = await readJsonBody(request);
    const weekKey = isValidWeekKey(str(body.week_key))
      ? str(body.week_key)!
      : getCurrentWeekKey();
    const now = Date.now();

    const [weekRow, globalDefaultStr, absentsRes, existingRes] = await Promise.all([
      env.DB.prepare("SELECT week_key FROM tax_weeks WHERE week_key = ?")
        .bind(weekKey)
        .first<{ week_key: string }>(),
      getSetting(env, "tax_default_amount"),
      env.DB.prepare(
        "SELECT id, absence_note FROM citizens WHERE is_absent = 1",
      ).all<{ id: string; absence_note: string | null }>(),
      env.DB.prepare(
        "SELECT citizen_id, status FROM tax_payments WHERE week_key = ?",
      )
        .bind(weekKey)
        .all<{ citizen_id: string; status: string }>(),
    ]);

    if (!weekRow) {
      const globalDefault = Math.max(0, Number(globalDefaultStr ?? "0") || 0);
      await env.DB.prepare(
        "INSERT OR IGNORE INTO tax_weeks (week_key, default_amount, created_at) VALUES (?, ?, ?)",
      )
        .bind(weekKey, globalDefault, now)
        .run();
    }

    const statusByCitizen = new Map(
      (existingRes.results ?? []).map((p) => [p.citizen_id, p.status]),
    );
    let count = 0;
    for (const c of absentsRes.results ?? []) {
      const st = statusByCitizen.get(c.id);
      if (st === "paid" || st === "exempt") continue;
      await env.DB.prepare(
        `INSERT INTO tax_payments (week_key, citizen_id, status, amount, note, paid_at, updated_by, updated_at)
         VALUES (?, ?, 'exempt', 0, ?, NULL, ?, ?)
         ON CONFLICT(week_key, citizen_id) DO UPDATE SET
           status = 'exempt', amount = 0, note = excluded.note, paid_at = NULL,
           updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
      )
        .bind(weekKey, c.id, c.absence_note || "Absent", guard.user.discord_id, now)
        .run();
      count++;
    }

    if (count > 0) {
      await logAction(
        env,
        guard.user,
        "economy",
        `Absents exonérés d'impôt (${count})`,
        `Semaine ${weekKey}`,
      );
    }
    return json({ ok: true, count });
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   RÉSUMÉ (dashboard)
   ========================================================= */

async function handleSummary(
  request: Request,
  env: Env,
  _parts: string[],
): Promise<Response> {
  if (request.method !== "GET") return json({ error: "Route inconnue" }, 404);
  const user = await getSessionUser(env, request);
  if (!user) return json({ error: "Non connecté" }, 401);
  const { permissions, isSuper } = await getUserPermissions(env, user.discord_id);

  const canViewDon = isSuper || permissions.has("donations.view") || permissions.has("donations.edit");
  const canViewGain = isSuper || permissions.has("gains.view") || permissions.has("gains.edit");
  const canViewExp = isSuper || permissions.has("expenses.view") || permissions.has("expenses.edit");
  const canViewTax = isSuper || permissions.has("taxes.view") || permissions.has("taxes.edit");
  const canSeeBalance = canViewDon && canViewGain && canViewExp;
  const canViewCit =
    isSuper ||
    permissions.has("citizens.view") ||
    permissions.has("citizens.edit") ||
    permissions.has("points.view") ||
    permissions.has("points.edit");
  const canViewPoints =
    isSuper || permissions.has("points.view") || permissions.has("points.edit");
  const canManageMissions =
    isSuper ||
    permissions.has("missions.view") ||
    permissions.has("missions.manage");
  const canConfidential = isSuper || permissions.has("missions.confidential");

  const [donRow, gainRow, expRow, taxRow, citRow, myRolesRes, myCitizenRow] =
    await Promise.all([
      canViewDon
        ? env.DB.prepare(
            "SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total FROM donations",
          ).first<{ n: number; total: number }>()
        : Promise.resolve({ n: 0, total: 0 }),
      canViewGain
        ? env.DB.prepare(
            "SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total FROM gains",
          ).first<{ n: number; total: number }>()
        : Promise.resolve({ n: 0, total: 0 }),
      canViewExp
        ? env.DB.prepare(
            "SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total FROM expenses",
          ).first<{ n: number; total: number }>()
        : Promise.resolve({ n: 0, total: 0 }),
      canViewTax || canSeeBalance
        ? env.DB.prepare(
            "SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total FROM tax_payments WHERE status = 'paid'",
          ).first<{ n: number; total: number }>()
        : Promise.resolve({ n: 0, total: 0 }),
      canViewCit
        ? env.DB.prepare("SELECT COUNT(*) AS n FROM citizens").first<{ n: number }>()
        : Promise.resolve({ n: 0 }),
      env.DB.prepare(
        `SELECT r.id, r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = ? ORDER BY r.is_super DESC, r.name COLLATE NOCASE`,
      )
        .bind(user.discord_id)
        .all<{ id: string; name: string }>(),
      env.DB.prepare(
        "SELECT id, name, title, rank_id, points FROM citizens WHERE discord_id = ? LIMIT 1",
      )
        .bind(user.discord_id)
        .first<{
          id: string;
          name: string;
          title: string | null;
          rank_id: string | null;
          points: number | null;
        }>(),
    ]);

  const canSeeHidden = canSeeHiddenIntelRoles(isSuper, permissions);
  const hiddenRoles = canSeeHidden
    ? { ids: new Set<string>(), namesLower: new Set<string>() }
    : await getHiddenIntelRoleIds(env);
  const myRoles = (myRolesRes.results ?? [])
    .filter((r) => !hiddenRoles.ids.has(r.id))
    .map((r) => r.name);

  let myMissionsCompleted = 0;
  let myMissionsActive = 0;
  if (myCitizenRow) {
    const myStats = await env.DB.prepare(
      `SELECT
         SUM(CASE WHEN m.status = 'completed' THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN m.status IN ('open', 'in_progress') THEN 1 ELSE 0 END) AS active
       FROM mission_assignments ma
       JOIN missions m ON m.id = ma.mission_id
      WHERE ma.citizen_id = ?`,
    )
      .bind(myCitizenRow.id)
      .first<{ completed: number | null; active: number | null }>();
    myMissionsCompleted = myStats?.completed ?? 0;
    myMissionsActive = myStats?.active ?? 0;
  }

  let missionsSummary: {
    open: number;
    in_progress: number;
    completed: number;
    my_active: number;
  } = { open: 0, in_progress: 0, completed: 0, my_active: myMissionsActive };

  if (canManageMissions) {
    const cond = canConfidential ? "" : "WHERE is_confidential = 0";
    const mStats = await env.DB.prepare(
      `SELECT
         SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_n,
         SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_n,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_n
       FROM missions ${cond}`,
    ).first<{
      open_n: number | null;
      in_progress_n: number | null;
      completed_n: number | null;
    }>();
    missionsSummary = {
      open: mStats?.open_n ?? 0,
      in_progress: mStats?.in_progress_n ?? 0,
      completed: mStats?.completed_n ?? 0,
      my_active: myMissionsActive,
    };
  }

  const ranks = await loadRanks(env);
  let rankAlerts: { eligible: number; demote: number } | null = null;
  if (canViewPoints) {
    const allC = await env.DB.prepare(
      "SELECT rank_id, points FROM citizens",
    ).all<{ rank_id: string | null; points: number | null }>();
    let eligible = 0;
    let demote = 0;
    for (const c of allC.results ?? []) {
      const st = computeRankStatus(
        ranks,
        normalizeRankId(ranks, c.rank_id),
        c.points ?? 0,
      );
      if (st === "eligible") eligible++;
      else if (st === "demote") demote++;
    }
    rankAlerts = { eligible, demote };
  }

  const myRankId = myCitizenRow
    ? normalizeRankId(ranks, myCitizenRow.rank_id)
    : null;
  const myPts = myCitizenRow?.points ?? 0;

  let lateTaxCitizens = 0;
  if (canViewTax) {
    const allCitizens = await env.DB.prepare(
      "SELECT id, created_at, is_absent FROM citizens",
    ).all<{ id: string; created_at: number; is_absent: number | null }>();
    const lateMap = await computeLateTaxesByCitizen(
      env,
      getCurrentWeekKey(),
      allCitizens.results ?? [],
    );
    lateTaxCitizens = Object.keys(lateMap).length;
  }

  // Solde = (dons + gains + impôts payés) - dépenses, calculé si le user voit les postes principaux
  return json({
    donations: canViewDon ? donRow : null,
    gains: canViewGain ? gainRow : null,
    expenses: canViewExp ? expRow : null,
    taxes: canViewTax
      ? {
          n: taxRow?.n ?? 0,
          total: taxRow?.total ?? 0,
          late_citizens: lateTaxCitizens,
        }
      : null,
    citizens: canViewCit ? citRow : null,
    balance: canSeeBalance
      ? (donRow?.total ?? 0) +
        (gainRow?.total ?? 0) +
        (taxRow?.total ?? 0) -
        (expRow?.total ?? 0)
      : null,
    missions: missionsSummary,
    rankAlerts,
    myProfile: {
      roles: myRoles,
      citizen: myCitizenRow
        ? {
            id: myCitizenRow.id,
            name: myCitizenRow.name,
            title: myCitizenRow.title,
            rank_id: myRankId!,
            missions_completed: myMissionsCompleted,
            points: canViewPoints ? myPts : null,
            rank_status: canViewPoints
              ? computeRankStatus(ranks, myRankId!, myPts)
              : null,
          }
        : null,
    },
  });
}

/* =========================================================
   STATS (classements)
   ========================================================= */

async function handleStats(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  if (request.method !== "GET") return json({ error: "Route inconnue" }, 404);

  // GET /api/stats/top-donors
  if (parts[2] === "top-donors" && !parts[3]) {
    const guard = await requirePermissionAny(env, request, [
      "donations.view",
      "donations.edit",
    ]);
    if (guard instanceof Response) return guard;

    const url = new URL(request.url);
    const limit = Math.min(
      100,
      Math.max(1, parseInt(url.searchParams.get("limit") ?? "20", 10) || 20),
    );

    const rows = await env.DB.prepare(
      `SELECT
          d.citizen_id,
          COALESCE(c.name, d.citizen_label) AS display_name,
          COALESCE(
            (SELECT GROUP_CONCAT(r.name, ' · ')
               FROM user_roles ur
               JOIN roles r ON r.id = ur.role_id
              WHERE ur.user_id = c.discord_id AND r.is_super = 0),
            c.title
          ) AS title,
          d.citizen_label AS label,
          SUM(d.amount) AS total,
          COUNT(*) AS n,
          MAX(d.occurred_at) AS last_donation
        FROM donations d
        LEFT JOIN citizens c ON c.id = d.citizen_id
        WHERE d.citizen_id IS NOT NULL OR d.citizen_label IS NOT NULL
        GROUP BY COALESCE(d.citizen_id, 'label:' || COALESCE(d.citizen_label, ''))
        ORDER BY total DESC
        LIMIT ?`,
    )
      .bind(limit)
      .all<{
        citizen_id: string | null;
        display_name: string | null;
        title: string | null;
        label: string | null;
        total: number;
        n: number;
        last_donation: number;
      }>();

    const canSeeHidden = canSeeHiddenIntelRoles(guard.isSuper, guard.permissions);
    const hiddenRoles = canSeeHidden
      ? { ids: new Set<string>(), namesLower: new Set<string>() }
      : await getHiddenIntelRoleIds(env);

    return json(
      (rows.results ?? []).map((row) => ({
        ...row,
        title: stripHiddenRoleNames(row.title, hiddenRoles.namesLower),
      })),
    );
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   OPTIONS — menus déroulants (utilisateurs connectés, rôles)
   Lisible par quiconque peut éditer les citoyens.
   ========================================================= */

async function handleOptions(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  if (request.method !== "GET") return json({ error: "Route inconnue" }, 404);

  // GET /api/options/citizens — liste légère des Skyborns (pour listes déroulantes)
  if (parts[2] === "citizens" && !parts[3]) {
    const guard = await requirePermissionAny(env, request, [
      "reports.view",
      "reports.create",
      "reports.manage",
      "citizens.view",
      "citizens.edit",
      "manage_users",
    ]);
    if (guard instanceof Response) return guard;
    const rows = await env.DB.prepare(
      "SELECT id, name, title, discord_id FROM citizens ORDER BY name COLLATE NOCASE",
    ).all<{ id: string; name: string; title: string | null; discord_id: string | null }>();
    return json(rows.results ?? []);
  }

  // GET /api/options/users — utilisateurs Discord qui se sont connectés
  if (parts[2] === "users" && !parts[3]) {
    const guard = await requirePermissionAny(env, request, [
      "citizens.edit",
      "manage_users",
    ]);
    if (guard instanceof Response) return guard;
    const rows = await env.DB.prepare(
      "SELECT discord_id, username, avatar FROM users ORDER BY username COLLATE NOCASE",
    ).all<{ discord_id: string; username: string; avatar: string | null }>();
    return json(rows.results ?? []);
  }

  // GET /api/options/roles — rôles disponibles (hors Super Admin)
  if (parts[2] === "roles" && !parts[3]) {
    const guard = await requirePermissionAny(env, request, [
      "citizens.edit",
      "manage_users",
    ]);
    if (guard instanceof Response) return guard;
    const canSeeHidden = canSeeHiddenIntelRoles(guard.isSuper, guard.permissions);
    const hiddenRoles = canSeeHidden
      ? { ids: new Set<string>(), namesLower: new Set<string>() }
      : await getHiddenIntelRoleIds(env);
    const rows = await env.DB.prepare(
      "SELECT id, name FROM roles WHERE is_super = 0 ORDER BY name COLLATE NOCASE",
    ).all<{ id: string; name: string }>();
    return json(
      (rows.results ?? []).filter((r) => !hiddenRoles.ids.has(r.id)),
    );
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   ADMIN (rôles & utilisateurs)
   ========================================================= */

async function handleAdmin(
  request: Request,
  env: Env,
  parts: string[],
): Promise<Response> {
  const guard = await requirePermission(env, request, "manage_users");
  if (guard instanceof Response) return guard;
  const { user, isSuper } = guard;

  // --- Discord Webhooks ---
  if (parts[2] === "discord") {
    if (!parts[3] && request.method === "GET") {
      const [url, ping, annUrl, nebUrl, ritUrl] = await Promise.all([
        getSetting(env, "discord_webhook_missions"),
        getSetting(env, "discord_webhook_missions_ping"),
        getSetting(env, "discord_webhook_announcements"),
        getSetting(env, "discord_webhook_announcements_nebuleuse"),
        getSetting(env, "discord_webhook_announcements_rituel"),
      ]);
      return json({
        missions_configured: Boolean(url),
        missions_hint: url ? `…${url.slice(-10)}` : null,
        missions_ping: ping !== null ? ping : DEFAULT_MISSIONS_PING,
        announcements_configured: Boolean(annUrl),
        announcements_hint: annUrl ? `…${annUrl.slice(-10)}` : null,
        nebuleuse_configured: Boolean(nebUrl),
        nebuleuse_hint: nebUrl ? `…${nebUrl.slice(-10)}` : null,
        rituel_configured: Boolean(ritUrl),
        rituel_hint: ritUrl ? `…${ritUrl.slice(-10)}` : null,
      });
    }

    if (!parts[3] && request.method === "PUT") {
      const body = await readJsonBody(request);
      const webhookPairs: Array<[string, string]> = [
        ["missions_webhook_url", "discord_webhook_missions"],
        ["announcements_webhook_url", "discord_webhook_announcements"],
        ["nebuleuse_webhook_url", "discord_webhook_announcements_nebuleuse"],
        ["rituel_webhook_url", "discord_webhook_announcements_rituel"],
      ];
      for (const [field, settingKey] of webhookPairs) {
        if (body[field] !== undefined) {
          const raw = str(body[field]);
          if (
            raw &&
            !raw.startsWith("https://discord.com/api/webhooks/") &&
            !raw.startsWith("https://discordapp.com/api/webhooks/")
          ) {
            return json(
              {
                error:
                  "URL invalide — elle doit commencer par https://discord.com/api/webhooks/",
              },
              400,
            );
          }
          await setSetting(env, settingKey, raw);
        }
      }
      if (body.missions_ping !== undefined) {
        await setSetting(env, "discord_webhook_missions_ping", str(body.missions_ping));
      }
      return json({ ok: true });
    }

    if (parts[3] === "test" && request.method === "POST") {
      const body = await readJsonBody(request);
      const target = str(body.target) ?? "missions";
      const annMap: Record<string, "citoyen" | "nebuleuse" | "rituel"> = {
        announcements: "citoyen",
        nebuleuse: "nebuleuse",
        rituel: "rituel",
      };
      if (target in annMap) {
        const channel = annMap[target];
        const chLabel = ANNOUNCEMENT_CHANNELS[channel].label;
        const res = await sendAnnouncementDiscordWebhook(
          env,
          {
            channel,
            title: `Test du salon ${chLabel}`,
            content: `Le salon ${chLabel} est bien relié au Portail des Skyborns !`,
            color: "gold",
            pingRole: false,
            authorName: guard.user.username,
          },
          new URL(request.url).origin,
        );
        if (!res.ok) {
          return json({ error: res.error ?? "Échec de l'envoi." }, 400);
        }
        return json({ ok: true });
      }

      const ok = await sendFreeMissionDiscordWebhook(
        env,
        {
          title: "Test de connexion Discord",
          description:
            "Le salon des missions est bien relié au Portail des Skyborns ! Les prochaines missions libres seront publiées ici automatiquement.",
          min_rank_name: "Citoyen",
          money_reward: 0,
          due_at: null,
        },
        new URL(request.url).origin,
      );
      if (!ok) {
        return json(
          { error: "Échec de l'envoi — vérifie l'URL du webhook Discord." },
          400,
        );
      }
      return json({ ok: true });
    }
  }

  // --- Rôles ---
  if (parts[2] === "roles") {
    if (!parts[3] && request.method === "GET") {
      const canSeeHidden = canSeeHiddenIntelRoles(isSuper, guard.permissions);
      const hiddenRoles = canSeeHidden
        ? { ids: new Set<string>(), namesLower: new Set<string>() }
        : await getHiddenIntelRoleIds(env);
      const roles = await env.DB.prepare(
        "SELECT id, name, is_super FROM roles ORDER BY is_super DESC, name",
      ).all<{ id: string; name: string; is_super: number }>();
      const perms = await env.DB.prepare(
        "SELECT role_id, permission FROM role_permissions",
      ).all<{ role_id: string; permission: string }>();
      const permsByRole: Record<string, string[]> = {};
      for (const p of perms.results ?? []) {
        (permsByRole[p.role_id] ??= []).push(p.permission);
      }
      return json(
        (roles.results ?? [])
          .filter((r) => !hiddenRoles.ids.has(r.id))
          .map((r) => ({
            id: r.id,
            name: r.name,
            isSuper: r.is_super === 1,
            permissions: permsByRole[r.id] ?? [],
          })),
      );
    }

    if (!parts[3] && request.method === "POST") {
      const body = await readJsonBody(request);
      const name = str(body.name);
      if (!name) return json({ error: "Nom manquant" }, 400);
      const id = crypto.randomUUID();
      try {
        await env.DB.prepare(
          "INSERT INTO roles (id, name, is_super, created_at) VALUES (?, ?, 0, ?)",
        )
          .bind(id, name, Date.now())
          .run();
      } catch {
        return json({ error: "Nom déjà pris" }, 409);
      }
      const perms = Array.isArray(body.permissions)
        ? (body.permissions as unknown[]).filter(
            (p): p is string => typeof p === "string",
          )
        : [];
      for (const p of perms) {
        await env.DB.prepare(
          "INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)",
        )
          .bind(id, p)
          .run();
      }
      return json({ id });
    }

    if (parts[3] && request.method === "PATCH") {
      const roleId = decodeURIComponent(parts[3]);
      const role = await env.DB.prepare(
        "SELECT is_super FROM roles WHERE id = ?",
      )
        .bind(roleId)
        .first<{ is_super: number }>();
      if (!role) return json({ error: "Rôle inconnu" }, 404);
      if (role.is_super === 1) {
        return json({ error: "Le rôle Super Admin est verrouillé" }, 403);
      }
      const body = await readJsonBody(request);
      if (typeof body.name === "string" && body.name.trim()) {
        try {
          await env.DB.prepare("UPDATE roles SET name = ? WHERE id = ?")
            .bind(body.name.trim(), roleId)
            .run();
        } catch {
          return json({ error: "Nom déjà pris" }, 409);
        }
      }
      if (Array.isArray(body.permissions)) {
        await env.DB.prepare("DELETE FROM role_permissions WHERE role_id = ?")
          .bind(roleId)
          .run();
        for (const p of body.permissions) {
          if (typeof p !== "string") continue;
          await env.DB.prepare(
            "INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)",
          )
            .bind(roleId, p)
            .run();
        }
      }
      return json({ ok: true });
    }

    if (parts[3] && request.method === "DELETE") {
      const roleId = decodeURIComponent(parts[3]);
      const role = await env.DB.prepare(
        "SELECT is_super FROM roles WHERE id = ?",
      )
        .bind(roleId)
        .first<{ is_super: number }>();
      if (!role) return json({ error: "Rôle inconnu" }, 404);
      if (role.is_super === 1) {
        return json(
          { error: "Le rôle Super Admin ne peut pas être supprimé" },
          403,
        );
      }
      await env.DB.prepare("DELETE FROM role_permissions WHERE role_id = ?")
        .bind(roleId)
        .run();
      await env.DB.prepare("DELETE FROM user_roles WHERE role_id = ?")
        .bind(roleId)
        .run();
      await env.DB.prepare("DELETE FROM roles WHERE id = ?")
        .bind(roleId)
        .run();
      return json({ ok: true });
    }
  }

  // --- Utilisateurs ---
  if (parts[2] === "users") {
    if (!parts[3] && request.method === "GET") {
      const canSeeHidden = canSeeHiddenIntelRoles(isSuper, guard.permissions);
      const hiddenRoles = canSeeHidden
        ? { ids: new Set<string>(), namesLower: new Set<string>() }
        : await getHiddenIntelRoleIds(env);
      const users = await env.DB.prepare(
        "SELECT discord_id, username, avatar, last_seen FROM users ORDER BY username COLLATE NOCASE",
      ).all<{
        discord_id: string;
        username: string;
        avatar: string | null;
        last_seen: number;
      }>();
      const roleAssign = await env.DB.prepare(
        "SELECT user_id, role_id FROM user_roles",
      ).all<{ user_id: string; role_id: string }>();
      const rolesByUser: Record<string, string[]> = {};
      for (const r of roleAssign.results ?? []) {
        if (hiddenRoles.ids.has(r.role_id)) continue;
        (rolesByUser[r.user_id] ??= []).push(r.role_id);
      }
      return json(
        (users.results ?? []).map((u) => ({
          ...u,
          roles: rolesByUser[u.discord_id] ?? [],
        })),
      );
    }

    if (parts[3] && parts[4] === "roles" && request.method === "PUT") {
      const userId = decodeURIComponent(parts[3]);
      const body = await readJsonBody(request);
      if (!Array.isArray(body.roles)) {
        return json({ error: "body.roles manquant" }, 400);
      }
      const canSeeHidden = canSeeHiddenIntelRoles(isSuper, guard.permissions);
      const hiddenRoles = canSeeHidden
        ? { ids: new Set<string>(), namesLower: new Set<string>() }
        : await getHiddenIntelRoleIds(env);
      // Empêche de retirer son propre rôle super admin
      if (userId === user.discord_id && isSuper) {
        const placeholders = (body.roles as string[]).map(() => "?").join(",") || "''";
        const stillSuper = await env.DB.prepare(
          `SELECT 1 FROM roles WHERE is_super = 1 AND id IN (${placeholders})`,
        )
          .bind(...(body.roles as string[]))
          .first();
        if (!stillSuper) {
          return json(
            { error: "Tu ne peux pas retirer ton propre rôle Super Admin." },
            403,
          );
        }
      }
      if (hiddenRoles.ids.size === 0) {
        await env.DB.prepare("DELETE FROM user_roles WHERE user_id = ?")
          .bind(userId)
          .run();
      } else {
        const cur = await env.DB.prepare(
          "SELECT role_id FROM user_roles WHERE user_id = ?",
        )
          .bind(userId)
          .all<{ role_id: string }>();
        for (const r of cur.results ?? []) {
          if (!hiddenRoles.ids.has(r.role_id)) {
            await env.DB.prepare(
              "DELETE FROM user_roles WHERE user_id = ? AND role_id = ?",
            )
              .bind(userId, r.role_id)
              .run();
          }
        }
      }
      for (const rid of body.roles as string[]) {
        if (typeof rid !== "string" || hiddenRoles.ids.has(rid)) continue;
        await env.DB.prepare(
          "INSERT OR IGNORE INTO user_roles (user_id, role_id, granted_at) VALUES (?, ?, ?)",
        )
          .bind(userId, rid, Date.now())
          .run();
      }
      return json({ ok: true });
    }

    if (parts[3] && !parts[4] && request.method === "DELETE") {
      const userId = decodeURIComponent(parts[3]);
      if (userId === user.discord_id) {
        return json({ error: "Tu ne peux pas te supprimer toi-même." }, 403);
      }
      await env.DB.prepare("DELETE FROM user_roles WHERE user_id = ?")
        .bind(userId)
        .run();
      await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?")
        .bind(userId)
        .run();
      await env.DB.prepare("DELETE FROM users WHERE discord_id = ?")
        .bind(userId)
        .run();
      return json({ ok: true });
    }
  }

  return json({ error: "Route inconnue" }, 404);
}

/* =========================================================
   Helpers
   ========================================================= */

async function requirePermissionAny(
  env: Env,
  request: Request,
  perms: readonly string[],
): Promise<
  | Response
  | {
      user: { discord_id: string; username: string; avatar: string | null };
      isSuper: boolean;
      permissions: Set<string>;
    }
> {
  const user = await getSessionUser(env, request);
  if (!user) {
    return new Response(JSON.stringify({ error: "Non connecté" }), {
      status: 401,
      headers: JSON_HEADERS,
    });
  }
  const { permissions, isSuper } = await getUserPermissions(env, user.discord_id);
  if (!isSuper && !perms.some((p) => permissions.has(p))) {
    return new Response(JSON.stringify({ error: "Permission insuffisante" }), {
      status: 403,
      headers: JSON_HEADERS,
    });
  }
  return { user, isSuper, permissions };
}

async function ensureSchema(env: Env) {
  const stmts = [
    `CREATE TABLE IF NOT EXISTS users (
       discord_id TEXT PRIMARY KEY, username TEXT NOT NULL, avatar TEXT,
       created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS sessions (
       session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS roles (
       id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE,
       is_super INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS role_permissions (
       role_id TEXT NOT NULL, permission TEXT NOT NULL,
       PRIMARY KEY (role_id, permission)
     )`,
    `CREATE TABLE IF NOT EXISTS user_roles (
       user_id TEXT NOT NULL, role_id TEXT NOT NULL, granted_at INTEGER NOT NULL,
       PRIMARY KEY (user_id, role_id)
     )`,
    `CREATE TABLE IF NOT EXISTS ranks (
       id TEXT PRIMARY KEY, sort_order INTEGER NOT NULL,
       name TEXT NOT NULL, points_required INTEGER NOT NULL DEFAULT 0,
       missions_required INTEGER NOT NULL DEFAULT 0,
       extra_condition TEXT, unlocks TEXT,
       color TEXT NOT NULL DEFAULT 'sky'
     )`,
    `CREATE TABLE IF NOT EXISTS citizens (
       id TEXT PRIMARY KEY, name TEXT NOT NULL, title TEXT,
       rank_id TEXT NOT NULL DEFAULT 'citoyen',
       points INTEGER NOT NULL DEFAULT 0,
       bipeur TEXT,
       discord_id TEXT, notes TEXT,
       created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS point_history (
       id TEXT PRIMARY KEY, citizen_id TEXT NOT NULL,
       delta INTEGER NOT NULL, balance_after INTEGER NOT NULL,
       reason TEXT, mission_id TEXT,
       created_by TEXT NOT NULL, created_by_name TEXT,
       created_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS missions (
       id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT,
       points_reward INTEGER NOT NULL DEFAULT 0,
       money_reward INTEGER NOT NULL DEFAULT 0,
       min_rank TEXT NOT NULL DEFAULT 'citoyen',
       max_participants INTEGER,
       is_custom INTEGER NOT NULL DEFAULT 0,
       is_free INTEGER NOT NULL DEFAULT 0,
       is_confidential INTEGER NOT NULL DEFAULT 0,
       status TEXT NOT NULL DEFAULT 'open',
       due_at INTEGER, created_by TEXT NOT NULL,
       created_at INTEGER NOT NULL, completed_at INTEGER,
       points_credited INTEGER NOT NULL DEFAULT 0
     )`,
    `CREATE TABLE IF NOT EXISTS mission_assignments (
       mission_id TEXT NOT NULL, citizen_id TEXT NOT NULL,
       assigned_at INTEGER NOT NULL,
       PRIMARY KEY (mission_id, citizen_id)
     )`,
    `CREATE TABLE IF NOT EXISTS mission_steps (
       id TEXT PRIMARY KEY,
       mission_id TEXT NOT NULL,
       position INTEGER NOT NULL DEFAULT 0,
       title TEXT NOT NULL,
       is_done INTEGER NOT NULL DEFAULT 0,
       created_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS mission_step_assignees (
       step_id TEXT NOT NULL,
       citizen_id TEXT NOT NULL,
       PRIMARY KEY (step_id, citizen_id)
     )`,
    `CREATE TABLE IF NOT EXISTS reports (
       id TEXT PRIMARY KEY,
       category TEXT NOT NULL DEFAULT 'situation',
       severity TEXT NOT NULL DEFAULT 'normal',
       status TEXT NOT NULL DEFAULT 'open',
       title TEXT NOT NULL, location TEXT,
       occurred_at INTEGER NOT NULL, content TEXT NOT NULL,
       mission_id TEXT, is_confidential INTEGER NOT NULL DEFAULT 0,
       author_id TEXT NOT NULL, author_name TEXT,
       created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS guard_shifts (
       id TEXT PRIMARY KEY,
       citizen_id TEXT NOT NULL,
       citizen_name TEXT,
       shift_date INTEGER NOT NULL,
       start_time TEXT NOT NULL,
       end_time TEXT NOT NULL,
       created_by TEXT NOT NULL,
       created_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS research_reports (
       id TEXT PRIMARY KEY,
       category TEXT NOT NULL DEFAULT 'decouverte',
       status TEXT NOT NULL DEFAULT 'open',
       title TEXT NOT NULL, subject TEXT,
       occurred_at INTEGER NOT NULL, content TEXT NOT NULL,
       author_id TEXT NOT NULL, author_name TEXT,
       created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS intel_reports (
       id TEXT PRIMARY KEY,
       category TEXT NOT NULL DEFAULT 'observation',
       severity TEXT NOT NULL DEFAULT 'normal',
       status TEXT NOT NULL DEFAULT 'open',
       title TEXT NOT NULL, location TEXT,
       occurred_at INTEGER NOT NULL, content TEXT NOT NULL,
       pseudonym TEXT NOT NULL,
       author_id TEXT NOT NULL,
       created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS notes (
       id TEXT PRIMARY KEY, scope TEXT NOT NULL DEFAULT 'nation',
       title TEXT NOT NULL, content TEXT,
       color TEXT NOT NULL DEFAULT 'amber',
       pinned INTEGER NOT NULL DEFAULT 0,
       pos_x REAL, pos_y REAL,
       created_by TEXT NOT NULL, created_by_name TEXT,
       created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS note_shares (
       note_id TEXT NOT NULL, citizen_id TEXT NOT NULL,
       PRIMARY KEY (note_id, citizen_id)
     )`,
    `CREATE TABLE IF NOT EXISTS donations (
       id TEXT PRIMARY KEY, citizen_id TEXT, citizen_label TEXT,
       amount INTEGER NOT NULL, occurred_at INTEGER NOT NULL,
       description TEXT, created_by TEXT NOT NULL, created_at INTEGER NOT NULL,
       in_vault INTEGER NOT NULL DEFAULT 0
     )`,
    `CREATE TABLE IF NOT EXISTS expenses (
       id TEXT PRIMARY KEY, label TEXT NOT NULL, category TEXT,
       amount INTEGER NOT NULL, occurred_at INTEGER NOT NULL,
       description TEXT, created_by TEXT NOT NULL, created_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS gains (
       id TEXT PRIMARY KEY, label TEXT NOT NULL, category TEXT,
       amount INTEGER NOT NULL, occurred_at INTEGER NOT NULL,
       description TEXT, created_by TEXT NOT NULL, created_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS tax_weeks (
       week_key TEXT PRIMARY KEY,
       default_amount INTEGER NOT NULL DEFAULT 0,
       created_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS tax_payments (
       week_key TEXT NOT NULL,
       citizen_id TEXT NOT NULL,
       status TEXT NOT NULL DEFAULT 'unpaid',
       amount INTEGER NOT NULL DEFAULT 0,
       note TEXT,
       paid_at INTEGER,
       updated_by TEXT,
       updated_at INTEGER NOT NULL,
       PRIMARY KEY (week_key, citizen_id)
     )`,
    `CREATE TABLE IF NOT EXISTS settings (
       key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS audit_logs (
       id TEXT PRIMARY KEY, category TEXT NOT NULL, action TEXT NOT NULL,
       details TEXT, actor_id TEXT NOT NULL, actor_name TEXT,
       created_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS announcement_presets (
       id TEXT PRIMARY KEY, name TEXT NOT NULL,
       channel TEXT NOT NULL DEFAULT 'citoyen',
       title TEXT NOT NULL, content TEXT NOT NULL,
       color TEXT NOT NULL DEFAULT 'sky',
       created_by TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS restricted_books (
       book_id TEXT PRIMARY KEY, marked_at INTEGER NOT NULL
     )`,
  ];
  for (const s of stmts) await env.DB.prepare(s).run();

  // Migrations douces sur les bases existantes
  const alters = [
    "ALTER TABLE users ADD COLUMN requested_citizen_id TEXT",
    "ALTER TABLE users ADD COLUMN requested_name TEXT",
    "ALTER TABLE citizens ADD COLUMN rank_id TEXT NOT NULL DEFAULT 'citoyen'",
    "ALTER TABLE citizens ADD COLUMN points INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE citizens ADD COLUMN is_absent INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE citizens ADD COLUMN absence_note TEXT",
    "ALTER TABLE citizens ADD COLUMN bipeur TEXT",
    "ALTER TABLE notes ADD COLUMN pos_x REAL",
    "ALTER TABLE notes ADD COLUMN pos_y REAL",
    "ALTER TABLE missions ADD COLUMN is_free INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE missions ADD COLUMN max_participants INTEGER",
    "ALTER TABLE announcement_presets ADD COLUMN channel TEXT NOT NULL DEFAULT 'citoyen'",
  ];
  for (const a of alters) {
    try {
      await env.DB.prepare(a).run();
    } catch {
      // colonne déjà présente
    }
  }

  // Seed initial des rangs par défaut si la table est vide
  const rankCount = await env.DB.prepare("SELECT COUNT(*) AS n FROM ranks").first<{
    n: number;
  }>();
  if (!rankCount || rankCount.n === 0) {
    for (const r of DEFAULT_RANKS) {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO ranks
           (id, sort_order, name, points_required, missions_required, extra_condition, unlocks, color)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          r.id,
          r.sort_order,
          r.name,
          r.points_required,
          r.missions_required,
          r.extra_condition,
          r.unlocks,
          r.color,
        )
        .run();
    }
  }
}

async function readJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  try {
    const text = await request.text();
    if (!text) return {};
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...JSON_HEADERS, ...CORS_HEADERS },
  });
}

function str(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t : null;
}

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return Math.round(v);
  if (typeof v === "string" && v.trim()) {
    const n = Number(v);
    if (Number.isFinite(n)) return Math.round(n);
  }
  return null;
}
