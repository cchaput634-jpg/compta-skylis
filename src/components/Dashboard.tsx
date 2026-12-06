import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpCircle,
  Award,
  Coins,
  Crown,
  HandCoins,
  Landmark,
  Medal,
  Scale,
  ScrollText,
  Sparkles,
  Users as UsersIcon,
} from "lucide-react";
import { fetchMissions, fetchSummary, fetchTopDonors } from "@/lib/api";
import { getNextRank, getRank, getRankBadgeClass, type RankInfo } from "@/lib/ranks";
import type { Mission, Summary, TopDonor } from "@/types";
import type { View } from "./Nav";
import { Amount } from "./Amount";

interface Props {
  ranks: RankInfo[];
  onNavigate: (v: View) => void;
  canSeeCitizens: boolean;
  canSeeEconomy: boolean;
  canSeeDonations: boolean;
  canViewPoints: boolean;
  canManageMissions: boolean;
}

const nf = new Intl.NumberFormat("fr-FR");

export function Dashboard({
  ranks,
  onNavigate,
  canSeeCitizens,
  canSeeEconomy,
  canSeeDonations,
  canViewPoints,
  canManageMissions,
}: Props) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [topDonors, setTopDonors] = useState<TopDonor[] | null>(null);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [s, t, m] = await Promise.all([
        fetchSummary(),
        canSeeDonations ? fetchTopDonors(10) : Promise.resolve([]),
        fetchMissions(),
      ]);
      if (!cancelled) {
        setSummary(s);
        setTopDonors(t);
        setMissions(m);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canSeeDonations]);

  const myCitizen = summary?.myProfile?.citizen ?? null;
  const myRoles = summary?.myProfile?.roles ?? [];
  const myRank = myCitizen ? getRank(ranks, myCitizen.rank_id) : null;
  const myNextRank = myCitizen ? getNextRank(ranks, myCitizen.rank_id) : null;

  const activeMissions = missions.filter(
    (m) => m.status === "open" || m.status === "in_progress",
  );

  return (
    <section className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6 space-y-6">
      <div>
        <h1 className="font-display text-3xl text-sky-gradient tracking-wider title-shimmer">
          Skylis — Tableau de bord
        </h1>
        <p className="text-ink-soft italic mt-1">
          Portail des Skyborns · Membres, Missions & Économie.
        </p>
      </div>

      {/* Profil personnel du Skyborn connecté */}
      {!loading && (myCitizen || myRoles.length > 0) && (
        <div className="card-gold p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <Award className="h-5 w-5 text-gold-700" />
              <span className="font-display text-xl text-sky-900">
                {myCitizen ? myCitizen.name : "Profil Skyborn"}
              </span>
              {myRank && (
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs border ${getRankBadgeClass(myRank.color)}`}
                >
                  {myRank.name}
                </span>
              )}
              {myRoles.map((r) => (
                <span key={r} className="badge-gold badge text-xs">
                  {r}
                </span>
              ))}
            </div>
            {myCitizen && (
              <div className="text-sm text-ink-soft flex items-center gap-3 flex-wrap">
                <span>
                  {myCitizen.missions_completed} mission
                  {myCitizen.missions_completed > 1 ? "s" : ""} terminée
                  {myCitizen.missions_completed > 1 ? "s" : ""}
                </span>
                {myRank && myRank.unlocks && myRank.unlocks !== "—" && (
                  <span>· {myRank.unlocks}</span>
                )}
              </div>
            )}
          </div>

          {canViewPoints && myCitizen && myCitizen.points !== null && (
            <div className="text-left sm:text-right shrink-0">
              <div className="font-display text-2xl text-gold-gradient">
                {nf.format(myCitizen.points)} pts
              </div>
              {myCitizen.rank_status === "eligible" && myNextRank && (
                <div className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1">
                  <ArrowUpCircle className="h-3.5 w-3.5" />
                  Éligible → {myNextRank.name}
                </div>
              )}
              {myCitizen.rank_status === "demote" && (
                <div className="text-xs text-red-700 font-medium inline-flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  À rétrograder
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Cartes de synthèse Nation & Économie */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {canSeeCitizens && (
          <StatCard
            icon={<UsersIcon className="h-5 w-5" />}
            label="Skyborns inscrits"
            value={
              loading ? "…" : summary?.citizens ? String(summary.citizens.n) : "—"
            }
            tone="sky"
            onClick={() => onNavigate("citizens")}
          />
        )}

        <StatCard
          icon={<ScrollText className="h-5 w-5" />}
          label={canManageMissions ? "Missions actives" : "Mes missions actives"}
          value={
            loading
              ? "…"
              : canManageMissions
                ? String(
                    (summary?.missions?.open ?? 0) +
                      (summary?.missions?.in_progress ?? 0),
                  )
                : String(summary?.missions?.my_active ?? 0)
          }
          sub={
            canManageMissions && summary?.missions
              ? `${summary.missions.completed} terminée${summary.missions.completed > 1 ? "s" : ""}`
              : undefined
          }
          tone="sky"
          onClick={() => onNavigate("missions")}
        />

        {canViewPoints && summary?.rankAlerts && (
          <StatCard
            icon={<Award className="h-5 w-5" />}
            label="Alertes de rang"
            value={
              loading
                ? "…"
                : `${summary.rankAlerts.eligible} éligible${summary.rankAlerts.eligible > 1 ? "s" : ""}`
            }
            sub={
              summary.rankAlerts.demote > 0
                ? `${summary.rankAlerts.demote} à rétrograder`
                : "Aucune rétrogradation"
            }
            tone={summary.rankAlerts.demote > 0 ? "red" : "gold"}
            onClick={() => onNavigate("citizens")}
          />
        )}

        {canSeeEconomy && summary?.balance != null && (
          <StatCard
            icon={<Scale className="h-5 w-5" />}
            label="Solde du Trésor"
            value={loading ? "…" : <Amount n={summary.balance} size="md" />}
            tone={summary.balance < 0 ? "red" : "gold"}
            onClick={() => onNavigate("economy")}
          />
        )}
      </div>

      {/* Détail économie si autorisé */}
      {canSeeEconomy &&
        (summary?.donations ||
          summary?.gains ||
          summary?.taxes ||
          summary?.expenses) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {summary?.donations && (
              <StatCard
                icon={<HandCoins className="h-5 w-5" />}
                label="Dons reçus"
                value={loading ? "…" : <Amount n={summary.donations.total} size="md" />}
                sub={`${summary.donations.n} enregistrement${summary.donations.n > 1 ? "s" : ""}`}
                tone="sky"
                onClick={() => onNavigate("economy")}
              />
            )}
            {summary?.gains && (
              <StatCard
                icon={<Sparkles className="h-5 w-5" />}
                label="Gains"
                value={loading ? "…" : <Amount n={summary.gains.total} size="md" />}
                sub={`${summary.gains.n} enregistrement${summary.gains.n > 1 ? "s" : ""}`}
                tone="sky"
                onClick={() => onNavigate("economy")}
              />
            )}
            {summary?.taxes && (
              <StatCard
                icon={<Landmark className="h-5 w-5" />}
                label="Impôts collectés"
                value={loading ? "…" : <Amount n={summary.taxes.total} size="md" />}
                sub={
                  summary.taxes.late_citizens > 0
                    ? `⚠ ${summary.taxes.late_citizens} membre${summary.taxes.late_citizens > 1 ? "s" : ""} en retard`
                    : `${summary.taxes.n} paiement${summary.taxes.n > 1 ? "s" : ""}`
                }
                tone={summary.taxes.late_citizens > 0 ? "red" : "sky"}
                onClick={() => onNavigate("economy")}
              />
            )}
            {summary?.expenses && (
              <StatCard
                icon={<Coins className="h-5 w-5" />}
                label="Dépenses"
                value={loading ? "…" : <Amount n={summary.expenses.total} size="md" />}
                sub={`${summary.expenses.n} enregistrement${summary.expenses.n > 1 ? "s" : ""}`}
                tone="sky"
                onClick={() => onNavigate("economy")}
              />
            )}
          </div>
        )}

      {/* Aperçu des missions en cours */}
      <div className="card p-6">
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-sky-700" />
            <h2 className="font-display text-xl text-sky-gradient tracking-wider">
              {canManageMissions ? "Missions en cours & ouvertes" : "Mes missions actives"}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("missions")}
            className="btn-ghost text-xs"
          >
            <span>Voir tout</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <hr className="section-divider" />
        {loading ? (
          <div className="text-center text-ink-soft py-4">Chargement…</div>
        ) : activeMissions.length === 0 ? (
          <div className="text-center text-ink-soft italic py-4 text-sm">
            Aucune mission active pour le moment.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeMissions.slice(0, 4).map((m) => (
              <div
                key={m.id}
                onClick={() => onNavigate("missions")}
                className="p-3.5 rounded-xl bg-white/75 border border-sky-200/80 hover:border-sky-400 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-sky-900 truncate">
                    {m.title}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 shrink-0">
                    {m.status === "in_progress" ? "En cours" : "Ouverte"}
                  </span>
                </div>
                {m.description && (
                  <p className="text-xs text-ink-soft line-clamp-2 mt-1">
                    {m.description}
                  </p>
                )}
                <div className="mt-2 flex items-center justify-between text-[11px] text-ink-soft">
                  <span>
                    {m.assignees.length > 0
                      ? m.assignees.map((a) => a.name).join(", ")
                      : "Non assignée"}
                  </span>
                  {canViewPoints && m.points_reward !== null && m.points_reward > 0 && (
                    <span className="font-display font-semibold text-sky-800">
                      +{nf.format(m.points_reward)} pts
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {canSeeDonations && (
        <TopDonorsCard donors={topDonors ?? []} loading={loading} />
      )}
    </section>
  );
}

/* Palette pour les tranches du donut : or → turquoise */
const SLICE_PALETTE = [
  "#d97706", "#f59e0b", "#fbbf24", "#fcd34d", "#fde68a",
  "#2dd4bf", "#14b8a6", "#0d9488", "#0f766e", "#115e59",
];

function TopDonorsCard({
  donors,
  loading,
}: {
  donors: TopDonor[];
  loading: boolean;
}) {
  const grandTotal = donors.reduce((s, d) => s + d.total, 0);
  return (
    <div className="card-gold p-6">
      <div className="flex items-center gap-2 mb-1">
        <Crown className="h-5 w-5 text-gold-700" />
        <h2 className="font-display text-xl text-gold-gradient tracking-wider">
          Meilleurs donateurs
        </h2>
      </div>
      <p className="text-ink-soft text-sm italic">
        Les plus généreuses âmes ayant soutenu la Nation.
      </p>
      <hr className="section-divider" />
      {loading ? (
        <div className="text-center text-ink-soft py-6">Chargement…</div>
      ) : donors.length === 0 ? (
        <div className="text-center py-6 text-ink-soft italic">
          Aucun don enregistré pour l'instant.
          <br />
          <span className="text-sm">
            Ajoute un premier don dans l'onglet « Dons » pour voir le classement
            apparaître.
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
          {/* Classement (gauche, 3/5) */}
          <ol className="space-y-2 lg:col-span-3">
            {donors.map((d, i) => {
              const share = grandTotal > 0 ? (d.total / grandTotal) * 100 : 0;
              const rank = i + 1;
              const color = SLICE_PALETTE[i % SLICE_PALETTE.length];
              return (
                <li
                  key={`${d.citizen_id ?? "label"}-${d.display_name ?? d.label ?? i}`}
                  className="flex items-center gap-3 p-2 rounded-lg hover:bg-white/70 transition-colors border-l-4"
                  style={{ borderLeftColor: color }}
                >
                  <RankBadge rank={rank} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-medium truncate">
                        {d.display_name ?? "(donateur retiré)"}
                      </span>
                      {d.title && (
                        <span className="badge-gold badge text-xs">
                          {d.title}
                        </span>
                      )}
                      {!d.citizen_id && d.label && (
                        <span className="text-xs italic text-ink-soft">
                          (libre)
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1.5 flex-1 bg-sky-100 rounded-full overflow-hidden min-w-20 max-w-xs">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(2, share)}%`,
                            backgroundColor: color,
                          }}
                        />
                      </div>
                      <span className="text-xs text-ink-soft whitespace-nowrap">
                        {share.toFixed(1)} % · {d.n} don{d.n > 1 ? "s" : ""}
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-display text-gold-gradient text-lg">
                    <Amount n={d.total} size="sm" />
                  </div>
                </li>
              );
            })}
          </ol>

          {/* Histogramme (droite, 2/5) */}
          <div className="lg:col-span-2 flex flex-col">
            <BarChart donors={donors} />
            <div className="mt-3 text-center">
              <div className="text-xs font-display uppercase tracking-wider text-ink-soft">
                Total des dons
              </div>
              <div className="font-display text-gold-gradient text-xl">
                <Amount n={grandTotal} size="md" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BarChart({ donors }: { donors: TopDonor[] }) {
  const maxAmount = Math.max(1, ...donors.map((d) => d.total));

  // Dimensions SVG
  const padLeft = 10;
  const padRight = 10;
  const padTop = 24; // place pour les montants au-dessus
  const padBottom = 36; // place pour les badges de rang
  const chartH = 180;
  const barGap = 8;
  const barW = Math.max(18, Math.floor((300 - padLeft - padRight) / donors.length) - barGap);
  const width = padLeft + padRight + donors.length * (barW + barGap) - barGap;
  const height = padTop + chartH + padBottom;

  const gridLines = [0, 0.25, 0.5, 0.75, 1];
  const nf = new Intl.NumberFormat("fr-FR");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto max-w-full"
      role="img"
      aria-label="Histogramme des dons par donateur"
    >
      <defs>
        <linearGradient id="rank-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fcd34d" />
          <stop offset="1" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id="rank-silver" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e2e8f0" />
          <stop offset="1" stopColor="#64748b" />
        </linearGradient>
        <linearGradient id="rank-bronze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#b45309" />
        </linearGradient>
      </defs>

      {/* Grille horizontale */}
      {gridLines.map((g) => {
        const y = padTop + chartH - g * chartH;
        return (
          <line
            key={g}
            x1={padLeft}
            x2={width - padRight}
            y1={y}
            y2={y}
            stroke="rgba(252, 211, 77, 0.3)"
            strokeDasharray={g === 0 ? undefined : "2 3"}
            strokeWidth={g === 0 ? 1.2 : 1}
          />
        );
      })}

      {donors.map((d, i) => {
        const h = (d.total / maxAmount) * chartH;
        const x = padLeft + i * (barW + barGap);
        const y = padTop + chartH - h;
        const color = SLICE_PALETTE[i % SLICE_PALETTE.length];
        const fullName = d.display_name ?? d.label ?? "—";
        const rank = i + 1;
        const cx = x + barW / 2;
        const badgeCy = padTop + chartH + 16;
        return (
          <g key={`${d.citizen_id ?? "label"}-${i}`}>
            {/* Montant au-dessus */}
            <text
              x={cx}
              y={y - 6}
              textAnchor="middle"
              className="fill-gold-800 font-display"
              style={{ fontSize: 11 }}
            >
              {nf.format(d.total)}
            </text>
            {/* La barre */}
            <rect
              x={x}
              y={y}
              width={barW}
              height={h}
              rx={3}
              fill={color}
              style={{ transition: "y 0.3s, height 0.3s" }}
            >
              <title>
                {`${rank}. ${fullName} : ${nf.format(d.total)} Couronnes (${d.n} don${d.n > 1 ? "s" : ""})`}
              </title>
            </rect>
            {/* Badge de rang en bas */}
            <RankBadgeSVG rank={rank} cx={cx} cy={badgeCy} />
          </g>
        );
      })}
    </svg>
  );
}

function RankBadgeSVG({
  rank,
  cx,
  cy,
}: {
  rank: number;
  cx: number;
  cy: number;
}) {
  const r = 11;
  if (rank === 1) {
    return (
      <g>
        <circle cx={cx} cy={cy} r={r} fill="url(#rank-gold)" />
        {/* Petite couronne */}
        <path
          d={`M ${cx - 5} ${cy - 1} L ${cx - 3.5} ${cy - 4} L ${cx - 1.5} ${cy - 1.5} L ${cx} ${cy - 5} L ${cx + 1.5} ${cy - 1.5} L ${cx + 3.5} ${cy - 4} L ${cx + 5} ${cy - 1} L ${cx + 4} ${cy + 3} L ${cx - 4} ${cy + 3} Z`}
          fill="white"
        />
      </g>
    );
  }
  if (rank === 2 || rank === 3) {
    const gradId = rank === 2 ? "rank-silver" : "rank-bronze";
    return (
      <g>
        <circle cx={cx} cy={cy} r={r} fill={`url(#${gradId})`} />
        {/* Étoile / médaille */}
        <path
          d={`M ${cx} ${cy - 5} L ${cx + 1.5} ${cy - 1.3} L ${cx + 5} ${cy - 1} L ${cx + 2.3} ${cy + 1.3} L ${cx + 3.2} ${cy + 5} L ${cx} ${cy + 3} L ${cx - 3.2} ${cy + 5} L ${cx - 2.3} ${cy + 1.3} L ${cx - 5} ${cy - 1} L ${cx - 1.5} ${cy - 1.3} Z`}
          fill="white"
        />
      </g>
    );
  }
  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="white"
        stroke="#5eead4"
        strokeWidth={1}
      />
      <text
        x={cx}
        y={cy + 4}
        textAnchor="middle"
        className="fill-sky-800"
        style={{ fontSize: 11, fontFamily: "Cinzel, Georgia, serif" }}
      >
        {rank}
      </text>
    </g>
  );
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <div className="h-9 w-9 shrink-0 grid place-items-center rounded-full bg-gradient-to-br from-gold-300 to-gold-600 text-white shadow-md shadow-gold-500/40">
        <Crown className="h-4 w-4" />
      </div>
    );
  }
  if (rank === 2) {
    return (
      <div className="h-9 w-9 shrink-0 grid place-items-center rounded-full bg-gradient-to-br from-slate-200 to-slate-400 text-slate-700 shadow-sm">
        <Medal className="h-4 w-4" />
      </div>
    );
  }
  if (rank === 3) {
    return (
      <div className="h-9 w-9 shrink-0 grid place-items-center rounded-full bg-gradient-to-br from-amber-400 to-amber-700 text-white shadow-sm">
        <Medal className="h-4 w-4" />
      </div>
    );
  }
  return (
    <div className="h-9 w-9 shrink-0 grid place-items-center rounded-full bg-white border border-sky-200 text-sky-800 font-display">
      {rank}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  sub,
  tone,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub?: string;
  tone: "sky" | "gold" | "red";
  onClick?: () => void;
}) {
  const cls =
    tone === "gold"
      ? "card-gold"
      : tone === "red"
        ? "card border-red-300/60"
        : "card";
  const valueCls =
    tone === "gold"
      ? "text-gold-gradient"
      : tone === "red"
        ? "text-red-700"
        : "text-sky-gradient";
  const iconCls =
    tone === "gold"
      ? "text-gold-700 bg-gold-100 border-gold-200"
      : tone === "red"
        ? "text-red-700 bg-red-100 border-red-200"
        : "text-sky-700 bg-sky-100 border-sky-200";
  return (
    <div
      onClick={onClick}
      className={`${cls} p-4 flex items-start gap-3 ${
        onClick ? "cursor-pointer hover:brightness-[0.99] transition-all" : ""
      }`}
    >
      <div
        className={`h-10 w-10 shrink-0 rounded-lg grid place-items-center border ${iconCls}`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-xs font-display tracking-wider uppercase text-ink-soft">
          {label}
        </div>
        <div className={`font-display text-2xl ${valueCls}`}>{value}</div>
        {sub && <div className="text-xs text-ink-soft mt-0.5">{sub}</div>}
      </div>
    </div>
  );
}
