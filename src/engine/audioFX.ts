/**
 * Safe silent no-op audio module.
 * All Web Audio / AudioContext / oscillator / crowd-noise playback has been
 * permanently removed to prevent mobile browser freezes and audio-context crashes.
 * Exports are preserved strictly as empty no-ops so existing imports remain safe.
 */

export const playWhistle = (_pattern?: 'kickoff' | 'fulltime'): void => {};
export const playFoulWhistle = (): void => {};
export const playPenaltyWhistle = (): void => {};
export const playKick = (): void => {};
export const playPostClang = (): void => {};
export const playBounce = (): void => {};
export const playGoal = (): void => {};
export const playGoalCheer = (): void => {};
export const playVarAlert = (): void => {};
export const playClick = (): void => {};
export const setMuted = (_muted: boolean): void => {};

class SilentMatchAudioFX {
  public muted = true;
  public playWhistle(_pattern?: 'kickoff' | 'fulltime'): void {}
  public playFoulWhistle(): void {}
  public playPenaltyWhistle(): void {}
  public playKick(): void {}
  public playPostClang(): void {}
  public playBounce(): void {}
  public playGoal(): void {}
  public playGoalCheer(): void {}
  public playVarAlert(): void {}
  public playClick(): void {}
}

export const audioFX = new SilentMatchAudioFX();
