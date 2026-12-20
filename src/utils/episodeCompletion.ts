export type EpisodeCompletionDecision =
  | 'ignore_premature'
  | 'skip_banner_short_clip'
  | 'show_banner';

/**
 * Evaluates whether a video end event should be ignored (premature/unloaded metadata)
 * or open the "Congratulations" completion banner (valid duration > 2s and reached the end).
 */
export function evaluateEpisodeCompletion(
  currentTime: number,
  duration: number
): EpisodeCompletionDecision {
  if (!Number.isFinite(duration) || Number.isNaN(duration) || duration <= 2) {
    return 'ignore_premature';
  }
  if (!Number.isFinite(currentTime) || Number.isNaN(currentTime) || currentTime < duration - 0.5) {
    return 'ignore_premature';
  }
  return 'show_banner';
}
