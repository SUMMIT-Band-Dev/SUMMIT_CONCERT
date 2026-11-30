// API 계약 타입 (apps/api 응답을 손으로 옮긴 것).
//
// ⚠️ 드리프트 위험: API에 OpenAPI 스펙이 없어 이 파일은 자동 생성되지 않는다. 그래서
//  1) 각 타입 위에 **미러링하는 API 쪽 정의의 위치**를 적는다 — API를 바꾸는 PR은 여기를 함께 확인한다
//  2) 화면은 이 타입을 신뢰하되, 값이 비어 있거나 모양이 다를 가능성을 화면 코드가 방어한다(특히 7c-2 이후 목록)
// 근본 대책은 API의 OpenAPI 노출이다(REFACTOR_NOTES §18 "API 요청 목록").

/** 미러링: apps/api/src/auth/auth.service.ts `LoginResult` */
export interface LoginResult {
  accessToken: string;
}

/** 미러링: apps/api/src/auth/auth.service.ts `AdminProfile`. id는 DB가 int8이라 문자열이다 */
export interface AdminProfile {
  id: string;
  username: string;
}

/** 로그인 요청. 검증 규칙은 apps/api/src/auth/dto/login.dto.ts 와 같아야 한다(auth/login-schema.ts) */
export interface LoginCredentials {
  username: string;
  password: string;
}

/** 미러링: apps/api/src/songs/dto/song-response.ts `SongResponse` */
export interface Song {
  id: string;
  /** 컬럼이 nullable이라 응답도 null을 허용한다 */
  teamId: string | null;
  title: string;
  singer: string | null;
  /** `album`. `PUT /songs/:id/album-cover`로만 갱신된다(곡 수정 DTO에는 없다) */
  albumCoverUrl: string | null;
  youtubeUrl: string | null;
  songOrder: number | null;
}

/** 미러링: apps/api/src/album-cover/dto/album-cover-candidate.ts `AlbumCoverCandidate` */
export interface AlbumCoverCandidate {
  trackName: string;
  artistName: string;
  collectionName: string;
  /** 이미 `600x600bb.jpg`로 정규화된 주소. 그대로 `PUT`의 `url`로 되돌려 보내면 된다 */
  artworkUrl: string;
}

/** 미러링: apps/api/src/teams/dto/team-response.ts `TeamResponse`. id는 DB가 int8이라 문자열이다 */
export interface Team {
  id: string;
  teamName: string;
  day: string | null;
  performanceOrder: number | null;
  /** work02-7c-2b(카드뉴스 사진 업로드)부터 화면에서 갱신한다. 이번 단계는 읽기만 한다 */
  cardImageUrl: string | null;
}

/** 미러링: apps/api/src/teams/dto/team-response.ts `TeamListItemResponse` */
export type TeamListItem = Team & { songCount: number };

/** 미러링: apps/api/src/concert-content/dto/content-response.ts `ConcertResponse` */
export interface Concert {
  titleKo: string;
  titleEn: string;
  subtitle: string | null;
  startDate: string;
  endDate: string;
  showTime: string;
  posterImageUrl: string | null;
  posterVideoUrl: string | null;
  /** 홍보 영상 링크 2개. 비어 있으면 공개 사이트가 'Coming Soon!' 빈 칸을 보여 준다(구 API 응답에는 필드가 없을 수 있다) */
  promoVideo1Url?: string | null;
  promoVideo2Url?: string | null;
  venue: { id: string; name: string; address: string };
  updatedAt: string;
}

/** 미러링: apps/api/src/concert-content/dto/content-response.ts `PerformanceDayResponse` */
export interface PerformanceDay {
  dayKey: string;
  dayLabel: string;
  dateLabel: string;
  bookingUrl: string | null;
  lineupOverride: string | null;
  timetableImageUrl: string | null;
  autoLineup: string[];
  updatedAt: string;
}

/** 미러링: apps/api/src/concert-content/dto/content-response.ts `TicketResponse` */
export interface Ticket {
  frontImageUrl: string | null;
  backImageUrl: string | null;
  description: string | null;
  updatedAt: string;
}

/** 미러링: apps/api/src/concert-content/dto/content-response.ts `InfoSectionResponse` */
export interface InfoSection {
  id: string;
  title: string;
  items: { id: string; content: string }[];
}

/** 공연 콘텐츠 저장·업로드의 공통 응답 */
export type SaveResult<T> = { data: T; revalidated: boolean };

/** 미러링: apps/api/src/concert-content/dto/content-response.ts `VenueResponse` */
export interface Venue {
  id: string;
  name: string;
  address: string;
  addressDetail: string | null;
  latitude: number;
  longitude: number;
  naverMapUrl: string | null;
  websiteUrl: string | null;
  updatedAt: string;
}

/** 미러링: apps/api/src/geocoding/geocoding.service.ts `geocode` 응답 */
export type GeocodeResult = { latitude: number; longitude: number; roadAddress: string };

/** 미러링: apps/api/src/history/history.service.ts `PlaylistVideoResponse` */
export interface PlaylistVideo {
  id: string;
  youtubeVideoId: string;
  title: string;
  channelTitle: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  position: number;
}

/** 미러링: apps/api/src/history/history.service.ts `PlaylistResponse`. 목록에서는 videos가 null이다 */
export interface HistoryPlaylist {
  id: string;
  youtubePlaylistId: string;
  youtubeUrl: string;
  title: string;
  thumbnailUrl: string | null;
  videoCount: number;
  syncedAt: string;
  updatedAt: string;
  videos: PlaylistVideo[] | null;
  /** 저장 결과에 덧붙일 안내(예: 영상이 많아 일부만 저장). 없으면 null */
  notice: string | null;
}
