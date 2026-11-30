import type { AlbumCoverCandidate } from './dto/album-cover-candidate.js';

/** 비교용 정규화: 대소문자·공백·구두점·기호를 지운다. 저장값에는 쓰지 않는다. */
export function normalizeForMatch(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

/**
 * 곡 제목이 트랙 이름과 같다고 볼 수 있는지.
 *
 * 한쪽이 다른 쪽을 포함하면 같다고 본다(`Happy` ↔ `Happy (Live)`). 다만 한 글자·두 글자 제목은
 * 우연히 포함되는 일이 흔해 **완전히 같을 때만** 인정한다.
 */
export function isTitleMatch(songTitle: string, trackName: string): boolean {
  const wanted = normalizeForMatch(songTitle);
  const got = normalizeForMatch(trackName);
  if (wanted === '' || got === '') return false;
  if (wanted === got) return true;
  return (
    Math.min(wanted.length, got.length) >= 3 &&
    (got.includes(wanted) || wanted.includes(got))
  );
}

/** 가수가 비어 있으면 비교할 근거가 없으므로 통과시킨다. */
export function isArtistMatch(
  singer: string | null,
  artistName: string,
): boolean {
  const wanted = normalizeForMatch(singer ?? '');
  if (wanted === '') return true;
  const got = normalizeForMatch(artistName);
  if (got === '') return false;
  return (
    Math.min(wanted.length, got.length) >= 2 &&
    (got.includes(wanted) || wanted.includes(got))
  );
}

export interface PickedCover {
  candidate: AlbumCoverCandidate;
  /** 곡 제목과 가수가 모두 맞으면 true. false인 선택은 틀렸을 가능성이 커서 사람이 확인해야 한다. */
  matched: boolean;
}

/**
 * 후보에서 반영할 커버를 고른다. 순서는 **iTunes가 준 순위**를 따르고, 그 안에서 아래 우선순위로 고른다.
 *
 * 1. 곡 제목과 가수가 모두 맞는 첫 후보 (`matched: true`)
 * 2. 곡 제목만 맞는 첫 후보 (`matched: false` — 가수 표기가 달라 확신할 수 없다)
 * 3. 그런 후보가 없으면 1위 (`matched: false`)
 *
 * US 스토어프런트는 한국어 곡을 영문 표기로 돌려주는 일이 많아(`빨간 피터` → `Red Peter`) 한국어 제목은 대부분
 * 3번으로 떨어진다. 2026-09 실측에서 1위가 정답인 곡은 64곡 중 48곡(75%)이었다 — 그래서 3번은 반드시
 * 사람이 확인하게 표시한다. 점수로 순위를 다시 매기지는 않는다(근거가 없다).
 */
export function pickCover(
  candidates: readonly AlbumCoverCandidate[],
  title: string,
  singer: string | null,
): PickedCover | null {
  if (candidates.length === 0) return null;

  const both = candidates.find(
    (candidate) =>
      isTitleMatch(title, candidate.trackName) &&
      isArtistMatch(singer, candidate.artistName),
  );
  if (both) return { candidate: both, matched: true };

  const titleOnly = candidates.find((candidate) =>
    isTitleMatch(title, candidate.trackName),
  );
  if (titleOnly) return { candidate: titleOnly, matched: false };

  return { candidate: candidates[0], matched: false };
}
