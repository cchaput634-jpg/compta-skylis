import {
  BookOpen,
  Coins,
  EyeOff,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Megaphone,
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
  | "research"
  | "intel"
  | "notes"
  | "library"
  | "announcements"
  | "economy";

interface Props {
  view: View;
  onView: (v: View) => void;
  user: DiscordUser;
  canManage: boolean;
  canSeeCitizens: boolean;
  canSeeReports: boolean;
  canSeeResearch: boolean;
  canSeeIntel: boolean;
  canSeeAnnouncements: boolean;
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
  canSeeResearch,
  canSeeIntel,
  canSeeAnnouncements,
  canSeeEconomy,
  dark,
  onToggleDark,
  onOpenAdmin,
  onLogout,
}: Props) {
  return (
    <header className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6">
      <div className="card flex flex-col gap-3 p-3 sm:p-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          {/* Branding */}
          <div className="flex items-center gap-3 shrink-0">
            <img
              src={logoEgg}
              alt=""
              className="h-10 w-auto drop-shadow-[0_4px_8px_rgba(13,148,136,0.35)]"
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

          {/* User + actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleDark}
              className="btn-ghost px-2.5 shrink-0"
              title={dark ? "Passer en thème clair" : "Passer en thème sombre"}
              aria-label={dark ? "Passer en thème clair" : "Passer en thème sombre"}
            >
              {dark ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/70 border border-sky-300/70 text-sm max-w-[180px] shrink-0 overflow-hidden">
              {user.avatar ? (
                <img
                  src={`https://cdn.discordapp.com/avatars/${user.discord_id}/${user.avatar}.png?size=32`}
                  alt=""
                  className="h-6 w-6 rounded-full shrink-0"
                />
              ) : (
                <span className="h-6 w-6 rounded-full bg-sky-200 grid place-items-center text-sky-700 text-xs font-display shrink-0">
                  {user.username.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="text-sky-800 truncate">{user.username}</span>
            </div>

            {canManage && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="btn-ghost shrink-0"
                title="Administration"
              >
                <Settings className="h-4 w-4" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="btn-ghost shrink-0"
              title="Déconnexion"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Nav tabs */}
        <nav className="flex items-center flex-wrap gap-1.5 pt-2 border-t border-sky-200/70">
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
              label="Nébuleuses"
            />
          )}
          {canSeeResearch && (
            <TabBtn
              active={view === "research"}
              onClick={() => onView("research")}
              icon={<FlaskConical className="h-4 w-4" />}
              label="Recherche"
            />
          )}
          {canSeeIntel && (
            <TabBtn
              active={view === "intel"}
              onClick={() => onView("intel")}
              icon={<EyeOff className="h-4 w-4" />}
              label="Renseignement"
            />
          )}
          <TabBtn
            active={view === "notes"}
            onClick={() => onView("notes")}
            icon={<StickyNote className="h-4 w-4" />}
            label="Notes"
          />
          <TabBtn
            active={view === "library"}
            onClick={() => onView("library")}
            icon={<BookOpen className="h-4 w-4" />}
            label="Bibliothèque"
          />
          {canSeeAnnouncements && (
            <TabBtn
              active={view === "announcements"}
              onClick={() => onView("announcements")}
              icon={<Megaphone className="h-4 w-4" />}
              label="Annonces"
            />
          )}
          {canSeeEconomy && (
            <TabBtn
              active={view === "economy"}
              onClick={() => onView("economy")}
              icon={<Coins className="h-4 w-4" />}
              label="Économie"
            />
          )}
        </nav>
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
