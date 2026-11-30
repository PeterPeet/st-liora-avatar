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
export class SpeechTap {
  private phaseStart = 0;
  private wasSpeaking = false;

  /** Syllables per second of the artificial rhythm. */
  static RATE = 4.5;

  constructor() {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const originalSpeak = synth.speak.bind(synth);
    synth.speak = (utterance: SpeechSynthesisUtterance) => {
      utterance.addEventListener("boundary", (e) => {
        if (e.name === "word") this.phaseStart = performance.now();
      });
      originalSpeak(utterance);
    };
  }

  get speaking(): boolean {
    const synth = window.speechSynthesis;
    return !!synth && synth.speaking && !synth.paused;
  }

  /** Artificial level: syllable waves, 0 in silence. */
  rms(): number {
    const speaking = this.speaking;
    if (speaking && !this.wasSpeaking) this.phaseStart = performance.now();
    this.wasSpeaking = speaking;
    if (!speaking) return 0;
    const t = (performance.now() - this.phaseStart) / 1000;
    return 0.04 + 0.2 * Math.max(0, Math.sin(2 * Math.PI * SpeechTap.RATE * t + Math.PI / 2));
  }
}
