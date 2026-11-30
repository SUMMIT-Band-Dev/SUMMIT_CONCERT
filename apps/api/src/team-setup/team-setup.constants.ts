export const TEAM_SETUP_MAX_DAYS = 7;
export const TEAM_SETUP_MAX_TEAMS_PER_DAY = 30;
export const TEAM_SETUP_MAX_SLOTS = 12;
export const TEAM_SETUP_MAX_EXPECTED_IDS = 1000;
export const EXPECTED_SLOT_COUNTS = [4, 6] as const;
export const TEAM_SETUP_LOCK_KEY = 2026112801;
export const TEAM_SETUP_TX_TIMEOUT_MS = 30_000;
export const TEAM_SETUP_TX_MAX_WAIT_MS = 5_000;

export const TEAM_SETUP_BUSY_MESSAGE =
  '다른 팀 세팅 반영이 진행 중입니다. 잠시 후 다시 시도해 주세요.';
export const TEAM_SETUP_STALE_MESSAGE =
  '미리보기 이후 데이터가 바뀌었습니다. 미리보기를 다시 실행해 주세요.';
export const TEAM_SETUP_TEAM_ID_CONFLICT_MESSAGE =
  '서버 측 id 발급이 충돌해 팀을 등록하지 못했습니다. 입력값 문제가 아니며, id 시퀀스 재동기화가 필요할 수 있습니다.';
