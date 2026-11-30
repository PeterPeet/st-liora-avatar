// src/avatar/syllables.ts
/**
* Detects syllables in the level signal so a sprite mouth opens and closes.
*
* A fixed threshold is not enough: TTS voices are loud almost all the time, so
* the mouth would stay open for the whole sentence. Instead, the current level
* (fast smoothing) is compared with the average of the last ~0.3 s (slow
* smoothing): above average = syllable, below = gap. In addition, the mouth
* closes briefly after at most MAX_OPEN, as between two syllables.
*/
var SyllableDetector = class SyllableDetector {
	/** Minimum level; below this counts as silence. */
	static GATE = .02;
	/** Open when fast level > slow level × OPEN_RATIO. */
	static OPEN_RATIO = 1.05;
	/** Close when fast level < slow level × CLOSE_RATIO. */
	static CLOSE_RATIO = .85;
	/** Longest time open in one go (s). */
	static MAX_OPEN = .15;
	/** Shortest time closed and open (s), against flicker. */
	static MIN_CLOSED = .07;
	static MIN_OPEN = .06;
	fast = 0;
	slow = 0;
	forced = false;
	/** Is the mouth currently open? */
	open = false;
	/** Seconds since the last change. */
	held = 0;
	update(delta, rms) {
		const S = SyllableDetector;
		this.fast += (rms - this.fast) * Math.min(1, 30 * delta);
		this.slow += (rms - this.slow) * Math.min(1, 4 * delta);
		this.held += delta;
		if (this.open) {
			const gap = this.fast < S.GATE || this.fast < this.slow * S.CLOSE_RATIO;
			if (this.held >= S.MIN_OPEN && gap) this.set(false, false);
			else if (this.held >= S.MAX_OPEN) this.set(false, true);
		} else if (this.held >= S.MIN_CLOSED && this.fast > S.GATE) {
			if (this.forced || this.fast > this.slow * S.OPEN_RATIO) this.set(true, false);
		}
		if (rms === 0 && this.fast < S.GATE) this.forced = false;
		return this.open;
	}
	set(open, forced) {
		this.open = open;
		this.forced = forced;
		this.held = 0;
	}
};
// src/avatar/spriteAvatar.ts
/** How long (s) the half-open mouth is shown when opening/closing, if the set has one. */
var HALF_STEP = .03;
/** Below this intensity the face stays neutral. */
var MIN_INTENSITY = .25;
var FADE_MS = 160;
/**
* 2D avatar made of pixel-aligned images (visual novel style).
* Per emotion there are images for eyes open/closed × mouth closed/(half)/open.
* The mouth follows syllables (SyllableDetector). If the set has a half-open mouth,
* it is shown briefly as an in-between frame when opening and closing.
* Emotion changes cross-fade; mouth and blinking switch instantly.
*/
var SpriteAvatar = class {
	baseUrl;
	stage = document.createElement("div");
	front = document.createElement("img");
	back = document.createElement("img");
	manifest;
	images = /* @__PURE__ */ new Map();
	emotion = "neutral";
	mouth = "closed";
	syllables = new SyllableDetector();
	halfUntil = 0;
	current = "";
	time = 0;
	nextBlink = 2;
	blinkT = -1;
	constructor(container, baseUrl) {
		this.baseUrl = baseUrl;
		this.stage.className = "sprite-stage";
		this.back.className = "sprite back";
		this.front.className = "sprite front";
		this.back.alt = this.front.alt = "";
		this.stage.append(this.front, this.back);
		container.appendChild(this.stage);
	}
	/** Loads the manifest and pre-decodes all images so switching has no delay. */
	async load() {
		const res = await fetch(`${this.baseUrl}/manifest.json`);
		if (!res.ok || !res.headers.get("content-type")?.includes("json")) throw new Error(`No sprite set at ${this.baseUrl} (manifest.json missing)`);
		this.manifest = await res.json();
		if (!this.manifest.emotions.neutral) throw new Error("A sprite set needs at least 'neutral'");
		this.stage.style.aspectRatio = `${this.manifest.width} / ${this.manifest.height}`;
		const files = Object.values(this.manifest.emotions).flatMap((e) => Object.values(e));
		await Promise.all(files.map(async (file) => {
			const img = new Image();
			img.src = `${this.baseUrl}/${file}`;
			await img.decode();
			this.images.set(file, img);
		}));
		this.show(this.frame(), false);
	}
	/** Emotions contained in the sprite set. */
	get emotions() {
		return Object.keys(this.manifest?.emotions ?? {});
	}
	setEmotion(emotion, intensity) {
		const wanted = intensity < MIN_INTENSITY ? "neutral" : emotion;
		const next = this.manifest.emotions[wanted] ? wanted : "neutral";
		if (next !== wanted) console.info(`No sprites for "${wanted}", showing neutral`);
		this.emotion = next;
	}
	update(delta, voice) {
		this.time += delta;
		const frames = this.manifest?.emotions[this.emotion];
		if (!frames) return;
		const wasOpen = this.syllables.open;
		const open = this.syllables.update(delta, voice.rms);
		if (open !== wasOpen) this.halfUntil = this.time + HALF_STEP;
		this.mouth = this.time < this.halfUntil && frames["eyes-open_mouth-half"] ? "half" : open ? "open" : "closed";
		if (this.blinkT < 0 && this.time >= this.nextBlink) this.blinkT = 0;
		if (this.blinkT >= 0) {
			this.blinkT += delta;
			if (this.blinkT >= .15) {
				this.blinkT = -1;
				this.nextBlink = this.time + 2 + Math.random() * 4;
			}
		}
		const breath = Math.sin(this.time * Math.PI * 2 * .25);
		this.stage.style.transform = `translateY(${(-breath * 1.5).toFixed(2)}px) scaleY(${(1 + breath * .003).toFixed(4)})`;
		const file = this.frame();
		if (file !== this.current) {
			const emotionChanged = !this.current.startsWith(`${this.emotion}_`);
			this.show(file, emotionChanged);
		}
	}
	/** Best available image for emotion, eyes and mouth. Missing variants fall back. */
	frame() {
		const frames = this.manifest.emotions[this.emotion];
		const eyes = this.blinkT >= 0 ? "closed" : "open";
		const mouths = this.mouth === "open" ? [
			"open",
			"half",
			"closed"
		] : this.mouth === "half" ? [
			"half",
			"open",
			"closed"
		] : ["closed"];
		for (const e of eyes === "closed" ? ["closed", "open"] : ["open"]) for (const m of mouths) {
			const file = frames[`eyes-${e}_mouth-${m}`];
			if (file) return file;
		}
		return Object.values(frames)[0];
	}
	show(file, crossfade) {
		const url = this.images.get(file)?.src ?? `${this.baseUrl}/${file}`;
		if (crossfade && this.current) {
			this.back.style.transition = "none";
			this.back.src = this.front.src;
			this.back.style.opacity = "1";
			this.back.offsetWidth;
			this.back.style.transition = `opacity ${FADE_MS}ms ease-out`;
			this.back.style.opacity = "0";
		}
		this.front.src = url;
		this.current = file;
	}
};
// src/st/emotionMap.ts
/**
* SillyTavern detects 28 emotions (classifier or LLM); the sprite set has 6.
* Unknown labels (e.g. custom expressions) that match a sprite emotion's name
* are used as-is; everything else becomes neutral.
*/
var ST_TO_SPRITE = {
	neutral: "neutral",
	joy: "happy",
	amusement: "happy",
	excitement: "happy",
	love: "happy",
	gratitude: "happy",
	approval: "happy",
	admiration: "happy",
	optimism: "happy",
	pride: "happy",
	desire: "happy",
	relief: "relaxed",
	caring: "relaxed",
	anger: "angry",
	annoyance: "angry",
	disapproval: "angry",
	disgust: "angry",
	sadness: "sad",
	grief: "sad",
	remorse: "sad",
	disappointment: "sad",
	embarrassment: "sad",
	nervousness: "sad",
	fear: "sad",
	surprise: "surprised",
	realization: "surprised",
	confusion: "surprised",
	curiosity: "surprised"
};
var SPRITE_EMOTIONS = [
	"neutral",
	"happy",
	"angry",
	"sad",
	"relaxed",
	"surprised"
];
function mapExpression(label) {
	const key = label.trim().toLowerCase();
	if (SPRITE_EMOTIONS.includes(key)) return key;
	return ST_TO_SPRITE[key] ?? "neutral";
}
// src/st/classify.ts
/**
* Own emotion detection via SillyTavern's server endpoint /api/extra/classify
* (local go-emotions model, the same 28 labels as "Character Expressions").
*
* Needed because "Character Expressions" only classifies when the character has
* its own sprites there or default sprites are switched on.
*/
async function classifyText(text, headers) {
	const clean = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(-1e3);
	if (!clean) return null;
	try {
		const res = await fetch("/api/extra/classify", {
			method: "POST",
			headers,
			body: JSON.stringify({ text: clean })
		});
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		return (await res.json()).classification?.[0]?.label ?? null;
	} catch (err) {
		console.warn("[Liora Avatar] Classification failed", err);
		return null;
	}
}
// src/st/ttsTap.ts
var STEP = .01;
var RHYTHM = 4.5;
var TtsTap = class {
	elementId;
	element = null;
	envelopes = [];
	current = null;
	currentSrc = "";
	playStart = 0;
	constructor(elementId = "tts_audio") {
		this.elementId = elementId;
		const tap = this;
		const originalPlay = HTMLMediaElement.prototype.play;
		HTMLMediaElement.prototype.play = function() {
			if (this.id === tap.elementId) tap.onPlay(this);
			return originalPlay.call(this);
		};
	}
	/** Pre-analyse one sentence's audio (from TTS_AUDIO_READY). */
	async addAudio(blob) {
		try {
			const data = await blob.arrayBuffer();
			const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data);
			const pcm = buffer.getChannelData(0);
			const step = Math.round(buffer.sampleRate * STEP);
			const win = step * 2;
			const levels = new Float32Array(Math.ceil(pcm.length / step));
			for (let i = 0; i < levels.length; i++) {
				const start = i * step;
				let sum = 0;
				let n = 0;
				for (let j = start; j < Math.min(start + win, pcm.length); j++, n++) sum += pcm[j] * pcm[j];
				levels[i] = n ? Math.sqrt(sum / n) : 0;
			}
			this.envelopes.push({
				size: blob.size,
				levels
			});
			if (this.envelopes.length > 20) this.envelopes.shift();
		} catch (err) {
			console.info("[Liora Avatar] TTS format not decodable, mouth uses rhythm:", blob.type, err);
		}
	}
	onPlay(el) {
		this.element = el;
		const src = el.currentSrc || el.src;
		if (src === this.currentSrc) return;
		this.currentSrc = src;
		this.playStart = performance.now();
		this.current = this.match(src);
	}
	/**
	* Find the curve for the source just set, by the byte size of the data: URL
	* (SillyTavern plays exactly the Blob from TTS_AUDIO_READY as a data: URL).
	* Without an exact match, the rhythm fallback is better than someone else's curve.
	*/
	match(src) {
		if (!src.startsWith("data:")) return null;
		const b64 = src.slice(src.indexOf(",") + 1);
		const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
		const bytes = b64.length * 3 / 4 - padding;
		const i = this.envelopes.findIndex((e) => e.size === bytes);
		return i >= 0 ? this.envelopes.splice(i, 1)[0] : null;
	}
	/** Current level, 0 when nothing is being spoken. */
	rms() {
		const el = this.element;
		if (!el || el.paused || el.ended) return 0;
		if (!this.currentSrc.startsWith("data:") && !this.currentSrc.startsWith("blob:")) return 0;
		if (this.current) {
			const i = Math.floor(el.currentTime / STEP);
			return this.current.levels[i] ?? 0;
		}
		const t = (performance.now() - this.playStart) / 1e3;
		return .04 + .2 * Math.max(0, Math.sin(2 * Math.PI * RHYTHM * t + Math.PI / 2));
	}
	/** For troubleshooting: current state as an object. */
	status() {
		return {
			element: this.element?.id ?? null,
			playing: !!this.element && !this.element.paused,
			source: this.currentSrc.slice(0, 30),
			curve: this.current ? `${this.current.levels.length * STEP}s` : null,
			queued: this.envelopes.length,
			level: Number(this.rms().toFixed(3))
		};
	}
};
// src/st/speechTap.ts
/**
* Mouth movement for SillyTavern's "System" TTS provider (Web Speech API).
*
* There the operating system speaks directly; the page cannot reach the audio.
* speechSynthesis.speaking does tell whether something is being spoken, so an
* artificial level with a syllable rhythm is generated from it. It drives the
* same SyllableDetector as real audio.
*
* Deliberately not based on start/end events: browsers (Chrome in particular)
* fire them unreliably for speech synthesis. Word boundary events are only used
* when they arrive: then every word starts with a syllable.
*/
var SpeechTap = class SpeechTap {
	phaseStart = 0;
	wasSpeaking = false;
	/** Syllables per second of the artificial rhythm. */
	static RATE = 4.5;
	constructor() {
		const synth = window.speechSynthesis;
		if (!synth) return;
		const originalSpeak = synth.speak.bind(synth);
		synth.speak = (utterance) => {
			utterance.addEventListener("boundary", (e) => {
				if (e.name === "word") this.phaseStart = performance.now();
			});
			originalSpeak(utterance);
		};
	}
	get speaking() {
		const synth = window.speechSynthesis;
		return !!synth && synth.speaking && !synth.paused;
	}
	/** Artificial level: syllable waves, 0 in silence. */
	rms() {
		const speaking = this.speaking;
		if (speaking && !this.wasSpeaking) this.phaseStart = performance.now();
		this.wasSpeaking = speaking;
		if (!speaking) return 0;
		const t = (performance.now() - this.phaseStart) / 1e3;
		return .04 + .2 * Math.max(0, Math.sin(2 * Math.PI * SpeechTap.RATE * t + Math.PI / 2));
	}
};
// src/st/index.ts
var MODULE = "npcSpriteAvatar";
var LOG = "[Liora Avatar]";
var DEFAULTS = {
	enabled: true,
	character: "Liora",
	spriteSet: "liora",
	height: 70,
	side: "right",
	emotionSource: "classify"
};
var st = () => window.SillyTavern.getContext();
function settings() {
	const all = st().extensionSettings;
	const s = all[MODULE] ??= { ...DEFAULTS };
	for (const [k, v] of Object.entries(DEFAULTS)) if (s[k] === void 0) s[k] = v;
	return s;
}
var moduleUrl = import.meta.url;
var extensionBase = moduleUrl.slice(0, moduleUrl.lastIndexOf("/"));
var holder = document.createElement("div");
holder.id = "npc_sprite_avatar";
document.body.appendChild(holder);
var avatar = null;
var loadedSet = "";
var spriteUrl = (set) => /^(\/|https?:)/.test(set) ? set.replace(/\/$/, "") : `${extensionBase}/sprites/${set}`;
async function loadSprites() {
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
		if (set !== DEFAULTS.spriteSet) {
			console.info(LOG, `Falling back to the bundled sprite set "${DEFAULTS.spriteSet}"`);
			s.spriteSet = DEFAULTS.spriteSet;
			st().saveSettingsDebounced();
			const input = document.getElementById("npc_sa_set");
			if (input) input.value = s.spriteSet;
			await loadSprites();
		}
	}
}
function applyLayout() {
	const s = settings();
	holder.style.height = `${s.height}vh`;
	holder.dataset.side = s.side;
}
function visible() {
	const s = settings();
	return s.enabled && (!s.character || st().name2 === s.character);
}
var lastLabel = "";
function showLabel(label) {
	lastLabel = label;
	avatar?.setEmotion(mapExpression(label), 1);
}
/** Source "expressions": read the built-in extension's macro regularly. */
function pollExpression() {
	if (settings().emotionSource !== "expressions" || !avatar || !visible()) return;
	const label = st().substituteParams("{{lastExpression}}");
	if (!label || label === "{{lastExpression}}" || label === lastLabel) return;
	showLabel(label);
}
/** Source "classify": classify the latest character reply ourselves. */
var classifySeq = 0;
async function classifyLatest() {
	if (settings().emotionSource !== "classify" || !visible()) return;
	const msg = [...st().chat ?? []].reverse().find((m) => !m.is_user && !m.is_system && m.mes);
	if (!msg) return showLabel("neutral");
	const seq = ++classifySeq;
	const label = await classifyText(msg.mes, st().getRequestHeaders());
	if (label && seq === classifySeq) showLabel(label);
}
function renderSettings() {
	const s = settings();
	(document.getElementById("extensions_settings2") ?? document.getElementById("extensions_settings"))?.insertAdjacentHTML("beforeend", `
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
  </div>`);
	const $ = (id) => document.getElementById(id);
	const enabled = $("npc_sa_enabled");
	const character = $("npc_sa_character");
	const source = $("npc_sa_source");
	const set = $("npc_sa_set");
	const height = $("npc_sa_height");
	const heightVal = $("npc_sa_height_val");
	const side = $("npc_sa_side");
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
	enabled.addEventListener("change", () => (s.enabled = enabled.checked, save()));
	character.addEventListener("input", () => (s.character = character.value.trim(), save()));
	source.addEventListener("change", () => {
		s.emotionSource = source.value;
		lastLabel = "";
		save();
		classifyLatest();
	});
	set.addEventListener("change", () => (s.spriteSet = set.value.trim() || DEFAULTS.spriteSet, save(), void loadSprites()));
	height.addEventListener("input", () => (s.height = Number(height.value), heightVal.textContent = height.value, save()));
	side.addEventListener("change", () => (s.side = side.value, save()));
}
var tts = new TtsTap();
var speech = new SpeechTap();
function start() {
	renderSettings();
	applyLayout();
	loadSprites().then(() => classifyLatest());
	const { eventSource, eventTypes } = st();
	eventSource.on(eventTypes.CHAT_CHANGED, () => {
		lastLabel = "";
		avatar?.setEmotion("neutral", 1);
		classifyLatest();
	});
	if (eventTypes.TTS_AUDIO_READY) eventSource.on(eventTypes.TTS_AUDIO_READY, (data) => {
		const audio = data?.audio;
		if (audio instanceof Blob) tts.addAudio(audio);
	});
	for (const ev of [
		"CHARACTER_MESSAGE_RENDERED",
		"MESSAGE_SWIPED",
		"MESSAGE_EDITED"
	]) if (eventTypes[ev]) eventSource.on(eventTypes[ev], () => void classifyLatest());
	setInterval(pollExpression, 400);
	let last = performance.now();
	const frame = (now) => {
		const delta = Math.min((now - last) / 1e3, .1);
		last = now;
		const show = visible();
		holder.hidden = !show;
		if (show) avatar?.update(delta, {
			mouth: 0,
			rms: Math.max(tts.rms(), speech.rms())
		});
		requestAnimationFrame(frame);
	};
	requestAnimationFrame(frame);
}
Object.assign(globalThis, { lioraAvatar: {
	tts,
	speech,
	avatar: () => avatar,
	settings,
	lastLabel: () => lastLabel,
	classifyLatest
} });
if (window.SillyTavern) start();
else console.error(LOG, "SillyTavern.getContext() not found. Is this running inside SillyTavern?");
