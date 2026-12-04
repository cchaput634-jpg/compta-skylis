import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { fetchMe, fetchRanks, loginWithDiscord, logoutDiscord } from "@/lib/api";
import { DEFAULT_RANKS, type RankInfo } from "@/lib/ranks";
import logoEgg from "/logo.png";
import type { MeResponse, PermissionKey } from "@/types";
import { Nav, type View } from "@/components/Nav";
import { Dashboard } from "@/components/Dashboard";
import { CitizensPage } from "@/components/CitizensPage";
import { MissionsPage } from "@/components/MissionsPage";
import { ReportsPage } from "@/components/ReportsPage";
import { NotesPage } from "@/components/NotesPage";
import { EconomyPage } from "@/components/EconomyPage";
import { AdminPanel } from "@/components/AdminPanel";

const THEME_STORAGE_KEY = "skylis-theme";

function readInitialDark(): boolean {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light") return false;
    if (saved === "dark") return true;
  } catch {
    // ignore storage errors
  }
  return true; // thème sombre par défaut
}

export function App() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [ranks, setRanks] = useState<RankInfo[]>([...DEFAULT_RANKS]);
  const [view, setView] = useState<View>("dashboard");
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminVersion, setAdminVersion] = useState(0);
  const [dark, setDark] = useState<boolean>(readInitialDark);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light");
    } catch {
      // ignore
    }
  }, [dark]);

  const refreshRanks = useCallback(async () => {
    const list = await fetchRanks();
    if (list.length > 0) setRanks(list);
  }, []);

  const refresh = useCallback(async () => {
    const nextMe = await fetchMe();
    setMe(nextMe);
    if (nextMe.user) {
      const list = await fetchRanks();
      if (list.length > 0) setRanks(list);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!me) {
    return <SplashLoading />;
  }

  if (!me.user) {
    return <LoginGate />;
  }

  const can = (p: PermissionKey) =>
    me.isSuper || me.permissions.includes(p);

  const canViewPoints = can("points.view") || can("points.edit");
  const canEditPoints = can("points.edit");
  const canSeeCitizens = can("citizens.view") || can("citizens.edit") || canViewPoints;
  const canManageMissions = can("missions.manage");
  const canViewAllMissions = can("missions.view") || canManageMissions;
  const canConfidentialMissions = can("missions.confidential");
  const canCreateReports = can("reports.create");
  const canManageReports = can("reports.manage");
  const canSeeReports =
    can("reports.view") || canCreateReports || canManageReports;
  const canConfidentialReports = can("reports.confidential");
  const canEditNationNotes = can("notes.nation.edit");
  const canEditCouncilNotes = can("notes.council.edit");
  const canViewCouncilNotes = can("notes.council.view") || canEditCouncilNotes;
  const canSeeDonations = can("donations.view") || can("donations.edit");
  const canSeeGains = can("gains.view") || can("gains.edit");
  const canSeeExpenses = can("expenses.view") || can("expenses.edit");
  const canSeeEconomy = canSeeDonations || canSeeGains || canSeeExpenses;

  async function handleLogout() {
    await logoutDiscord();
    await refresh();
    setView("dashboard");
  }

  // Si la vue courante devient invisible après changement de rôle, bascule
  if (view === "citizens" && !canSeeCitizens) setView("dashboard");
  if (view === "reports" && !canSeeReports) setView("dashboard");
  if (view === "economy" && !canSeeEconomy) setView("dashboard");

  return (
    <div className="flex-1 flex flex-col pb-16">
      <Nav
        view={view}
        onView={setView}
        user={me.user}
        canManage={me.isSuper || can("manage_users")}
        canSeeCitizens={canSeeCitizens}
        canSeeReports={canSeeReports}
        canSeeEconomy={canSeeEconomy}
        dark={dark}
        onToggleDark={() => setDark((d) => !d)}
        onOpenAdmin={() => setAdminOpen(true)}
        onLogout={handleLogout}
      />

      <main className="flex-1">
        {view === "dashboard" && (
          <Dashboard
            ranks={ranks}
            onNavigate={setView}
            canSeeCitizens={canSeeCitizens}
            canSeeEconomy={canSeeEconomy}
            canSeeDonations={canSeeDonations}
            canViewPoints={canViewPoints}
            canManageMissions={canViewAllMissions}
          />
        )}
        {view === "citizens" && canSeeCitizens && (
          <CitizensPage
            ranks={ranks}
            refreshKey={adminVersion}
            onRanksChanged={refreshRanks}
            canEdit={can("citizens.edit")}
            canViewPoints={canViewPoints}
            canEditPoints={canEditPoints}
            canEditRanks={canEditPoints || me.isSuper || can("manage_users")}
            canManageRoles={me.isSuper || can("manage_users")}
          />
        )}
        {view === "missions" && (
          <MissionsPage
            ranks={ranks}
            canViewAll={canViewAllMissions}
            canManage={canManageMissions}
            canConfidential={canConfidentialMissions}
            canViewPoints={canViewPoints}
          />
        )}
        {view === "reports" && canSeeReports && (
          <ReportsPage
            currentUserId={me.user.discord_id}
            canCreate={canCreateReports}
            canManage={canManageReports}
            canConfidential={canConfidentialReports}
          />
        )}
        {view === "notes" && (
          <NotesPage
            canEditNation={canEditNationNotes}
            canViewCouncil={canViewCouncilNotes}
            canEditCouncil={canEditCouncilNotes}
          />
        )}
        {view === "economy" && canSeeEconomy && (
          <EconomyPage
            canSeeDonations={canSeeDonations}
            canEditDonations={can("donations.edit")}
            canSeeGains={canSeeGains}
            canEditGains={can("gains.edit")}
            canSeeExpenses={canSeeExpenses}
            canEditExpenses={can("expenses.edit")}
          />
        )}
      </main>

      <AnimatePresence>
        {adminOpen && (me.isSuper || can("manage_users")) && (
          <AdminPanel
            onClose={async () => {
              setAdminOpen(false);
              await refresh();
              setAdminVersion((v) => v + 1);
            }}
            currentUserId={me.user.discord_id}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function SplashLoading() {
  return (
    <div className="flex-1 grid place-items-center">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="text-center"
      >
        <motion.img
          src={logoEgg}
          alt=""
          className="h-20 w-auto mx-auto drop-shadow-[0_8px_16px_rgba(13,148,136,0.35)]"
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ repeat: Infinity, duration: 1.6, ease: "easeInOut" }}
        />
        <div className="mt-3 font-display text-sky-gradient tracking-wider">
          Chargement de Skylis…
        </div>
      </motion.div>
    </div>
  );
}

function LoginGate() {
  const err = new URLSearchParams(window.location.search).get("auth_error");
  return (
    <div className="flex-1 grid place-items-center px-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="card max-w-md w-full p-8 text-center"
      >
        <img
          src={logoEgg}
          alt=""
          className="h-28 w-auto mx-auto drop-shadow-[0_10px_18px_rgba(13,148,136,0.4)]"
        />
        <h1 className="mt-4 font-display text-3xl text-sky-gradient tracking-wider title-shimmer">
          Skylis
        </h1>
        <p className="mt-1 text-ink-soft italic">
          Portail des Skyborns
        </p>
        <hr className="section-divider" />
        <p className="text-sm text-ink-soft mb-4">
          Connecte-toi avec ton compte Discord pour accéder au tableau de bord.
        </p>
        <button
          type="button"
          onClick={loginWithDiscord}
          className="btn-primary w-full justify-center py-2.5"
        >
          Se connecter avec Discord
        </button>
        {err && (
          <div className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
            Erreur de connexion : <code>{err}</code>
          </div>
        )}
      </motion.div>
    </div>
  );
}
