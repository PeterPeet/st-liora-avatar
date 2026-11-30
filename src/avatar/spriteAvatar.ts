import type { Avatar, VoiceFrame } from "./types";
import type { Emotion } from "../protocol";
import { SyllableDetector } from "./syllables";

/** manifest.json as written by tools/sprites/build.py. */
interface SpriteManifest {
  width: number;
  height: number;
  emotions: Record<string, Record<string, string>>;
}

type Eyes = "open" | "closed";
type Mouth = "closed" | "half" | "open";

/** How long (s) the half-open mouth is shown when opening/closing, if the set has one. */
const HALF_STEP = 0.03;
/** Below this intensity the face stays neutral. */
const MIN_INTENSITY = 0.25;
const FADE_MS = 160;

/**
 * 2D avatar made of pixel-aligned images (visual novel style).
 * Per emotion there are images for eyes open/closed × mouth closed/(half)/open.
 * The mouth follows syllables (SyllableDetector). If the set has a half-open mouth,
 * it is shown briefly as an in-between frame when opening and closing.
 * Emotion changes cross-fade; mouth and blinking switch instantly.
 */
export class SpriteAvatar implements Avatar {
  private stage = document.createElement("div");
  private front = document.createElement("img");
  private back = document.createElement("img");
  private manifest!: SpriteManifest;
  private images = new Map<string, HTMLImageElement>();

  private emotion = "neutral";
  private mouth: Mouth = "closed";
  private syllables = new SyllableDetector();
  private halfUntil = 0;
  private current = "";
  private time = 0;
  private nextBlink = 2;
  private blinkT = -1;

  constructor(container: HTMLElement, private baseUrl: string) {
    this.stage.className = "sprite-stage";
    this.back.className = "sprite back";
    this.front.className = "sprite front";
    // Decorative images: an empty alt avoids the broken-image icon while loading.
    this.back.alt = this.front.alt = "";
    this.stage.append(this.front, this.back);
    container.appendChild(this.stage);
  }

  /** Loads the manifest and pre-decodes all images so switching has no delay. */
  async load(): Promise<void> {
    const res = await fetch(`${this.baseUrl}/manifest.json`);
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) {
      throw new Error(`No sprite set at ${this.baseUrl} (manifest.json missing)`);
    }
    this.manifest = (await res.json()) as SpriteManifest;
    if (!this.manifest.emotions.neutral) throw new Error("A sprite set needs at least 'neutral'");
    this.stage.style.aspectRatio = `${this.manifest.width} / ${this.manifest.height}`;

    const files = Object.values(this.manifest.emotions).flatMap((e) => Object.values(e));
    await Promise.all(
      files.map(async (file) => {
        const img = new Image();
        img.src = `${this.baseUrl}/${file}`;
        await img.decode();
        this.images.set(file, img);
      }),
    );
    this.show(this.frame(), false);
  }

  /** Emotions contained in the sprite set. */
  get emotions(): string[] {
    return Object.keys(this.manifest?.emotions ?? {});
  }

  setEmotion(emotion: Emotion, intensity: number): void {
    const wanted = intensity < MIN_INTENSITY ? "neutral" : emotion;
    const next = this.manifest.emotions[wanted] ? wanted : "neutral";
    if (next !== wanted) console.info(`No sprites for "${wanted}", showing neutral`);
    this.emotion = next;
  }

  update(delta: number, voice: VoiceFrame): void {
    this.time += delta;
    const frames = this.manifest?.emotions[this.emotion];
    if (!frames) return;

    // Mouth: open on syllables, closed in gaps. Briefly "half" on each change, if available.
    const wasOpen = this.syllables.open;
    const open = this.syllables.update(delta, voice.rms);
    if (open !== wasOpen) this.halfUntil = this.time + HALF_STEP;
    this.mouth = this.time < this.halfUntil && frames["eyes-open_mouth-half"] ? "half" : open ? "open" : "closed";

    // Blink at random intervals (2–6 s), 0.15 s long.
    if (this.blinkT < 0 && this.time >= this.nextBlink) this.blinkT = 0;
    if (this.blinkT >= 0) {
      this.blinkT += delta;
      if (this.blinkT >= 0.15) {
        this.blinkT = -1;
        this.nextBlink = this.time + 2 + Math.random() * 4;
      }
    }

    // Breathing: a very slight rise, pivoting at the bottom.
    const breath = Math.sin(this.time * Math.PI * 2 * 0.25);
    this.stage.style.transform = `translateY(${(-breath * 1.5).toFixed(2)}px) scaleY(${(1 + breath * 0.003).toFixed(4)})`;

    const file = this.frame();
    if (file !== this.current) {
      const emotionChanged = !this.current.startsWith(`${this.emotion}_`);
      this.show(file, emotionChanged);
    }
  }

  /** Best available image for emotion, eyes and mouth. Missing variants fall back. */
  private frame(): string {
    const frames = this.manifest.emotions[this.emotion];
    const eyes: Eyes = this.blinkT >= 0 ? "closed" : "open";
    const mouths: Mouth[] =
      this.mouth === "open" ? ["open", "half", "closed"] : this.mouth === "half" ? ["half", "open", "closed"] : ["closed"];
    for (const e of eyes === "closed" ? (["closed", "open"] as Eyes[]) : (["open"] as Eyes[])) {
      for (const m of mouths) {
        const file = frames[`eyes-${e}_mouth-${m}`];
        if (file) return file;
      }
    }
    return Object.values(frames)[0];
  }

  private show(file: string, crossfade: boolean): void {
    const url = this.images.get(file)?.src ?? `${this.baseUrl}/${file}`;
    if (crossfade && this.current) {
      // Put the old image on top and fade it out; the new one lies underneath.
      this.back.style.transition = "none";
      this.back.src = this.front.src;
      this.back.style.opacity = "1";
      void this.back.offsetWidth; // restart the transition
      this.back.style.transition = `opacity ${FADE_MS}ms ease-out`;
      this.back.style.opacity = "0";
    }
    this.front.src = url;
    this.current = file;
  }
}
