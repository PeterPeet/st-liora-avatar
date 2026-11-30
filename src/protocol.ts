// Messages from the backend to the frontend. The backend sends one "utterance" per sentence.
// Game logic stays in the backend; the frontend only turns the fields into motion.

export const EMOTIONS = ["neutral", "happy", "angry", "sad", "relaxed", "surprised"] as const;
export type Emotion = (typeof EMOTIONS)[number];

export interface UtteranceMessage {
  type: "utterance";
  text: string;
  emotion?: Emotion;
  /** 0..1, strength of the facial expression. Default 1. */
  intensity?: number;
  /** Gesture name (VRM only): wave, nod, shake_head, bow, shrug, tilt_head. See avatar/gestures.ts. */
  gesture?: string;
  /** Base64-encoded WAV (without data: prefix). */
  audio?: string;
}

export type BackendMessage = UtteranceMessage;

export function parseMessage(raw: string): BackendMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const msg = data as Partial<UtteranceMessage>;
  if (msg.type !== "utterance" || typeof msg.text !== "string") return null;
  if (msg.emotion && !EMOTIONS.includes(msg.emotion)) msg.emotion = "neutral";
  return msg as UtteranceMessage;
}
