// 포스터 동영상 업로드 전 검사. 서버 apps/api/src/storage/video-type.ts · concert-content.constants.ts와 같은 규칙이다.
// 파일 이름·MIME이 아니라 앞부분 바이트로 판별한다(서버가 최종 판별을 다시 한다).
export const POSTER_VIDEO_MAX_BYTES = 10 * 1024 * 1024;
export const POSTER_VIDEO_ACCEPT = "video/mp4,video/webm,.mp4,.webm";
export const POSTER_VIDEO_SIGNATURE_BYTES = 64;

export const POSTER_VIDEO_MESSAGES = {
  required: "동영상 파일을 선택해 주세요.",
  tooLarge: "동영상 크기는 10MB를 넘을 수 없습니다.",
  unsupported: "MP4 또는 WebM 동영상만 업로드할 수 있습니다.",
  unreadable: "파일을 읽지 못했습니다. 다시 선택해 주세요.",
} as const;

export type PosterVideoFormat = "mp4" | "webm";
export interface PosterVideoCheckResult {
  format: PosterVideoFormat | null;
  error: string | null;
}

const EBML_SIGNATURE = [0x1a, 0x45, 0xdf, 0xa3];
const FTYP = [0x66, 0x74, 0x79, 0x70]; // "ftyp"
const WEBM = [0x77, 0x65, 0x62, 0x6d]; // "webm"

function matchesAt(bytes: Uint8Array, signature: number[], offset: number): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

function includesSequence(bytes: Uint8Array, signature: number[]): boolean {
  for (let start = 0; start + signature.length <= bytes.length; start += 1) {
    if (matchesAt(bytes, signature, start)) return true;
  }
  return false;
}

/** 파일 앞부분 바이트로 형식을 판별한다. 허용 형식이 아니면 null */
export function detectVideoFormat(head: Uint8Array): PosterVideoFormat | null {
  if (head.length >= 12 && matchesAt(head, FTYP, 4)) return "mp4";
  if (head.length >= EBML_SIGNATURE.length && matchesAt(head, EBML_SIGNATURE, 0) && includesSequence(head, WEBM)) return "webm";
  return null;
}

export async function checkPosterVideoFile(file: File): Promise<PosterVideoCheckResult> {
  if (!file.size) return { format: null, error: POSTER_VIDEO_MESSAGES.required };
  if (file.size > POSTER_VIDEO_MAX_BYTES) return { format: null, error: POSTER_VIDEO_MESSAGES.tooLarge };
  let head: Uint8Array;
  try {
    head = new Uint8Array(await file.slice(0, POSTER_VIDEO_SIGNATURE_BYTES).arrayBuffer());
  } catch {
    return { format: null, error: POSTER_VIDEO_MESSAGES.unreadable };
  }
  const format = detectVideoFormat(head);
  return format ? { format, error: null } : { format: null, error: POSTER_VIDEO_MESSAGES.unsupported };
}
