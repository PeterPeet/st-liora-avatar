import type { Emotion } from "../protocol";

/**
 * SillyTavern detects 28 emotions (classifier or LLM); the sprite set has 6.
 * Unknown labels (e.g. custom expressions) that match a sprite emotion's name
 * are used as-is; everything else becomes neutral.
 */
export const ST_TO_SPRITE: Record<string, Emotion> = {
  neutral: "neutral",
  // joyful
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
  // calm, content
  relief: "relaxed",
  caring: "relaxed",
  // angry, rejecting
  anger: "angry",
  annoyance: "angry",
  disapproval: "angry",
  disgust: "angry",
  // sad, down
  sadness: "sad",
  grief: "sad",
  remorse: "sad",
  disappointment: "sad",
  embarrassment: "sad",
  nervousness: "sad",
  fear: "sad",
  // surprised, questioning
  surprise: "surprised",
  realization: "surprised",
  confusion: "surprised",
  curiosity: "surprised",
};

const SPRITE_EMOTIONS: Emotion[] = ["neutral", "happy", "angry", "sad", "relaxed", "surprised"];

export function mapExpression(label: string): Emotion {
  const key = label.trim().toLowerCase();
  if ((SPRITE_EMOTIONS as string[]).includes(key)) return key as Emotion;
  return ST_TO_SPRITE[key] ?? "neutral";
}
