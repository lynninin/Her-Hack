// A review is earned after visiting every step in order (including manual Next).
// Playback completes only after the last step has played. Replay starts a new visit cycle.
export function createReviewTracker(stepCount) {
  const visited = new Set([0]);
  return {
    visit(index) { if (index >= 0 && index < stepCount) visited.add(index); },
    isComplete(index) { return index === stepCount - 1 && visited.size === stepCount; }
  };
}
