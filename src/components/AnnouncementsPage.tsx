import { useEffect, useState } from "react";
import {
  Bookmark,
  CheckCircle2,
  Flame,
  Megaphone,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  createAnnouncementPreset,
  deleteAnnouncementPreset,
  fetchAnnouncementPresets,
  sendAnnouncement,
  updateAnnouncementPreset,
} from "@/lib/api";
import type {
  AnnouncementChannel,
  AnnouncementColor,
  AnnouncementPreset,
} from "@/types";
import { InlineConfirmButton, showToastMessage } from "./InlineConfirmButton";

const CHANNEL_OPTIONS: ReadonlyArray<{
  id: AnnouncementChannel;
  label: string;
  pingLabel: string;
  authorLine: string;
  emoji: string;
  defaultColor: AnnouncementColor;
}> = [
  {
    id: "citoyen",
    label: "Annonce Citoyen",
    pingLabel: "@Skyborn",
    authorLine: "✦ SKYLIS · ANNONCE CITOYEN",
    emoji: "📢",
    defaultColor: "sky",
  },
  {
    id: "nebuleuse",
    label: "Annonce Nébuleuse",
    pingLabel: "@Nébuleuse",
    authorLine: "✦ SKYLIS · MILICE DES NÉBULEUSES",
    emoji: "🛡️",
    defaultColor: "purple",
  },
  {
    id: "rituel",
    label: "Annonce Rituel",
    pingLabel: "@Skyborn",
    authorLine: "✦ SKYLIS · RITUEL DE LA NATION",
    emoji: "✨",
    defaultColor: "gold",
  },
];

const COLOR_OPTIONS: ReadonlyArray<{
  value: AnnouncementColor;
  label: string;
  dot: string;
  border: string;
}> = [
  {
    value: "sky",
    label: "Turquoise",
    dot: "bg-teal-400",
    border: "border-l-teal-400",
  },
  {
    value: "gold",
    label: "Or",
    dot: "bg-amber-400",
    border: "border-l-amber-400",
  },
  {
    value: "emerald",
    label: "Émeraude",
    dot: "bg-emerald-400",
    border: "border-l-emerald-400",
  },
  {
    value: "red",
    label: "Alerte",
    dot: "bg-red-500",
    border: "border-l-red-500",
  },
  {
    value: "purple",
    label: "Améthyste",
    dot: "bg-purple-400",
    border: "border-l-purple-400",
  },
];

interface Props {
  allowedChannels: AnnouncementChannel[];
}

export function AnnouncementsPage({ allowedChannels }: Props) {
  const visibleChannels = CHANNEL_OPTIONS.filter((ch) =>
    allowedChannels.includes(ch.id),
  );
  const firstChannel = visibleChannels[0]?.id ?? "citoyen";

  const [presets, setPresets] = useState<AnnouncementPreset[]>([]);
  const [loadingPresets, setLoadingPresets] = useState(true);

  const [channel, setChannel] = useState<AnnouncementChannel>(firstChannel);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [presetName, setPresetName] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [color, setColor] = useState<AnnouncementColor>(
    visibleChannels[0]?.defaultColor ?? "sky",
  );
  const [pingSkyborn, setPingSkyborn] = useState(true);

  useEffect(() => {
    if (!allowedChannels.includes(channel)) {
      setChannel(firstChannel);
    }
  }, [allowedChannels, channel, firstChannel]);

  const activeChannel =
    visibleChannels.find((c) => c.id === channel) ??
    visibleChannels[0] ??
    CHANNEL_OPTIONS[0];

  const channelPresets = presets.filter(
    (p) => (p.channel ?? "citoyen") === channel,
  );

  const [sending, setSending] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [sentBanner, setSentBanner] = useState<string | null>(null);

  async function refreshPresets() {
    setLoadingPresets(true);
    setPresets(await fetchAnnouncementPresets());
    setLoadingPresets(false);
  }

  useEffect(() => {
    void refreshPresets();
  }, []);

  function loadPreset(p: AnnouncementPreset) {
    setActivePresetId(p.id);
    setChannel(p.channel ?? "citoyen");
    setPresetName(p.name);
    setTitle(p.title);
    setContent(p.content);
    setColor(p.color);
    setSentBanner(null);
  }

  function resetDraft() {
    setActivePresetId(null);
    setPresetName("");
    setTitle("");
    setContent("");
    setColor(activeChannel.defaultColor);
    setSentBanner(null);
  }

  async function handleSavePreset() {
    const cleanName = presetName.trim() || title.trim();
    if (!cleanName || !title.trim() || !content.trim()) {
      showToastMessage(
        "Remplis au moins un titre et un message pour enregistrer un preset.",
      );
      return;
    }
    setSavingPreset(true);
    const res = activePresetId
      ? await updateAnnouncementPreset(activePresetId, {
          name: cleanName,
          channel,
          title: title.trim(),
          content: content.trim(),
          color,
        })
      : await createAnnouncementPreset({
          name: cleanName,
          channel,
          title: title.trim(),
          content: content.trim(),
          color,
        });
    setSavingPreset(false);
    if ("error" in res) {
      showToastMessage(res.error);
      return;
    }
    if ("id" in res) {
      setActivePresetId(res.id);
      setPresetName(cleanName);
    }
    showToastMessage(
      activePresetId ? "Preset mis à jour !" : "Preset enregistré !",
    );
    await refreshPresets();
  }

  async function handleDeletePreset(p: AnnouncementPreset) {
    await deleteAnnouncementPreset(p.id);
    if (activePresetId === p.id) {
      setActivePresetId(null);
      setPresetName("");
    }
    await refreshPresets();
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      showToastMessage("Le titre et le message sont requis.");
      return;
    }
    setSending(true);
    setSentBanner(null);
    const res = await sendAnnouncement({
      channel,
      title: title.trim(),
      content: content.trim(),
      color,
      ping_skyborn: pingSkyborn,
    });
    setSending(false);
    if ("error" in res) {
      showToastMessage(res.error);
      return;
    }
    setSentBanner(
      `Annonce envoyée dans le salon ${activeChannel.label} sur Discord !`,
    );
  }

  const activeColorMeta =
    COLOR_OPTIONS.find((c) => c.value === color) ?? COLOR_OPTIONS[0];

  return (
    <section className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-sky-gradient tracking-wider title-shimmer">
            Annonces Discord
          </h1>
          <p className="text-ink-soft italic mt-1">
            Rédige et envoie des annonces officielles sur Discord avec tes
            modèles enregistrés.
          </p>
        </div>
      </div>

      {/* Sélecteur de canal Discord (filtré par permissions du rôle) */}
      <div className="mt-4 inline-flex items-center flex-wrap gap-1.5 p-1.5 rounded-xl bg-white/70 border border-sky-200/80 shadow-xs">
        {visibleChannels.map((ch) => {
          const isActive = channel === ch.id;
          const Icon =
            ch.id === "nebuleuse"
              ? ShieldAlert
              : ch.id === "rituel"
                ? Flame
                : Megaphone;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setChannel(ch.id);
                setActivePresetId(null);
                setPresetName("");
                setColor(ch.defaultColor);
                setSentBanner(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-display tracking-wider transition-colors ${
                isActive
                  ? ch.id === "nebuleuse"
                    ? "bg-purple-700 text-white shadow-xs"
                    : ch.id === "rituel"
                      ? "bg-amber-600 text-white shadow-xs"
                      : "bg-sky-700 text-white shadow-xs"
                  : "text-sky-800 hover:bg-sky-50"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{ch.label}</span>
            </button>
          );
        })}
      </div>

      <hr className="section-divider" />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        {/* Éditeur + Aperçu (3/5) */}
        <form onSubmit={handleSend} className="lg:col-span-3 card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-display text-lg text-sky-gradient tracking-wider">
              Composer une annonce
            </h2>
            {(title || content || activePresetId) && (
              <button
                type="button"
                onClick={resetDraft}
                className="btn-ghost text-xs py-1"
              >
                Nouveau brouillon
              </button>
            )}
          </div>

          <div>
            <label className="label">Titre de l'annonce *</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Réunion politique de la Nation"
              required
            />
          </div>

          <div>
            <label className="label">Message *</label>
            <textarea
              className="textarea"
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Écris ton annonce ici (le formatage Discord **gras**, *italique*, > citation fonctionne)…"
              required
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <label className="label">Couleur de l'embed</label>
              <div className="flex flex-wrap gap-1.5">
                {COLOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setColor(opt.value)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-all ${
                      color === opt.value
                        ? "ring-2 ring-sky-500 border-sky-600 font-semibold"
                        : "border-sky-300/60 opacity-80 hover:opacity-100"
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${opt.dot}`} />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-sm cursor-pointer font-medium pt-2">
              <input
                type="checkbox"
                checked={pingSkyborn}
                onChange={(e) => setPingSkyborn(e.target.checked)}
                className="accent-sky-600 h-4 w-4"
              />
              <span>Taguer {activeChannel.pingLabel}</span>
            </label>
          </div>

          {/* Enregistrer en preset */}
          <div className="p-3 rounded-xl bg-white/60 border border-sky-200/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              className="input py-1.5 text-sm flex-1"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Nom du preset (ex: Annonce réunion, Événement…)"
            />
            <button
              type="button"
              disabled={savingPreset}
              onClick={handleSavePreset}
              className="btn-ghost text-xs py-2 justify-center shrink-0"
            >
              <Save className="h-3.5 w-3.5" />
              <span>
                {savingPreset
                  ? "Enregistrement…"
                  : activePresetId
                    ? "Mettre à jour le preset"
                    : "Enregistrer en preset"}
              </span>
            </button>
          </div>

          {/* Aperçu style Discord */}
          {(title.trim() || content.trim()) && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-display uppercase tracking-wider text-ink-soft">
                Aperçu Discord ({activeChannel.label})
              </div>
              <div className="rounded-xl bg-[#2b2d31] text-[#dbdee1] p-3.5 space-y-2 text-sm">
                {pingSkyborn && (
                  <div className="inline-block px-1.5 py-0.5 rounded bg-[#5865f2]/30 text-[#c9cdfb] text-xs font-medium">
                    {activeChannel.pingLabel}
                  </div>
                )}
                <div
                  className={`rounded-lg bg-[#1e1f22] border-l-4 ${activeColorMeta.border} p-3 space-y-1.5`}
                >
                  <div className="text-[11px] font-semibold text-teal-300">
                    {activeChannel.authorLine}
                  </div>
                  <div className="font-semibold text-white">
                    {activeChannel.emoji} {title || "Titre de l'annonce"}
                  </div>
                  <div className="text-xs text-[#dbdee1] whitespace-pre-line leading-relaxed">
                    {content || "Contenu de ton annonce…"}
                  </div>
                </div>
              </div>
            </div>
          )}

          {sentBanner && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{sentBanner}</span>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={sending}
              className="btn-gold px-5 py-2.5 text-sm"
            >
              <Send className="h-4 w-4" />
              <span>
                {sending
                  ? "Envoi sur Discord…"
                  : `Publier dans ${activeChannel.label}`}
              </span>
            </button>
          </div>
        </form>

        {/* Presets enregistrés (2/5) */}
        <aside className="lg:col-span-2 card-gold p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-gold-700" />
            <h2 className="font-display text-lg text-gold-gradient tracking-wider">
              Presets — {activeChannel.label} ({channelPresets.length})
            </h2>
          </div>
          <p className="text-xs text-ink-soft italic">
            Clique sur un preset de {activeChannel.label} pour le charger dans
            l'éditeur.
          </p>

          {loadingPresets ? (
            <div className="text-center text-ink-soft py-6 text-sm">
              Chargement…
            </div>
          ) : channelPresets.length === 0 ? (
            <div className="text-center text-ink-soft italic py-8 text-sm">
              <Sparkles className="h-6 w-6 mx-auto mb-2 opacity-50" />
              Aucun preset enregistré pour {activeChannel.label}.
            </div>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-auto pr-1 fancy-scroll">
              {channelPresets.map((p) => {
                const isSelected = activePresetId === p.id;
                const cMeta =
                  COLOR_OPTIONS.find((c) => c.value === p.color) ??
                  COLOR_OPTIONS[0];
                return (
                  <div
                    key={p.id}
                    onClick={() => loadPreset(p)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${
                      isSelected
                        ? "bg-sky-100 border-sky-500 ring-1 ring-sky-500/40"
                        : "bg-white/70 border-sky-200/80 hover:border-sky-400"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`h-2.5 w-2.5 rounded-full shrink-0 ${cMeta.dot}`}
                          />
                          <span className="font-display text-sm font-semibold text-sky-900 truncate">
                            {p.name}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-ink-soft shrink-0">
                            {CHANNEL_OPTIONS.find((ch) => ch.id === p.channel)
                              ?.label ?? "Annonce Citoyen"}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-ink mt-0.5 truncate">
                          {p.title}
                        </div>
                        <p className="text-xs text-ink-soft line-clamp-2 mt-0.5">
                          {p.content}
                        </p>
                      </div>
                      <div
                        className="shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <InlineConfirmButton
                          onConfirm={() => handleDeletePreset(p)}
                          className="btn-danger p-1.5"
                          title="Supprimer ce preset"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </InlineConfirmButton>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
