import { z } from "zod";
import { validatePlaylistLink } from "./playlist-link";

// 서버 DTO(apps/api/src/history/dto/history.dto.ts, history.constants.ts)와 같은 규칙, 같은 문구다.
// 규칙이 어긋나면 "화면은 통과했는데 서버가 400"이 되므로 서버를 바꾸면 이 파일도 함께 바꾼다.
export const PLAYLIST_TITLE_MAX_LENGTH = 150;

export const PLAYLIST_MESSAGES = {
  titleRequired: "재생목록 이름을 입력해 주세요.",
  titleTooLong: `재생목록 이름은 ${PLAYLIST_TITLE_MAX_LENGTH}자를 넘을 수 없습니다.`,
} as const;

/** 등록 화면: 링크 하나 */
export const playlistCreateSchema = z.object({
  url: z.string().superRefine((value, context) => {
    const message = validatePlaylistLink(value);
    if (message) context.addIssue({ code: "custom", message });
  }),
});

/** 수정 대화상자: 이름과 링크 */
export const playlistEditSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, { message: PLAYLIST_MESSAGES.titleRequired })
    .max(PLAYLIST_TITLE_MAX_LENGTH, { message: PLAYLIST_MESSAGES.titleTooLong }),
  url: z.string().superRefine((value, context) => {
    const message = validatePlaylistLink(value);
    if (message) context.addIssue({ code: "custom", message });
  }),
});

export type PlaylistCreateValues = z.infer<typeof playlistCreateSchema>;
export type PlaylistEditValues = z.infer<typeof playlistEditSchema>;

/** 수정 요청 본문: 바뀐 것만 보낸다. 링크는 같은 재생목록이면 보내지 않아 유튜브를 다시 부르지 않는다 */
export function toPlaylistUpdatePayload(
  current: { title: string; youtubePlaylistId: string },
  values: { title: string; url: string },
  parseId: (input: string) => string | null,
): { title?: string; url?: string } {
  const payload: { title?: string; url?: string } = {};
  const title = values.title.trim();
  if (title !== current.title) payload.title = title;
  const nextId = parseId(values.url);
  if (nextId && nextId !== current.youtubePlaylistId) payload.url = values.url.trim();
  return payload;
}
