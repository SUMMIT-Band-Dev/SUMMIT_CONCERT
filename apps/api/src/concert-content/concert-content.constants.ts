export const CONTENT_BASE_ROW_NOT_FOUND =
  '공연 콘텐츠 기본 행이 없습니다. 마이그레이션 적용 여부를 확인해 주세요.';
export const PERFORMANCE_DAY_NOT_FOUND = '해당 공연 일차를 찾을 수 없습니다.';
export const HTTPS_URL_MESSAGE =
  'https로 시작하는 올바른 주소를 입력해 주세요.';
export const TITLE_MAX_LENGTH = 100;
export const SUBTITLE_MAX_LENGTH = 200;
export const SHOW_TIME_MAX_LENGTH = 50;
export const VENUE_NAME_MAX_LENGTH = 100;
export const ADDRESS_MAX_LENGTH = 200;
export const DAY_LABEL_MAX_LENGTH = 50;
export const DATE_LABEL_MAX_LENGTH = 100;
export const LINEUP_OVERRIDE_MAX_LENGTH = 1000;
export const TICKET_DESCRIPTION_MAX_LENGTH = 2000;
export const URL_MAX_LENGTH = 2048;
export const INFO_SECTIONS_MAX = 20;
export const INFO_ITEMS_MAX = 50;
export const INFO_TITLE_MAX_LENGTH = 100;
export const INFO_CONTENT_MAX_LENGTH = 500;
export const INFO_CATEGORIES = ['ticket', 'notice'] as const;
export type InfoCategory = (typeof INFO_CATEGORIES)[number];

// 버킷 상한과 같다. 공개 사이트는 next/image로 최적화해 내려보낸다(T5).
export const CONCERT_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const CONCERT_IMAGE_TOO_LARGE_MESSAGE =
  '이미지 크기는 2MB를 넘을 수 없습니다.';
// 제목·부제 이미지는 더 이상 쓰지 않아 업로드 슬롯에서 뺐다(DB 컬럼은 남겨 둔다)
export const CONCERT_IMAGE_SLOTS = ['poster'] as const;

// 포스터 동영상. 홈 첫 화면에서 자동 재생되므로 용량을 작게 묶는다(모바일 데이터·첫 재생 속도).
// 이 값은 어드민 화면(apps/admin concert-video.ts)과 같게 유지한다.
export const POSTER_VIDEO_MAX_BYTES = 10 * 1024 * 1024;
export const POSTER_VIDEO_TOO_LARGE_MESSAGE =
  '동영상 크기는 10MB를 넘을 수 없습니다.';
export const POSTER_VIDEO_REQUIRED_MESSAGE = '동영상 파일을 첨부해 주세요.';
export const POSTER_VIDEO_UNSUPPORTED_MESSAGE =
  'MP4 또는 WebM 동영상만 업로드할 수 있습니다.';
// 10MB 전송 + 저장소 왕복. 이미지용 기본 10초로는 느린 회선에서 잘린다
export const POSTER_VIDEO_UPLOAD_TIMEOUT_MS = 60_000;
export const TICKET_IMAGE_SIDES = ['front', 'back'] as const;
