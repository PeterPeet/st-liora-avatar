/**
 * Own emotion detection via SillyTavern's server endpoint /api/extra/classify
 * (local go-emotions model, the same 28 labels as "Character Expressions").
 *
 * Needed because "Character Expressions" only classifies when the character has
 * its own sprites there or default sprites are switched on.
 */
export async function classifyText(text: string, headers: Record<string, string>): Promise<string | null> {
  const clean = text
    .replace(/<[^>]+>/g, " ") // HTML
    .replace(/\s+/g, " ")
    .trim()
    .slice(-1000); // the end of a reply matters most; the model only reads ~512 tokens anyway
  if (!clean) return null;
  try {
    const res = await fetch("/api/extra/classify", { method: "POST", headers, body: JSON.stringify({ text: clean }) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { classification?: { label: string; score: number }[] };
    return data.classification?.[0]?.label ?? null;
  } catch (err) {
    console.warn("[Liora Avatar] Classification failed", err);
    return null;
  }
}
