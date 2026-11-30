import type { SetlistModel } from '../../generated/prisma/models.js';

/**
 * 곡 API의 응답 계약 (PRD 데이터 모델 기준 이름).
 *
 * §11의 `TeamResponse`와 같은 방식이다 — 전역 인터셉터가 아니라 매퍼를 두어
 * **이 타입 자체가 API 계약**이 되게 한다. 공용 BigInt 헬퍼로 빼지 않은 이유는
 * 공유되는 로직이 `id.toString()` 한 줄뿐이라 모델별 매퍼가 그대로 남기 때문이다
 * (인터셉터 재판단은 §11에서 6단계로 이월한 항목).
 */
export interface SongResponse {
  /** `Setlist.id`. DB는 int8이지만 JSON에 실을 수 있도록 문자열로 변환한다 */
  id: string;
  /** `Setlist.teamId`. 컬럼이 nullable이라 응답도 null을 허용한다 */
  teamId: string | null;
  title: string;
  singer: string | null;
  songOrder: number | null;
  /** `album`. 5단계(PRD F010)부터 `PUT /songs/:id/album-cover`로 갱신된다 */
  albumCoverUrl: string | null;
  /** `youtube_url`. F025의 PUT으로 저장하고 DELETE로 연결을 해제한다 */
  youtubeUrl: string | null;
}

export function toSongResponse(
  song: Pick<
    SetlistModel,
    | 'id'
    | 'teamId'
    | 'title'
    | 'singer'
    | 'songOrder'
    | 'albumCoverUrl'
    | 'youtubeUrl'
  >,
): SongResponse {
  return {
    id: song.id.toString(),
    teamId: song.teamId === null ? null : song.teamId.toString(),
    title: song.title,
    singer: song.singer,
    songOrder: song.songOrder,
    albumCoverUrl: song.albumCoverUrl,
    youtubeUrl: song.youtubeUrl,
  };
}
