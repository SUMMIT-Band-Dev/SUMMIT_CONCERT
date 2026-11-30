/** 재생목록 제목 길이 상한. 공개 사이트 갤러리 카드 아래에 그대로 보인다. */
export const PLAYLIST_TITLE_MAX_LENGTH = 150;

/** 재생목록 링크(또는 id) 입력 길이 상한. 유튜브 링크는 보통 100자 안팎이다. */
export const PLAYLIST_URL_MAX_LENGTH = 500;

/**
 * 재생목록 하나에서 저장하는 영상 수 상한.
 * 유튜브 호출 수(영상 50개당 2회)와 공개 사이트 목록 길이를 묶어 두려는 값이다. 넘으면 앞에서부터 자르고 안내한다.
 */
export const PLAYLIST_VIDEOS_MAX = 200;

/** 한 번에 읽는 쪽 크기. `playlistItems.list`와 `videos.list` 모두 50이 상한이다. */
export const YOUTUBE_PAGE_SIZE = 50;

/** 재생목록 읽기의 호출 하나당 응답 대기 상한. 한 번의 등록은 최대 9회 호출한다. */
export const YOUTUBE_PLAYLIST_TIMEOUT_MS = 8_000;

export const YOUTUBE_PLAYLISTS_ENDPOINT =
  'https://www.googleapis.com/youtube/v3/playlists';
export const YOUTUBE_PLAYLIST_ITEMS_ENDPOINT =
  'https://www.googleapis.com/youtube/v3/playlistItems';
export const YOUTUBE_VIDEOS_ENDPOINT =
  'https://www.googleapis.com/youtube/v3/videos';

// ── 사용자에게 나가는 메시지 ─────────────────────────────────────────────

export const PLAYLIST_NOT_FOUND_MESSAGE = '해당 재생목록을 찾을 수 없습니다.';
export const PLAYLIST_URL_INVALID_MESSAGE =
  '유튜브 재생목록 링크를 입력해 주세요. 주소에 list= 로 시작하는 재생목록 번호가 있어야 합니다.';
export const PLAYLIST_ALREADY_EXISTS_MESSAGE = '이미 등록된 재생목록입니다.';
export const PLAYLIST_EMPTY_ON_YOUTUBE_MESSAGE =
  '유튜브에서 이 재생목록을 찾지 못했거나 볼 수 있는 영상이 없습니다. 공개 또는 일부 공개 재생목록인지 확인해 주세요.';
export const PLAYLIST_ORDER_MISMATCH_MESSAGE =
  '재생목록 목록이 바뀌었습니다. 화면을 새로고침한 뒤 다시 시도해 주세요.';
export const PLAYLIST_API_KEY_MISSING_MESSAGE =
  '서버에 유튜브 API 키(YOUTUBE_BATCH_API_KEY)가 설정되어 있지 않아 재생목록을 불러올 수 없습니다. 서버 설정을 확인해 주세요.';
export const PLAYLIST_API_KEY_REJECTED_MESSAGE =
  '유튜브 API가 서버의 키를 거부했습니다. 서버의 키 설정과 YouTube Data API 사용 설정을 확인해 주세요.';
export const PLAYLIST_QUOTA_MESSAGE =
  '오늘 유튜브 조회 한도를 모두 썼습니다. 내일 다시 시도해 주세요.';
export const PLAYLIST_TIMEOUT_MESSAGE =
  '유튜브 응답이 늦어 재생목록을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
export const PLAYLIST_UPSTREAM_MESSAGE =
  '유튜브에서 재생목록을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
