import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "./client";
import { deleteTeamCardImage } from "./teams";

vi.mock("./client", () => ({ apiRequest: vi.fn() }));
beforeEach(() => {
  vi.mocked(apiRequest).mockReset();
});

describe("팀 카드뉴스 이미지 삭제 API", () => {
  it("DELETE /teams/:id/card-image 로 보내고 응답과 signal을 그대로 다룬다", async () => {
    const signal = new AbortController().signal;
    const team = { id: "21", cardImageUrl: null };
    vi.mocked(apiRequest).mockResolvedValueOnce(team);

    await expect(deleteTeamCardImage("21", { signal })).resolves.toBe(team);
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith("/teams/21/card-image", { method: "DELETE", signal });
  });

  it("id를 경로에 인코딩한다", async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({});
    await deleteTeamCardImage("1/2");
    expect(apiRequest).toHaveBeenLastCalledWith("/teams/1%2F2/card-image", { method: "DELETE" });
  });
});
