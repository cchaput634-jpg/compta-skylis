import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Clock, LogOut, RefreshCw, Sparkles, UserCheck, X } from "lucide-react";
import {
  claimCitizen,
  fetchAccessRequest,
  fetchMe,
  fetchRanks,
  fetchUnlinkedCitizens,
  loginWithDiscord,
  logoutDiscord,
  submitAccessRequest,
  type AccessRequestState,
  type UnlinkedCitizenOption,
} from "@/lib/api";
import { DEFAULT_RANKS, getRank, getRankBadgeClass, type RankInfo } from "@/lib/ranks";
import logoEgg from "/logo.png";
import type { AnnouncementChannel, MeResponse, PermissionKey } from "@/types";
import { Nav, type View } from "@/components/Nav";
import { Dashboard } from "@/components/Dashboard";
import { CitizensPage } from "@/components/CitizensPage";
import { MissionsPage } from "@/components/MissionsPage";
import { ReportsPage } from "@/components/ReportsPage";
import { ResearchPage } from "@/components/ResearchPage";
import { IntelPage } from "@/components/IntelPage";
import { NotesPage } from "@/components/NotesPage";
import { LibraryPage } from "@/components/LibraryPage";
import { AnnouncementsPage } from "@/components/AnnouncementsPage";
import { EconomyPage } from "@/components/EconomyPage";
import { AdminPanel } from "@/components/AdminPanel";
import { PendingAccessWidget } from "@/components/PendingAccessWidget";
import { LogsWidget } from "@/components/LogsWidget";
import { ScrollControls } from "@/components/ScrollControls";
import { ToastHost } from "@/components/InlineConfirmButton";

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
  const [claimOptions, setClaimOptions] = useState<UnlinkedCitizenOption[] | null>(null);
  const [claimDismissed, setClaimDismissed] = useState(false);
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
    if (nextMe.user && nextMe.hasAccess) {
      const [list, unlinked] = await Promise.all([
        fetchRanks(),
        fetchUnlinkedCitizens(),
      ]);
      if (list.length > 0) setRanks(list);
      if (unlinked && !unlinked.linked && unlinked.available.length > 0) {
        setClaimOptions(unlinked.available);
      } else {
        setClaimOptions(null);
      }
    } else {
      setClaimOptions(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    document.getElementById("root")?.scrollTo({ top: 0 });
  }, [view]);

  if (!me) {
    return <SplashLoading />;
  }

  if (!me.user) {
    return <LoginGate />;
  }

  if (!me.hasAccess) {
    return (
      <PendingAccessGate
        user={me.user}
        onRefresh={refresh}
        onLogout={async () => {
          await logoutDiscord();
          await refresh();
        }}
      />
    );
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
  const canCreateResearch = can("research.create");
  const canManageResearch = can("research.manage");
  const canSeeResearch =
    can("research.view") || canCreateResearch || canManageResearch;
  const canCreateIntel = can("intel.create");
  const canViewAllIntel = can("intel.view_all") || can("intel.manage");
  const canManageIntel = can("intel.manage");
  const canSeeIntel = canCreateIntel || canViewAllIntel;
  const canEditNationNotes = can("notes.nation.edit");
  const canEditCouncilNotes = can("notes.council.edit");
  const canViewCouncilNotes = can("notes.council.view") || canEditCouncilNotes;
  const allowedAnnouncementChannels: AnnouncementChannel[] = [];
  if (can("announcements.citoyen") || can("announcements.send")) {
    allowedAnnouncementChannels.push("citoyen");
  }
  if (can("announcements.nebuleuse")) {
    allowedAnnouncementChannels.push("nebuleuse");
  }
  if (can("announcements.rituel")) {
    allowedAnnouncementChannels.push("rituel");
  }
  const canSendAnnouncements = allowedAnnouncementChannels.length > 0;
  const canSeeDonations = can("donations.view") || can("donations.edit");
  const canSeeGains = can("gains.view") || can("gains.edit");
  const canSeeExpenses = can("expenses.view") || can("expenses.edit");
  const canSeeTaxes = can("taxes.view") || can("taxes.edit");
  const canSeeEconomy =
    canSeeDonations || canSeeGains || canSeeExpenses || canSeeTaxes;

  async function handleLogout() {
    await logoutDiscord();
    await refresh();
    setView("dashboard");
  }

  // Si la vue courante devient invisible après changement de rôle, bascule
  if (view === "citizens" && !canSeeCitizens) setView("dashboard");
  if (view === "reports" && !canSeeReports) setView("dashboard");
  if (view === "research" && !canSeeResearch) setView("dashboard");
  if (view === "intel" && !canSeeIntel) setView("dashboard");
  if (view === "announcements" && !canSendAnnouncements) setView("dashboard");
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
        canSeeResearch={canSeeResearch}
        canSeeIntel={canSeeIntel}
        canSeeAnnouncements={canSendAnnouncements}
        canSeeEconomy={canSeeEconomy}
        dark={dark}
        onToggleDark={() => setDark((d) => !d)}
        onOpenAdmin={() => setAdminOpen(true)}
        onLogout={handleLogout}
      />

      <main className="flex-1">
        {view === "dashboard" && (
          <Dashboard
            key={`dash-${adminVersion}`}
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
        {view === "research" && canSeeResearch && (
          <ResearchPage
            currentUserId={me.user.discord_id}
            canCreate={canCreateResearch}
            canManage={canManageResearch}
          />
        )}
        {view === "intel" && canSeeIntel && (
          <IntelPage
            canCreate={canCreateIntel}
            canViewAll={canViewAllIntel}
            canManage={canManageIntel}
          />
        )}
        {view === "notes" && (
          <NotesPage
            canEditNation={canEditNationNotes}
            canViewCouncil={canViewCouncilNotes}
            canEditCouncil={canEditCouncilNotes}
          />
        )}
        {view === "library" && (
          <LibraryPage
            isSuper={me.isSuper}
            canManageLocks={me.isSuper || can("manage_users")}
            refreshKey={adminVersion}
          />
        )}
        {view === "announcements" && canSendAnnouncements && (
          <AnnouncementsPage allowedChannels={allowedAnnouncementChannels} />
        )}
        {view === "economy" && canSeeEconomy && (
          <EconomyPage
            ranks={ranks}
            canSeeDonations={canSeeDonations}
            canEditDonations={can("donations.edit")}
            canSeeGains={canSeeGains}
            canEditGains={can("gains.edit")}
            canSeeExpenses={canSeeExpenses}
            canEditExpenses={can("expenses.edit")}
            canSeeTaxes={canSeeTaxes}
            canEditTaxes={can("taxes.edit")}
          />
        )}
      </main>

      {(me.isSuper || can("manage_users") || can("citizens.edit")) && (
        <PendingAccessWidget
          refreshKey={adminVersion}
          onApproved={() => setAdminVersion((v) => v + 1)}
        />
      )}

      {(me.isSuper || can("logs.view")) && <LogsWidget />}

      <ScrollControls />

      <AnimatePresence>
        {claimOptions && claimOptions.length > 0 && !claimDismissed && (
          <ClaimSkybornModal
            username={me.user.username}
            options={claimOptions}
            ranks={ranks}
            onClose={() => setClaimDismissed(true)}
            onClaimed={async () => {
              setClaimOptions(null);
              await refresh();
              setAdminVersion((v) => v + 1);
            }}
          />
        )}
      </AnimatePresence>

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

      <ToastHost />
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

function PendingAccessGate({
  user,
  onRefresh,
  onLogout,
}: {
  user: { discord_id: string; username: string; avatar: string | null };
  onRefresh: () => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const [checking, setChecking] = useState(false);
  const [reqState, setReqState] = useState<AccessRequestState | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [customName, setCustomName] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const s = await fetchAccessRequest();
      if (!cancelled && s) {
        setReqState(s);
        if (s.requested_citizen_id) {
          setSelectedId(s.requested_citizen_id);
        } else if (s.requested_name) {
          setSelectedId("__custom__");
          setCustomName(s.requested_name);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmitIdentity(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    if (!selectedId) {
      setError("Choisis ton nom dans la liste (ou indique-le).");
      return;
    }
    if (selectedId === "__custom__" && !customName.trim()) {
      setError("Écris ton nom de Skyborn.");
      return;
    }
    setSaving(true);
    const res = await submitAccessRequest(
      selectedId === "__custom__"
        ? { custom_name: customName.trim() }
        : { citizen_id: selectedId },
    );
    setSaving(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    const chosenLabel =
      selectedId === "__custom__"
        ? customName.trim()
        : (reqState?.available.find((a) => a.id === selectedId)?.name ??
          "ton profil");
    setSavedMsg(`Demande enregistrée pour « ${chosenLabel} » !`);
  }

  async function handleCheck() {
    setChecking(true);
    await onRefresh();
    setChecking(false);
  }

  return (
    <div className="flex-1 grid place-items-center px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="card max-w-md w-full p-8 text-center"
      >
        <div className="h-14 w-14 mx-auto rounded-full bg-amber-100 border border-amber-300 grid place-items-center text-amber-800">
          <Clock className="h-7 w-7" />
        </div>
        <h1 className="mt-4 font-display text-2xl text-sky-gradient tracking-wider">
          Accès en attente
        </h1>
        <p className="mt-2 text-sm text-ink-soft">
          Connecté en tant que{" "}
          <strong className="text-ink">{user.username}</strong>.
        </p>
        <hr className="section-divider" />
        <p className="text-sm text-ink-soft leading-relaxed mb-4">
          Indique qui tu es pour que le Haut Conseil puisse valider ton accès et
          relier ta fiche directement :
        </p>

        <form onSubmit={handleSubmitIdentity} className="space-y-3 text-left mb-5">
          <div>
            <label className="label">Ton nom de Skyborn</label>
            <select
              className="select"
              value={selectedId}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setSavedMsg(null);
              }}
            >
              <option value="">— Sélectionner mon nom —</option>
              {(reqState?.available ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
              <option value="__custom__">Je ne suis pas encore dans la liste…</option>
            </select>
          </div>

          {selectedId === "__custom__" && (
            <div>
              <label className="label">Nom RP de ton personnage</label>
              <input
                className="input"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Ex: Aria Ventclair"
              />
            </div>
          )}

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
              {error}
            </div>
          )}
          {savedMsg && (
            <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-300 rounded-lg p-2">
              {savedMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={saving || !selectedId}
            className="btn-gold w-full justify-center text-sm"
          >
            <UserCheck className="h-4 w-4" />
            <span>
              {saving
                ? "Enregistrement…"
                : savedMsg || reqState?.requested_citizen_id || reqState?.requested_name
                  ? "Mettre à jour ma demande"
                  : "Envoyer ma demande"}
            </span>
          </button>
        </form>

        <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2 border-t border-sky-200/70">
          <button
            type="button"
            onClick={handleCheck}
            disabled={checking}
            className="btn-primary justify-center text-sm"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />
            <span>{checking ? "Vérification…" : "Vérifier mon accès"}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="btn-ghost justify-center text-sm"
          >
            <LogOut className="h-4 w-4" />
            <span>Se déconnecter</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function ClaimSkybornModal({
  username,
  options,
  ranks,
  onClose,
  onClaimed,
}: {
  username: string;
  options: UnlinkedCitizenOption[];
  ranks: RankInfo[];
  onClose: () => void;
  onClaimed: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = search.trim()
    ? options.filter((o) =>
        o.name.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : options;

  async function handleConfirm() {
    if (!selectedId) {
      setError("Sélectionne ton nom dans la liste.");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await claimCitizen(selectedId);
    if ("error" in res) {
      setError(res.error);
      setSaving(false);
      return;
    }
    await onClaimed();
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-sky-900/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 20, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.95, y: 20, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="card relative w-full max-w-lg max-h-[90vh] flex flex-col p-0"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-full text-sky-700/70 hover:bg-sky-50 z-10"
        >
          <X className="h-4 w-4" />
        </button>

        <header className="px-6 pt-6 pb-4 border-b border-sky-200">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-gold-700" />
            <h2 className="font-display text-2xl text-sky-gradient tracking-wider">
              Bienvenue sur Skylis, {username} !
            </h2>
          </div>
          <p className="text-sm text-ink-soft mt-1">
            Ton compte Discord n'est pas encore associé à une fiche Skyborn.
            Choisis ton nom dans la liste ci-dessous pour relier ton profil :
          </p>
        </header>

        <div className="flex-1 min-h-0 overflow-auto p-6 space-y-3 fancy-scroll">
          {options.length > 5 && (
            <input
              type="search"
              className="input"
              placeholder="Rechercher ton nom…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoFocus
            />
          )}

          <div className="space-y-1.5 max-h-64 overflow-auto pr-1 fancy-scroll">
            {filtered.length === 0 ? (
              <div className="text-center text-sm italic text-ink-soft py-4">
                Aucun nom ne correspond à ta recherche.
              </div>
            ) : (
              filtered.map((o) => {
                const rank = getRank(ranks, o.rank_id);
                const selected = selectedId === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSelectedId(o.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition-all ${
                      selected
                        ? "bg-sky-100 border-sky-500 ring-2 ring-sky-500/40 font-semibold"
                        : "bg-white/70 border-sky-200/80 hover:border-sky-400"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm text-ink truncate">{o.name}</div>
                      {o.title && (
                        <div className="text-xs text-ink-soft">{o.title}</div>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs border shrink-0 ${getRankBadgeClass(rank.color)}`}
                    >
                      {rank.name}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
              {error}
            </div>
          )}
        </div>

        <footer className="px-6 py-4 border-t border-sky-200 flex items-center justify-between gap-2">
          <button type="button" onClick={onClose} className="btn-ghost text-sm">
            Je ne suis pas dans la liste
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!selectedId || saving}
            className="btn-primary text-sm"
          >
            <UserCheck className="h-4 w-4" />
            <span>{saving ? "Association…" : "C'est moi !"}</span>
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
}
