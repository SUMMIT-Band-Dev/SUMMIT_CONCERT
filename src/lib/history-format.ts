/** 영상 길이(초)를 유튜브처럼 `3:05`, `1:02:03`으로 보여 준다. 모르면 빈 문자열 */
export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const two = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${two(minutes)}:${two(rest)}` : `${minutes}:${two(rest)}`;
}

/** 영상을 유튜브에서 여는 주소. 재생목록 안의 순서(1부터)까지 실어 이어서 재생되게 한다 */
export function buildYoutubeWatchUrl(videoId: string, playlistId: string, position: number): string {
  const params = new URLSearchParams({ v: videoId, list: playlistId, index: String(position) });
  return `https://www.youtube.com/watch?${params.toString()}`;
}
