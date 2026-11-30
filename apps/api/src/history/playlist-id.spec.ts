import { describe, expect, it } from 'vitest';
import { parsePlaylistId } from './playlist-id.js';

const ID = 'PLabcdefghij1234567890_-ABC';

describe('parsePlaylistId', () => {
  it.each([
    [`https://www.youtube.com/playlist?list=${ID}`],
    [`https://youtube.com/playlist?list=${ID}`],
    [`https://m.youtube.com/playlist?list=${ID}&si=xyz`],
    [`https://music.youtube.com/playlist?list=${ID}`],
    [`https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=${ID}&index=3`],
    [`  https://www.youtube.com/playlist?list=${ID}  `],
    [ID],
  ])('재생목록 번호를 뽑는다: %s', (input) => {
    expect(parsePlaylistId(input)).toBe(ID);
  });

  it('채널 업로드(UU)와 앨범(OLAK5uy_) 번호도 받는다', () => {
    expect(parsePlaylistId('UUabcdefghij1234567890')).toBe(
      'UUabcdefghij1234567890',
    );
    expect(parsePlaylistId('OLAK5uy_abcdefghij12345')).toBe(
      'OLAK5uy_abcdefghij12345',
    );
  });

  it.each([
    [''],
    ['   '],
    ['안녕하세요'],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
    ['https://www.youtube.com/playlist'],
    ['https://www.youtube.com/playlist?list='],
    ['https://www.youtube.com/playlist?list=PLshort'],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQabcdef'],
    ['https://www.youtube.com/playlist?list=WL'],
    ['https://www.youtube.com/playlist?list=LL'],
    [`https://evil.example.com/playlist?list=${ID}`],
    [`https://youtube.com.evil.example.com/playlist?list=${ID}`],
    [`https://notyoutube.com/playlist?list=${ID}`],
    [`ftp://www.youtube.com/playlist?list=${ID}`],
    [`javascript:alert(1)//?list=${ID}`],
    ['RDabcdefghij1234567890'],
  ])('읽을 수 없는 입력은 null이다: %s', (input) => {
    expect(parsePlaylistId(input)).toBeNull();
  });
});
