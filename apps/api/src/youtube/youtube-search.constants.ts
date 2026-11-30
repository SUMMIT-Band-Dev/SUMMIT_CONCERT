/** YouTube Data API v3 검색 엔드포인트. 키는 URL이 아니라 헤더로 보낸다(아래 참조). */
export const YOUTUBE_SEARCH_ENDPOINT = 'https://www.googleapis.com/youtube/v3/search';

/**
 * API 키를 싣는 헤더 이름.
 *
 * 구글 문서가 쿼리 파라미터 방식(`?key=`)에 대해 *"this method includes your API key in
 * the URL, exposing your key to theft through URL scans"* 라고 명시적으로 경고한다.
 * 키가 URL에 없으면 요청 URL이 에러 메시지나 로그에 섞여도 키가 새지 않는다.
 */
export const YOUTUBE_API_KEY_HEADER = 'X-goog-api-key';

/**
 * 서버 `.env`에서 키를 읽는 환경변수 이름.
 *
 * 예전 배치 추천 검색이 쓰던 이름을 그대로 쓴다. `deploy/setup-lightsail.sh`가 이미 이 이름을 안내하므로
 * 서버에 키가 있다면 따로 설정할 것이 없다. **없어도 서버는 기동한다** — 자동 연결을 쓸 때만
 * `YOUTUBE_API_KEY_MISSING_MESSAGE`로 안내한다.
 */
export const YOUTUBE_BATCH_API_KEY_ENV = 'YOUTUBE_BATCH_API_KEY';

/** 구글 API 키의 최소 길이. 실제 키는 39자이지만 형식이 바뀔 여지를 두고 하한만 건다. */
export const MIN_YOUTUBE_API_KEY_LENGTH = 20;

/**
 * 검색 1회에 요청하는 결과 수. 이 안에서 곡 제목이 들어 있는 첫 영상을 고른다.
 *
 * ⚠️ `search.list`는 호출 1회가 쿼터 100점이고 기본 일일 한도가 10,000점이라 **하루 약 100회**만 쓸 수 있다.
 * 결과 수는 쿼터에 영향이 없으므로 넉넉히 받는다.
 */
export const YOUTUBE_SEARCH_MAX_RESULTS = 10;

/** 검색 응답 대기 상한. 곡 수만큼 반복되므로 한 곡이 오래 붙잡지 않게 한다. */
export const YOUTUBE_SEARCH_TIMEOUT_MS = 5_000;

/**
 * 한 번의 자동 연결 요청이 처리하는 곡 수 상한.
 * 곡당 최악 5초라 10곡이면 최악 50초다. 어드민이 5곡씩 나눠 보내고 진행 상황을 보여 준다.
 */
export const YOUTUBE_AUTO_LINK_MAX_SONGS = 10;

// ── 사용자에게 나가는 메시지 ──────────────────────────────────────

export const YOUTUBE_API_KEY_MISSING_MESSAGE =
  '서버에 유튜브 API 키(YOUTUBE_BATCH_API_KEY)가 설정되어 있지 않아 자동 연결을 할 수 없습니다. 서버 설정을 확인해 주세요.';
