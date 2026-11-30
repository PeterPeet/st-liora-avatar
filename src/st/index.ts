/**
 * SillyTavern extension: shows the character as a talking 2D sprite avatar.
 * Made for Liora, the guild receptionist (character card by Aelthar Keldor).
 *
 * - Emotion: by default every character reply is classified via SillyTavern's
 *   /api/extra/classify; alternatively the {{lastExpression}} macro of the
 *   built-in "Character Expressions" extension. Mapped to six sprite emotions.
 * - Mouth: syllable detection on the TTS audio (audio providers) or on the
 *   speaking state of the "System" voice (Web Speech API).
 * - Blinking, breathing, cross-fades: shared with the standalone frontend (SpriteAvatar).
 *
 * Built with `npm run build:st` (frontend/) into sillytavern/index.js.
 */
import "./style.css";
import { SpriteAvatar } from "../avatar/spriteAvatar";
import { mapExpression } from "./emotionMap";
import { classifyText } from "./classify";
import { TtsTap } from "./ttsTap";
import { SpeechTap } from "./speechTap";

// Settings key kept from earlier versions so existing settings stay valid.
const MODULE = "npcSpriteAvatar";
const LOG = "[Liora Avatar]";

interface Settings {
  enabled: boolean;
  /** Only show for this character name. Empty = always. */
  character: string;
  /** Folder name under sprites/ in this extension, or a full path/URL. */
  spriteSet: string;
  /** Height in percent of the window height. */
  height: number;
  side: "left" | "center" | "right";
  /** classify: own classification per reply; expressions: {{lastExpression}}. */
  emotionSource: "classify" | "expressions";
}

const DEFAULTS: Settings = {
  enabled: true,
  character: "Liora",
  spriteSet: "liora",
  height: 70,
  side: "right",
  emotionSource: "classify",
};

// The small part of SillyTavern.getContext() this extension uses.
interface ChatMessage {
  mes: string;
  is_user?: boolean;
  is_system?: boolean;
}
interface StContext {
  extensionSettings: Record<string, unknown>;
  saveSettingsDebounced(): void;
  substituteParams(text: string): string;
  getRequestHeaders(): Record<string, string>;
  name2: string;
  chat: ChatMessage[];
  eventSource: { on(event: string, cb: (...args: unknown[]) => void): void };
  eventTypes: Record<string, string>;
}
declare global {
  interface Window {
    SillyTavern?: { getContext(): StContext };
  }
}

const st = () => window.SillyTavern!.getContext();

function settings(): Settings {
  const all = st().extensionSettings;
  const s = (all[MODULE] ??= { ...DEFAULTS }) as Record<string, unknown>;
  for (const [k, v] of Object.entries(DEFAULTS)) if (s[k] === undefined) s[k] = v;
  return s as unknown as Settings;
}

// This extension's folder, e.g. /scripts/extensions/third-party/st-liora-avatar.
// Deliberately not new URL(".", import.meta.url): Vite would inline that as an asset.
const moduleUrl = import.meta.url;
const extensionBase = moduleUrl.slice(0, moduleUrl.lastIndexOf("/"));

// --- Display -------------------------------------------------------------
const holder = document.createElement("div");
holder.id = "npc_sprite_avatar";
document.body.appendChild(holder);

let avatar: SpriteAvatar | null = null;
let loadedSet = "";

const spriteUrl = (set: string) =>
  /^(\/|https?:)/.test(set) ? set.replace(/\/$/, "") : `${extensionBase}/sprites/${set}`;

async function loadSprites(): Promise<void> {
  const s = settings();
  const set = s.spriteSet;
  if (set === loadedSet && avatar) return;
  holder.replaceChildren();
  avatar = null;
  const next = new SpriteAvatar(holder, spriteUrl(set));
  try {
    await next.load();
    avatar = next;
    loadedSet = set;
    console.info(LOG, `Sprites loaded: ${set} (${next.emotions.join(", ")})`);
  } catch (err) {
    console.error(LOG, err);
    holder.replaceChildren();
    loadedSet = "";
    // A sprite set from an older version (e.g. "npc") may no longer exist: fall back to the bundled one.
    if (set !== DEFAULTS.spriteSet) {
      console.info(LOG, `Falling back to the bundled sprite set "${DEFAULTS.spriteSet}"`);
      s.spriteSet = DEFAULTS.spriteSet;
      st().saveSettingsDebounced();
      const input = document.getElementById("npc_sa_set") as HTMLInputElement | null;
      if (input) input.value = s.spriteSet;
      await loadSprites();
    }
  }
}

function applyLayout(): void {
  const s = settings();
  holder.style.height = `${s.height}vh`;
  holder.dataset.side = s.side;
}

function visible(): boolean {
  const s = settings();
  return s.enabled && (!s.character || st().name2 === s.character);
}

// --- Emotion -------------------------------------------------------------
let lastLabel = "";

function showLabel(label: string): void {
  lastLabel = label;
  avatar?.setEmotion(mapExpression(label), 1);
}

/** Source "expressions": read the built-in extension's macro regularly. */
function pollExpression(): void {
  if (settings().emotionSource !== "expressions" || !avatar || !visible()) return;
  const label = st().substituteParams("{{lastExpression}}");
  if (!label || label === "{{lastExpression}}" || label === lastLabel) return;
  showLabel(label);
}

/** Source "classify": classify the latest character reply ourselves. */
let classifySeq = 0;
async function classifyLatest(): Promise<void> {
  if (settings().emotionSource !== "classify" || !visible()) return;
  const chat = st().chat ?? [];
  const msg = [...chat].reverse().find((m) => !m.is_user && !m.is_system && m.mes);
  if (!msg) return showLabel("neutral");
  const seq = ++classifySeq;
  const label = await classifyText(msg.mes, st().getRequestHeaders());
  // Only the result of the most recent request counts.
  if (label && seq === classifySeq) showLabel(label);
}

// --- Settings panel ------------------------------------------------------
function renderSettings(): void {
  const s = settings();
  const html = `
  <div class="npc-sprite-avatar-settings">
    <div class="inline-drawer">
      <div class="inline-drawer-toggle inline-drawer-header">
        <b>Liora – Talking Avatar</b>
        <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
      </div>
      <div class="inline-drawer-content">
        <label class="checkbox_label"><input type="checkbox" id="npc_sa_enabled"> <span>Enabled</span></label>
        <label for="npc_sa_character">Only for character (empty = all)</label>
        <input type="text" class="text_pole" id="npc_sa_character" placeholder="Name as shown in chat">
        <label for="npc_sa_source">Detect emotion via</label>
        <select id="npc_sa_source" class="text_pole">
          <option value="classify">own classification of each reply (recommended)</option>
          <option value="expressions">"Character Expressions" ({{lastExpression}})</option>
        </select>
        <label for="npc_sa_set">Sprite set (folder under sprites/ or full path)</label>
        <input type="text" class="text_pole" id="npc_sa_set">
        <label for="npc_sa_height">Height: <span id="npc_sa_height_val"></span> %</label>
        <input type="range" id="npc_sa_height" min="30" max="100" step="5">
        <label for="npc_sa_side">Position</label>
        <select id="npc_sa_side" class="text_pole"><option value="left">left</option><option value="center">center</option><option value="right">right</option></select>
        <small>The mouth follows the TTS output: syllable by syllable with audio providers (Edge, Kokoro, …), in word rhythm with the "System" provider.</small>
      </div>
    </div>
  </div>`;
  const target = document.getElementById("extensions_settings2") ?? document.getElementById("extensions_settings");
  target?.insertAdjacentHTML("beforeend", html);

  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const enabled = $<HTMLInputElement>("npc_sa_enabled");
  const character = $<HTMLInputElement>("npc_sa_character");
  const source = $<HTMLSelectElement>("npc_sa_source");
  const set = $<HTMLInputElement>("npc_sa_set");
  const height = $<HTMLInputElement>("npc_sa_height");
  const heightVal = $<HTMLSpanElement>("npc_sa_height_val");
  const side = $<HTMLSelectElement>("npc_sa_side");
  if (!enabled) return;

  enabled.checked = s.enabled;
  character.value = s.character;
  source.value = s.emotionSource;
  set.value = s.spriteSet;
  height.value = String(s.height);
  heightVal.textContent = String(s.height);
  side.value = s.side;

  const save = () => {
    st().saveSettingsDebounced();
    applyLayout();
  };
  enabled.addEventListener("change", () => ((s.enabled = enabled.checked), save()));
  character.addEventListener("input", () => ((s.character = character.value.trim()), save()));
  source.addEventListener("change", () => {
    s.emotionSource = source.value as Settings["emotionSource"];
    lastLabel = "";
    save();
    void classifyLatest();
  });
  set.addEventListener("change", () => ((s.spriteSet = set.value.trim() || DEFAULTS.spriteSet), save(), void loadSprites()));
  height.addEventListener("input", () => ((s.height = Number(height.value)), (heightVal.textContent = height.value), save()));
  side.addEventListener("change", () => ((s.side = side.value as Settings["side"]), save()));
}

// --- Start ---------------------------------------------------------------
// Install both taps right away, before TTS plays anything.
const tts = new TtsTap();
const speech = new SpeechTap();

function start(): void {
  renderSettings();
  applyLayout();
  void loadSprites().then(() => classifyLatest());

  const { eventSource, eventTypes } = st();
  eventSource.on(eventTypes.CHAT_CHANGED, () => {
    lastLabel = "";
    avatar?.setEmotion("neutral", 1);
    void classifyLatest();
  });
  // Pre-analyse every TTS sentence (loudness curve for the mouth).
  if (eventTypes.TTS_AUDIO_READY) {
    eventSource.on(eventTypes.TTS_AUDIO_READY, (data) => {
      const audio = (data as { audio?: unknown } | undefined)?.audio;
      if (audio instanceof Blob) void tts.addAudio(audio);
    });
  }
  // Re-classify new, swiped or edited replies.
  for (const ev of ["CHARACTER_MESSAGE_RENDERED", "MESSAGE_SWIPED", "MESSAGE_EDITED"]) {
    if (eventTypes[ev]) eventSource.on(eventTypes[ev], () => void classifyLatest());
  }
  setInterval(pollExpression, 400);

  let last = performance.now();
  const frame = (now: number) => {
    const delta = Math.min((now - last) / 1000, 0.1);
    last = now;
    const show = visible();
    holder.hidden = !show;
    if (show) avatar?.update(delta, { mouth: 0, rms: Math.max(tts.rms(), speech.rms()) });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// For troubleshooting in the browser console, e.g. lioraAvatar.tts.status()
Object.assign(globalThis, {
  lioraAvatar: { tts, speech, avatar: () => avatar, settings, lastLabel: () => lastLabel, classifyLatest },
});

if (window.SillyTavern) start();
else console.error(LOG, "SillyTavern.getContext() not found. Is this running inside SillyTavern?");
