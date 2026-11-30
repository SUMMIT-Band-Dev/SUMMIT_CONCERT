import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "./client";
import { applyTeamSetup, previewTeamSetup, TEAM_SETUP_APPLY_TIMEOUT_MS } from "./team-setup";

vi.mock("./client", () => ({ apiRequest: vi.fn() }));
beforeEach(() => {
  vi.mocked(apiRequest).mockReset();
});
const body = { days: [{ teams: [{ teamName: "팀", slotCount: 4, songs: [] }] }] };
const applyBody = { ...body, expectedDeleteTeamIds: ["1"], expectedDeleteSongIds: ["2"] };

describe("팀 세팅 API", () => {
  it("미리보기는 POST로 본문을 그대로 보내고 타임아웃을 늘리지 않는다", async () => {
    const response = { hasChanges: true };
    vi.mocked(apiRequest).mockResolvedValueOnce(response);
    expect(await previewTeamSetup(body)).toBe(response);
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith("/team-setup/preview", { method: "POST", body });
  });
  it("반영은 POST로 기대 삭제 id까지 보내며 60초 타임아웃을 적용한다", async () => {
    const response = { revalidated: false };
    vi.mocked(apiRequest).mockResolvedValueOnce(response);
    expect(await applyTeamSetup(applyBody)).toBe(response);
    expect(TEAM_SETUP_APPLY_TIMEOUT_MS).toBe(60_000);
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith("/team-setup/apply", { method: "POST", body: applyBody, timeoutMs: 60_000 });
  });
  it("옵션을 전달하고 명시한 타임아웃은 기본값보다 우선한다", async () => {
    const signal = new AbortController().signal;
    await applyTeamSetup(applyBody, { signal, timeoutMs: 70_000 });
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith("/team-setup/apply", { method: "POST", body: applyBody, signal, timeoutMs: 70_000 });
    vi.mocked(apiRequest).mockClear();
    await previewTeamSetup(body, { signal });
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith("/team-setup/preview", { method: "POST", body, signal });
  });
  it("미리보기 오류를 그대로 전달한다", async () => {
    const error = new Error("미리보기 실패");
    vi.mocked(apiRequest).mockRejectedValueOnce(error);
    await expect(previewTeamSetup(body)).rejects.toBe(error);
  });
  it("반영 오류를 그대로 전달한다", async () => {
    const error = new Error("반영 실패");
    vi.mocked(apiRequest).mockRejectedValueOnce(error);
    await expect(applyTeamSetup(applyBody)).rejects.toBe(error);
  });
});
