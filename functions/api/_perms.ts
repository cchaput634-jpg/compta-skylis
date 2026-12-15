/**
 * Helpers de permissions partagés entre les Pages Functions.
 */

import { getSessionUser } from "./auth/me";

export interface PermsEnv {
  DB: D1Database;
}

export const PERMISSIONS = [
  "manage_users",
  "logs.view",
  "citizens.view",
  "citizens.edit",
  "points.view",
  "points.edit",
  "missions.view",
  "missions.manage",
  "missions.confidential",
  "reports.view",
  "reports.create",
  "reports.manage",
  "reports.confidential",
  "research.view",
  "research.create",
  "research.manage",
  "intel.create",
  "intel.view_all",
  "intel.manage",
  "notes.nation.edit",
  "notes.council.view",
  "notes.council.edit",
  "announcements.citoyen",
  "announcements.nebuleuse",
  "announcements.rituel",
  "open_book:grimoire-runes",
  "open_book:oracle-ombrum",
  "open_book:runes-divination",
  "open_book:cristallomancie",
  "open_book:livre-des-rituels",
  "donations.view",
  "donations.edit",
  "gains.view",
  "gains.edit",
  "expenses.view",
  "expenses.edit",
  "taxes.view",
  "taxes.edit",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Récupère toutes les permissions effectives d'un user (via ses rôles). */
export async function getUserPermissions(
  env: PermsEnv,
  userId: string,
): Promise<{ permissions: Set<string>; isSuper: boolean }> {
  const roles = await env.DB.prepare(
    `SELECT r.id, r.is_super
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
      WHERE ur.user_id = ?`,
  )
    .bind(userId)
    .all<{ id: string; is_super: number }>();

  const roleIds = (roles.results ?? []).map((r) => r.id);
  const isSuper = (roles.results ?? []).some((r) => r.is_super === 1);

  if (roleIds.length === 0) return { permissions: new Set(), isSuper: false };

  const perms = await env.DB.prepare(
    `SELECT permission FROM role_permissions
      WHERE role_id IN (${roleIds.map(() => "?").join(",")})`,
  )
    .bind(...roleIds)
    .all<{ permission: string }>();

  const set = new Set((perms.results ?? []).map((p) => p.permission));
  return { permissions: set, isSuper };
}

/**
 * Vérifie si un utilisateur Discord est validé pour accéder au portail :
 * au moins un rôle attribué dans user_roles OU déjà lié à une fiche Skyborn.
 */
export async function hasPortalAccess(
  env: PermsEnv,
  userId: string,
): Promise<boolean> {
  const hasRole = await env.DB.prepare(
    "SELECT 1 FROM user_roles WHERE user_id = ? LIMIT 1",
  )
    .bind(userId)
    .first();
  if (hasRole) return true;

  const isLinkedCitizen = await env.DB.prepare(
    "SELECT 1 FROM citizens WHERE discord_id = ? LIMIT 1",
  )
    .bind(userId)
    .first();
  return Boolean(isLinkedCitizen);
}

/** Promeut le premier utilisateur connecté en Super Admin si aucun n'existe. */
export async function ensureBootstrapSuperAdmin(
  env: PermsEnv,
  userId: string,
): Promise<void> {
  const existing = await env.DB.prepare(
    `SELECT 1 FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
      WHERE r.is_super = 1 LIMIT 1`,
  ).first();
  if (existing) return;

  let superRole = await env.DB.prepare(
    "SELECT id FROM roles WHERE is_super = 1 LIMIT 1",
  ).first<{ id: string }>();

  if (!superRole) {
    const id = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO roles (id, name, is_super, created_at) VALUES (?, 'Super Admin', 1, ?)",
    )
      .bind(id, Date.now())
      .run();
    superRole = { id };
  }

  await env.DB.prepare(
    "INSERT OR IGNORE INTO user_roles (user_id, role_id, granted_at) VALUES (?, ?, ?)",
  )
    .bind(userId, superRole.id, Date.now())
    .run();
}

/** Garde : résout en { user, isSuper, permissions } ou renvoie Response 401/403. */
export async function requirePermission(
  env: PermsEnv,
  request: Request,
  permission: Permission,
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
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
  const { permissions, isSuper } = await getUserPermissions(env, user.discord_id);
  if (!isSuper && !permissions.has(permission)) {
    return new Response(JSON.stringify({ error: "Permission insuffisante" }), {
      status: 403,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
  return { user, isSuper, permissions };
}
