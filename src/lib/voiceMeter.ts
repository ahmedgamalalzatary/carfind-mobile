// How strong the voice is right now, for the wave that moves while recording. The first app's method: it
// learns the steady noise of the car (engine, air conditioning) and shows only what rises above it.

const FLOOR_DB = -50;

/** The microphone's decibels (0 is the loudest) as 0 to 1. */
export const levelOf = (decibels: number | null | undefined) =>
  decibels === null || decibels === undefined ? 0 : Math.min(1, Math.max(0, (decibels - FLOOR_DB) / -FLOOR_DB));

export class VoiceMeter {
  private noise = 0.01;
  private shown = 0;

  /** One sample of the microphone's level (0 to 1); returns how high the wave stands (0 to 1). */
  next(level: number): number {
    // Noise that drops is followed at once, noise that rises slowly, so words do not count as noise.
    const follow = level < this.noise ? 0.2 : 0.01;
    this.noise = Math.min(0.4, Math.max(0.005, this.noise * (1 - follow) + level * follow));
    const margin = Math.max(0.015, this.noise * 0.25);
    const over = level - this.noise - margin;
    const target = over > 0 ? Math.min(1, over / Math.max(0.1, 1 - this.noise - margin)) ** 0.6 : 0;
    // Up fast, down a little slower.
    const speed = target > this.shown ? 0.85 : 0.45;
    this.shown = this.shown * (1 - speed) + target * speed;
    return this.shown < 0.001 ? 0 : this.shown;
  }
}
