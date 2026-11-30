import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { applyErrorMessages } from "./apply-error";

describe("팀 세팅 반영 오류", () => {
  it.each(["timeout", "network"] as const)("%s는 반영됐을 가능성과 미리보기 재확인을 안내한다", (kind) => {
    expect(applyErrorMessages(new ApiError({ kind, status: null, messages: ["원래 오류"] }))).toEqual([
      "반영 결과를 확인하지 못했습니다. 반영됐을 수 있으니 다시 시도하기 전에 '변경 미리보기'를 다시 실행해 확인해 주세요.",
    ]);
  });
  it("다른 API 오류 메시지는 그대로 반환한다", () => {
    const error = new ApiError({ kind: "conflict", status: 409, messages: ["미리보기를 다시 실행해 주세요.", "다른 오류"] });
    expect(applyErrorMessages(error)).toBe(error.messages);
  });
  it("알 수 없는 오류는 고정 문구로 반환한다", () => {
    expect(applyErrorMessages(new Error("내부 정보"))).toEqual(["알 수 없는 오류로 반영하지 못했습니다."]);
    expect(applyErrorMessages(null)).toEqual(["알 수 없는 오류로 반영하지 못했습니다."]);
  });
});
