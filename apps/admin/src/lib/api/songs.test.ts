import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "./client";
import { deleteSong, reorderTeamSongs } from "./songs";

vi.mock("./client", () => ({ apiRequest: vi.fn() }));
beforeEach(() => { vi.mocked(apiRequest).mockReset(); });

describe("곡 삭제·재정렬 API", () => {
  it("삭제는 id를 인코딩하고 본문 없는 DELETE로 응답을 전달한다", async () => {
    const remaining = [{ id: "2", songOrder: 1 }];
    vi.mocked(apiRequest).mockResolvedValueOnce(remaining);
    await expect(deleteSong("a/b ?")).resolves.toBe(remaining);
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith("/songs/a%2Fb%20%3F", { method: "DELETE" });
  });
  it("재정렬은 팀 id를 인코딩하고 전체 id 목록을 PATCH 본문으로 보낸다", async () => {
    const reordered = [{ id: "2", songOrder: 1 }];
    const signal = new AbortController().signal;
    vi.mocked(apiRequest).mockResolvedValueOnce(reordered);
    await expect(reorderTeamSongs("a/b ?", ["2", "1"], { signal })).resolves.toBe(reordered);
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith("/teams/a%2Fb%20%3F/songs/reorder", {
      method: "PATCH", body: { songIds: ["2", "1"] }, signal,
    });
  });
  it("삭제 옵션의 signal을 전달한다", async () => {
    const signal = new AbortController().signal;
    await deleteSong("1", { signal });
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith("/songs/1", { method: "DELETE", signal });
  });
  it("삭제 오류를 그대로 전달한다", async () => {
    const error = new Error("삭제 실패");
    vi.mocked(apiRequest).mockRejectedValueOnce(error);
    await expect(deleteSong("1")).rejects.toBe(error);
  });
  it("재정렬 오류를 그대로 전달한다", async () => {
    const error = new Error("재정렬 실패");
    vi.mocked(apiRequest).mockRejectedValueOnce(error);
    await expect(reorderTeamSongs("1", ["2"])).rejects.toBe(error);
  });
});
