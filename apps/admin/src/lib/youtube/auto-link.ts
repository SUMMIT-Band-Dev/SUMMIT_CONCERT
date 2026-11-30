// 유튜브 자동 연결의 화면 쪽 순수 로직(요청 나누기·결과 집계·안내 문구). 컴포넌트 렌더 테스트 환경이 없어 여기에 둔다.
import type { AutoLinkItem, AutoLinkStopReason } from "@/lib/api/youtube";

/** 한 번의 요청에 보내는 곡 수. 서버 상한(10)보다 작게 나눠 진행 상황을 자주 보여 준다 */
export const AUTO_LINK_CHUNK_SIZE = 5;

/** 곡 id 목록을 요청 단위로 나눈다. 입력 순서를 유지한다. */
export function chunkIds(ids: readonly string[], size: number = AUTO_LINK_CHUNK_SIZE): string[][] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError("나누는 크기는 1 이상의 정수여야 합니다.");
  const chunks: string[][] = [];
  for (let start = 0; start < ids.length; start += size) chunks.push(ids.slice(start, start + size));
  return chunks;
}

export interface AutoLinkTally {
  /** 연결한 곡 중 영상 제목에 곡 제목이 들어 있는 것 */
  linked: number;
  /** 연결했지만 영상 제목에 곡 제목이 없어 사람이 확인해야 하는 것 */
  needsCheck: number;
  /** 이미 연결돼 있거나 곡이 없어 건너뛴 것 */
  skipped: number;
  noResult: number;
  failed: number;
}

export function tallyAutoLink(items: readonly AutoLinkItem[]): AutoLinkTally {
  const tally: AutoLinkTally = { linked: 0, needsCheck: 0, skipped: 0, noResult: 0, failed: 0 };
  for (const item of items) {
    if (item.status === "linked") {
      if (item.titleMatched) tally.linked += 1;
      else tally.needsCheck += 1;
    } else if (item.status === "skipped") tally.skipped += 1;
    else if (item.status === "no_result") tally.noResult += 1;
    else tally.failed += 1;
  }
  return tally;
}

/** 서버가 검색을 계속할 수 없어 멈췄을 때 보여 줄 안내. 끝까지 처리했으면 null */
export function stoppedMessage(reason: AutoLinkStopReason | null): string | null {
  if (reason === "quota") {
    return "오늘 사용할 수 있는 유튜브 검색 횟수를 모두 썼습니다. 남은 곡은 하루 뒤(태평양 시간 자정 이후)에 다시 시도해 주세요.";
  }
  if (reason === "key") return "서버의 유튜브 API 키 설정에 문제가 있어 멈췄습니다. 서버 설정을 확인해 주세요.";
  return null;
}

/** 결과 목록에서 사람이 먼저 봐야 하는 것(확인 필요 → 실패·결과 없음 → 연결 → 건너뜀) 순서의 우선순위 */
export function resultRank(item: AutoLinkItem): number {
  if (item.status === "linked") return item.titleMatched ? 2 : 0;
  if (item.status === "error" || item.status === "no_result") return 1;
  return 3;
}
