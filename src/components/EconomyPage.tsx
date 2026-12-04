import { useEffect, useState } from "react";
import { Coins, HandCoins, Sparkles } from "lucide-react";
import { DonationsPage } from "./DonationsPage";
import { GainsPage } from "./GainsPage";
import { ExpensesPage } from "./ExpensesPage";

export type EconomyTab = "donations" | "gains" | "expenses";

interface Props {
  canSeeDonations: boolean;
  canEditDonations: boolean;
  canSeeGains: boolean;
  canEditGains: boolean;
  canSeeExpenses: boolean;
  canEditExpenses: boolean;
}

export function EconomyPage({
  canSeeDonations,
  canEditDonations,
  canSeeGains,
  canEditGains,
  canSeeExpenses,
  canEditExpenses,
}: Props) {
  const firstAvailable: EconomyTab = canSeeDonations
    ? "donations"
    : canSeeGains
      ? "gains"
      : "expenses";

  const [tab, setTab] = useState<EconomyTab>(firstAvailable);

  useEffect(() => {
    if (tab === "donations" && !canSeeDonations) setTab(firstAvailable);
    if (tab === "gains" && !canSeeGains) setTab(firstAvailable);
    if (tab === "expenses" && !canSeeExpenses) setTab(firstAvailable);
  }, [tab, canSeeDonations, canSeeGains, canSeeExpenses, firstAvailable]);

  return (
    <div>
      {/* Sous-navigation Économie */}
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-5">
        <div className="inline-flex items-center flex-wrap gap-1.5 p-1.5 rounded-xl bg-white/70 border border-sky-200/80 shadow-xs">
          {canSeeDonations && (
            <SubTabBtn
              active={tab === "donations"}
              onClick={() => setTab("donations")}
              icon={<HandCoins className="h-4 w-4" />}
              label="Dons"
            />
          )}
          {canSeeGains && (
            <SubTabBtn
              active={tab === "gains"}
              onClick={() => setTab("gains")}
              icon={<Sparkles className="h-4 w-4" />}
              label="Gains"
            />
          )}
          {canSeeExpenses && (
            <SubTabBtn
              active={tab === "expenses"}
              onClick={() => setTab("expenses")}
              icon={<Coins className="h-4 w-4" />}
              label="Dépenses"
            />
          )}
        </div>
      </div>

      {tab === "donations" && canSeeDonations && (
        <DonationsPage canEdit={canEditDonations} />
      )}
      {tab === "gains" && canSeeGains && <GainsPage canEdit={canEditGains} />}
      {tab === "expenses" && canSeeExpenses && (
        <ExpensesPage canEdit={canEditExpenses} />
      )}
    </div>
  );
}

function SubTabBtn({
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
      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-display tracking-wider transition-colors ${
        active
          ? "bg-sky-700 text-white shadow-xs"
          : "text-sky-800 hover:bg-sky-50"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
