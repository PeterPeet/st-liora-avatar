/**
 * Detects syllables in the level signal so a sprite mouth opens and closes.
 *
 * A fixed threshold is not enough: TTS voices are loud almost all the time, so
 * the mouth would stay open for the whole sentence. Instead, the current level
 * (fast smoothing) is compared with the average of the last ~0.3 s (slow
 * smoothing): above average = syllable, below = gap. In addition, the mouth
 * closes briefly after at most MAX_OPEN, as between two syllables.
 */
export class SyllableDetector {
  /** Minimum level; below this counts as silence. */
  static GATE = 0.02;
  /** Open when fast level > slow level × OPEN_RATIO. */
  static OPEN_RATIO = 1.05;
  /** Close when fast level < slow level × CLOSE_RATIO. */
  static CLOSE_RATIO = 0.85;
  /** Longest time open in one go (s). */
  static MAX_OPEN = 0.15;
  /** Shortest time closed and open (s), against flicker. */
  static MIN_CLOSED = 0.07;
  static MIN_OPEN = 0.06;

  private fast = 0;
  private slow = 0;
  private forced = false;
  /** Is the mouth currently open? */
  open = false;
  /** Seconds since the last change. */
  held = 0;

  update(delta: number, rms: number): boolean {
    const S = SyllableDetector;
    this.fast += (rms - this.fast) * Math.min(1, 30 * delta);
    this.slow += (rms - this.slow) * Math.min(1, 4 * delta);
    this.held += delta;

    if (this.open) {
      const gap = this.fast < S.GATE || this.fast < this.slow * S.CLOSE_RATIO;
      if (this.held >= S.MIN_OPEN && gap) this.set(false, false);
      else if (this.held >= S.MAX_OPEN) this.set(false, true);
    } else if (this.held >= S.MIN_CLOSED && this.fast > S.GATE) {
      // After a forced close, reopen right away while speech continues.
      if (this.forced || this.fast > this.slow * S.OPEN_RATIO) this.set(true, false);
    }
    if (rms === 0 && this.fast < S.GATE) this.forced = false;
    return this.open;
  }

  private set(open: boolean, forced: boolean): void {
    this.open = open;
    this.forced = forced;
    this.held = 0;
  }
}
