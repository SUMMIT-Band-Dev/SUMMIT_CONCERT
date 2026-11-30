import { isApiError } from "@/lib/api/errors";

export function applyErrorMessages(error: unknown): string[] {
  if (!isApiError(error)) return ["알 수 없는 오류로 반영하지 못했습니다."];
  if (error.kind === "timeout" || error.kind === "network")
    return ["반영 결과를 확인하지 못했습니다. 반영됐을 수 있으니 다시 시도하기 전에 '변경 미리보기'를 다시 실행해 확인해 주세요."];
  return error.messages;
}
