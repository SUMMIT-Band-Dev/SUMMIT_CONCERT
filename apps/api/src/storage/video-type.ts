/**
 * 업로드된 바이트에서 동영상 형식을 판별한다 (QA 4차 — 홈 포스터 동영상).
 *
 * 이미지(`image-type.ts`)와 같은 원칙이다: **파일명 확장자와 Content-Type 헤더는 믿지 않고**
 * 파일 앞부분의 시그니처만 본다. 브라우저에서 자동 재생이 안정적인 두 형식만 받는다.
 *
 * - MP4: 첫 박스가 `ftyp`다 (4~7바이트가 "ftyp"). H.264로 인코딩된 MP4가 모든 브라우저에서 재생된다
 * - WebM: EBML 헤더(`1A 45 DF A3`)로 시작하고 DocType이 "webm"이다. 같은 EBML 헤더를 쓰는
 *   Matroska(.mkv)는 브라우저가 재생하지 못하므로 DocType까지 확인해 거른다
 */
export interface VideoFormat {
  /** Storage에 보낼 Content-Type */
  mimeType: 'video/mp4' | 'video/webm';
  /** 객체 경로에 붙일 확장자 */
  extension: 'mp4' | 'webm';
}

const FTYP_SIGNATURE = Buffer.from('ftyp', 'ascii');
const EBML_SIGNATURE = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
const WEBM_DOCTYPE = Buffer.from('webm', 'ascii');
// EBML 헤더 안의 DocType은 파일 맨 앞쪽에 있다. 넉넉히 64바이트까지만 찾는다
const EBML_SCAN_LENGTH = 64;
const MP4_MIN_LENGTH = 12;

/** 허용 형식이면 해당 형식을, 아니면 `null`을 돌려준다. */
export function detectVideoFormat(buffer: Buffer): VideoFormat | null {
  if (
    buffer.length >= MP4_MIN_LENGTH &&
    buffer.subarray(4, 8).equals(FTYP_SIGNATURE)
  ) {
    return { mimeType: 'video/mp4', extension: 'mp4' };
  }

  if (
    buffer.length >= EBML_SIGNATURE.length &&
    buffer.subarray(0, EBML_SIGNATURE.length).equals(EBML_SIGNATURE) &&
    buffer.subarray(0, EBML_SCAN_LENGTH).includes(WEBM_DOCTYPE)
  ) {
    return { mimeType: 'video/webm', extension: 'webm' };
  }

  return null;
}
