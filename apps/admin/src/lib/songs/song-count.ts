export const EXPECTED_SONG_COUNTS = [4, 6] as const;

export function isExpectedSongCount(count: number): boolean {
  return EXPECTED_SONG_COUNTS.some((expected) => expected === count);
}
