import { describe, expect, it } from "vitest";
import { moveId } from "./reorder";

describe("id 순서 이동", () => {
  const ids = Object.freeze(["a", "b", "c"]);
  it("앞에서 뒤로 옮긴다", () => {
    expect(moveId(ids, "a", "c")).toEqual(["b", "c", "a"]);
  });
  it("뒤에서 앞으로 옮긴다", () => {
    expect(moveId(ids, "c", "a")).toEqual(["c", "a", "b"]);
  });
  it("같은 id는 이동하지 않는다", () => {
    expect(moveId(ids, "b", "b")).toBeNull();
  });
  it("어느 한쪽 id가 없으면 이동하지 않는다", () => {
    expect(moveId(ids, "x", "a")).toBeNull();
    expect(moveId(ids, "a", "x")).toBeNull();
  });
  it("입력 배열을 바꾸지 않고 새 배열을 반환한다", () => {
    expect(moveId(ids, "a", "b")).not.toBe(ids);
    expect(ids).toEqual(["a", "b", "c"]);
  });
});
