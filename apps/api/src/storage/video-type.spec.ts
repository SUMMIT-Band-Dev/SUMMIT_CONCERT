import { detectVideoFormat } from './video-type.js';

function mp4(brand = 'isom'): Buffer {
  return Buffer.concat([
    Buffer.from([0x00, 0x00, 0x00, 0x18]),
    Buffer.from('ftyp', 'ascii'),
    Buffer.from(brand, 'ascii'),
    Buffer.alloc(16),
  ]);
}

function ebml(docType: string): Buffer {
  return Buffer.concat([
    Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01]),
    Buffer.from([0x42, 0x82, 0x84]),
    Buffer.from(docType, 'ascii'),
    Buffer.alloc(16),
  ]);
}

describe('detectVideoFormat', () => {
  it('ftyp로 시작하는 MP4를 판별한다', () => {
    expect(detectVideoFormat(mp4())).toEqual({
      mimeType: 'video/mp4',
      extension: 'mp4',
    });
    expect(detectVideoFormat(mp4('mp42'))?.mimeType).toBe('video/mp4');
  });

  it('DocType이 webm인 EBML을 WebM으로 판별한다', () => {
    expect(detectVideoFormat(ebml('webm'))).toEqual({
      mimeType: 'video/webm',
      extension: 'webm',
    });
  });

  it('같은 EBML 헤더라도 DocType이 matroska면 거부한다', () => {
    expect(detectVideoFormat(ebml('matroska'))).toBeNull();
  });

  it('이미지·텍스트·너무 짧은 바이트는 거부한다', () => {
    expect(detectVideoFormat(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
    expect(detectVideoFormat(Buffer.from('<svg></svg>'))).toBeNull();
    expect(detectVideoFormat(Buffer.alloc(0))).toBeNull();
    expect(detectVideoFormat(Buffer.from('ftyp'))).toBeNull();
  });

  it('확장자나 헤더가 아니라 바이트로만 판별한다 (이름만 mp4인 PNG)', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(
      detectVideoFormat(Buffer.concat([png, Buffer.alloc(16)])),
    ).toBeNull();
  });
});
