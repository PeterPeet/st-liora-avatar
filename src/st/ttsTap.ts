/**
 * Level of SillyTavern's speech output for the mouth, without touching the audio.
 *
 * Live analysis (MediaElementSource + AnalyserNode) does not work in Safari:
 * Safari only allows it after a direct click, but SillyTavern starts TTS on its
 * own. So this works in two steps instead:
 *
 * 1. TTS_AUDIO_READY delivers each sentence's audio as a Blob before it plays.
 *    An OfflineAudioContext (pure computation, no click needed) turns it into a
 *    loudness curve in 10 ms steps.
 * 2. On playback (wrapped play() of the "tts_audio" element) the matching curve
 *    is found by byte size; the level is read from the curve at the current
 *    playback position.
 *
 * If a format cannot be decoded, the mouth moves in an artificial syllable
 * rhythm while the audio plays (as with the System voice).
 */

interface Envelope {
  /** Size of the audio Blob in bytes, to find it again on playback. */
  size: number;
  /** RMS per 10 ms. */
  levels: Float32Array;
}

const STEP = 0.01; // seconds per curve point
const RHYTHM = 4.5; // syllables per second in the fallback rhythm

export class TtsTap {
  private element: HTMLMediaElement | null = null;
  private envelopes: Envelope[] = [];
  private current: Envelope | null = null;
  private currentSrc = "";
  private playStart = 0;

  constructor(private elementId = "tts_audio") {
    const tap = this;
    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (this.id === tap.elementId) tap.onPlay(this);
      return originalPlay.call(this);
    };
  }

  /** Pre-analyse one sentence's audio (from TTS_AUDIO_READY). */
  async addAudio(blob: Blob): Promise<void> {
    try {
      const data = await blob.arrayBuffer();
      const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data);
      const pcm = buffer.getChannelData(0);
      const step = Math.round(buffer.sampleRate * STEP);
      const win = step * 2; // 20 ms window
      const levels = new Float32Array(Math.ceil(pcm.length / step));
      for (let i = 0; i < levels.length; i++) {
        const start = i * step;
        let sum = 0;
        let n = 0;
        for (let j = start; j < Math.min(start + win, pcm.length); j++, n++) sum += pcm[j] * pcm[j];
        levels[i] = n ? Math.sqrt(sum / n) : 0;
      }
      this.envelopes.push({ size: blob.size, levels });
      if (this.envelopes.length > 20) this.envelopes.shift();
    } catch (err) {
      console.info("[Liora Avatar] TTS format not decodable, mouth uses rhythm:", blob.type, err);
    }
  }

  private onPlay(el: HTMLMediaElement): void {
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
  private match(src: string): Envelope | null {
    if (!src.startsWith("data:")) return null;
    const b64 = src.slice(src.indexOf(",") + 1);
    const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
    const bytes = (b64.length * 3) / 4 - padding;
    const i = this.envelopes.findIndex((e) => e.size === bytes);
    return i >= 0 ? this.envelopes.splice(i, 1)[0] : null;
  }

  /** Current level, 0 when nothing is being spoken. */
  rms(): number {
    const el = this.element;
    if (!el || el.paused || el.ended) return 0;
    if (!this.currentSrc.startsWith("data:") && !this.currentSrc.startsWith("blob:")) return 0; // e.g. silence.mp3
    if (this.current) {
      const i = Math.floor(el.currentTime / STEP);
      return this.current.levels[i] ?? 0;
    }
    // Fallback: syllable rhythm while the audio plays.
    const t = (performance.now() - this.playStart) / 1000;
    return 0.04 + 0.2 * Math.max(0, Math.sin(2 * Math.PI * RHYTHM * t + Math.PI / 2));
  }

  /** For troubleshooting: current state as an object. */
  status() {
    return {
      element: this.element?.id ?? null,
      playing: !!this.element && !this.element.paused,
      source: this.currentSrc.slice(0, 30),
      curve: this.current ? `${this.current.levels.length * STEP}s` : null,
      queued: this.envelopes.length,
      level: Number(this.rms().toFixed(3)),
    };
  }
}
