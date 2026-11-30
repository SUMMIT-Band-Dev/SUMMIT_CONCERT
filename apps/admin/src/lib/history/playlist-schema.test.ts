import { describe, expect, it } from "vitest";
import { parsePlaylistId } from "./playlist-link";
import { PLAYLIST_MESSAGES, playlistCreateSchema, playlistEditSchema, toPlaylistUpdatePayload } from "./playlist-schema";

const ID = "PLabcdefghij1234567890";
const OTHER = "PLzyxwvutsrq0987654321";
const link = (id: string) => `https://www.youtube.com/playlist?list=${id}`;

describe("playlistCreateSchema", () => {
  it("유튜브 재생목록 링크만 통과시킨다", () => {
    expect(playlistCreateSchema.safeParse({ url: link(ID) }).success).toBe(true);
    expect(playlistCreateSchema.safeParse({ url: "" }).success).toBe(false);
    expect(playlistCreateSchema.safeParse({ url: "https://example.com" }).success).toBe(false);
  });
});

describe("playlistEditSchema", () => {
  it("이름은 앞뒤 공백을 지우고 1~150자만 받는다", () => {
    const ok = playlistEditSchema.safeParse({ title: "  여름 공연  ", url: link(ID) });
    expect(ok.success && ok.data.title).toBe("여름 공연");

    const empty = playlistEditSchema.safeParse({ title: "   ", url: link(ID) });
    expect(!empty.success && empty.error.issues[0].message).toBe(PLAYLIST_MESSAGES.titleRequired);

    const long = playlistEditSchema.safeParse({ title: "가".repeat(151), url: link(ID) });
    expect(!long.success && long.error.issues[0].message).toBe(PLAYLIST_MESSAGES.titleTooLong);
  });

  it("링크가 올바르지 않으면 거절한다", () => {
    expect(playlistEditSchema.safeParse({ title: "제목", url: "안녕" }).success).toBe(false);
  });
});

describe("toPlaylistUpdatePayload", () => {
  const current = { title: "기존 이름", youtubePlaylistId: ID };

  it("바뀐 것만 보낸다", () => {
    expect(toPlaylistUpdatePayload(current, { title: "새 이름", url: link(ID) }, parsePlaylistId)).toEqual({ title: "새 이름" });
    expect(toPlaylistUpdatePayload(current, { title: "기존 이름", url: link(OTHER) }, parsePlaylistId)).toEqual({ url: link(OTHER) });
    expect(toPlaylistUpdatePayload(current, { title: "새 이름", url: link(OTHER) }, parsePlaylistId)).toEqual({
      title: "새 이름",
      url: link(OTHER),
    });
  });

  it("같은 재생목록이면 링크 표기가 달라도(재생목록 번호만, 추가 파라미터) 링크를 보내지 않는다", () => {
    expect(toPlaylistUpdatePayload(current, { title: "기존 이름", url: `${link(ID)}&si=abc` }, parsePlaylistId)).toEqual({});
    expect(toPlaylistUpdatePayload(current, { title: "기존 이름", url: ID }, parsePlaylistId)).toEqual({});
  });
});
