import {
  Coins,
  LayoutDashboard,
  LogOut,
  Moon,
  ScrollText,
  Settings,
  ShieldAlert,
  StickyNote,
  Sun,
  Users as UsersIcon,
} from "lucide-react";
import logoEgg from "/logo.png";
import type { DiscordUser } from "@/types";

export type View =
  | "dashboard"
  | "citizens"
  | "missions"
  | "reports"
  | "notes"
  | "economy";

interface Props {
  view: View;
  onView: (v: View) => void;
  user: DiscordUser;
  canManage: boolean;
  canSeeCitizens: boolean;
  canSeeReports: boolean;
  canSeeEconomy: boolean;
  dark: boolean;
  onToggleDark: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

export function Nav({
  view,
  onView,
  user,
  canManage,
  canSeeCitizens,
  canSeeReports,
  canSeeEconomy,
  dark,
  onToggleDark,
  onOpenAdmin,
  onLogout,
}: Props) {
  return (
    <header className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6">
      <div className="card flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between p-3 sm:p-4">
        {/* Branding */}
        <div className="flex items-center gap-3">
          <img
            src={logoEgg}
            alt=""
            className="h-11 w-auto drop-shadow-[0_4px_8px_rgba(13,148,136,0.35)]"
          />
          <div>
            <div className="font-display text-xl text-sky-gradient tracking-wider leading-tight">
              Skylis
            </div>
            <div className="text-xs text-ink-soft italic">
              Portail des Skyborns
            </div>
          </div>
        </div>

        {/* Nav tabs */}
        <nav className="flex items-center flex-wrap gap-1.5">
          <TabBtn
            active={view === "dashboard"}
            onClick={() => onView("dashboard")}
            icon={<LayoutDashboard className="h-4 w-4" />}
            label="Dashboard"
          />
          {canSeeCitizens && (
            <TabBtn
              active={view === "citizens"}
              onClick={() => onView("citizens")}
              icon={<UsersIcon className="h-4 w-4" />}
              label="Membres"
            />
          )}
          <TabBtn
            active={view === "missions"}
            onClick={() => onView("missions")}
            icon={<ScrollText className="h-4 w-4" />}
            label="Missions"
          />
          {canSeeReports && (
            <TabBtn
              active={view === "reports"}
              onClick={() => onView("reports")}
              icon={<ShieldAlert className="h-4 w-4" />}
              label="Rapports"
            />
          )}
          <TabBtn
            active={view === "notes"}
            onClick={() => onView("notes")}
            icon={<StickyNote className="h-4 w-4" />}
            label="Notes"
          />
          {canSeeEconomy && (
            <TabBtn
              active={view === "economy"}
              onClick={() => onView("economy")}
              icon={<Coins className="h-4 w-4" />}
              label="Économie"
            />
          )}
        </nav>

        {/* User + actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleDark}
            className="btn-ghost px-2.5"
            title={dark ? "Passer en thème clair" : "Passer en thème sombre"}
            aria-label={dark ? "Passer en thème clair" : "Passer en thème sombre"}
          >
            {dark ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
          </button>

          <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/70 border border-sky-300/70 text-sm">
            {user.avatar ? (
              <img
                src={`https://cdn.discordapp.com/avatars/${user.discord_id}/${user.avatar}.png?size=32`}
                alt=""
                className="h-6 w-6 rounded-full"
              />
            ) : (
              <span className="h-6 w-6 rounded-full bg-sky-200 grid place-items-center text-sky-700 text-xs font-display">
                {user.username.charAt(0).toUpperCase()}
              </span>
            )}
            <span className="text-sky-800">{user.username}</span>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="btn-ghost"
              title="Administration"
            >
              <Settings className="h-4 w-4" />
              <span className="hidden sm:inline">Admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="btn-ghost"
            title="Déconnexion"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}

function TabBtn({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors no-tap font-display tracking-wider ${
        active
          ? "bg-gradient-to-br from-sky-500 to-sky-700 text-ivory shadow-sm shadow-sky-500/40"
          : "text-sky-800 hover:bg-sky-50/80"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
