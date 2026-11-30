import type { Emotion } from "../protocol";

/** Voice in one frame, delivered by the lip sync. */
export interface VoiceFrame {
  /** Smoothed mouth opening 0..1. */
  mouth: number;
  /** Unsmoothed RMS level of the audio, 0 in silence. */
  rms: number;
}

/** Common interface for the VRM and sprite avatars. */
export interface Avatar {
  /** Set the emotion. intensity 0..1; the sprite avatar only distinguishes "weak" and "clear". */
  setEmotion(emotion: Emotion, intensity: number): void;
  /** Once per frame. */
  update(delta: number, voice: VoiceFrame): void;
  /** Play a gesture (only avatars with a body, e.g. VRM). false = unknown. */
  gesture?(name: string): boolean;
  /** Available gestures: name → display label. */
  readonly gestures?: Record<string, string>;
}
