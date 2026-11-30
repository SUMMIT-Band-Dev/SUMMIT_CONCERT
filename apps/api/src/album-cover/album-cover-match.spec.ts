import { describe, expect, it } from 'vitest';
import {
  isArtistMatch,
  isTitleMatch,
  normalizeForMatch,
  pickCover,
} from './album-cover-match.js';
import type { AlbumCoverCandidate } from './dto/album-cover-candidate.js';

function candidate(
  trackName: string,
  artistName: string,
  id = trackName,
): AlbumCoverCandidate {
  return {
    trackName,
    artistName,
    collectionName: `${trackName} (앨범)`,
    artworkUrl: `https://is1-ssl.mzstatic.com/image/${id}/600x600bb.jpg`,
  };
}

describe('normalizeForMatch', () => {
  it('대소문자·공백·구두점·기호를 지운다', () => {
    expect(normalizeForMatch('  (Still)  Alive! ')).toBe('stillalive');
    expect(normalizeForMatch('Hollywood Movie Star')).toBe(
      'hollywoodmoviestar',
    );
    expect(normalizeForMatch('')).toBe('');
  });

  it('전각 문자도 같게 본다(NFKC)', () => {
    expect(normalizeForMatch('ＤＡＹ６')).toBe('day6');
  });
});

describe('isTitleMatch', () => {
  it('같거나 한쪽이 다른 쪽을 포함하면 같다고 본다', () => {
    expect(isTitleMatch('Happy', 'Happy')).toBe(true);
    expect(isTitleMatch('happy', 'Happy (Live Ver.)')).toBe(true);
    expect(isTitleMatch('Hollywood Movie Star', 'hollywood movie star')).toBe(
      true,
    );
  });

  it('짧은 제목(2자 이하)은 완전히 같을 때만 인정한다', () => {
    expect(isTitleMatch('봄', '봄')).toBe(true);
    expect(isTitleMatch('봄', '봄날의 기억')).toBe(false);
    expect(isTitleMatch('Go', 'Gold')).toBe(false);
  });

  it('다른 제목·빈 값은 맞지 않는다', () => {
    expect(isTitleMatch('Happy', 'Sad')).toBe(false);
    expect(isTitleMatch('', 'Happy')).toBe(false);
    expect(isTitleMatch('Happy', '')).toBe(false);
    // 영문 표기로 돌려주는 US 스토어프런트에서는 한국어 제목이 맞지 않는다(그래서 확인 필요로 표시한다)
    expect(isTitleMatch('빨간 피터', 'Red Peter')).toBe(false);
  });
});

describe('isArtistMatch', () => {
  it('가수가 비어 있으면 비교하지 않고 통과시킨다', () => {
    expect(isArtistMatch(null, 'Anyone')).toBe(true);
    expect(isArtistMatch('  ', 'Anyone')).toBe(true);
  });

  it('포함 관계면 같다고 본다', () => {
    expect(isArtistMatch('Day6', 'DAY6')).toBe(true);
    expect(isArtistMatch('DAY6', 'DAY6 (Even of Day)')).toBe(true);
  });

  it('다르거나 상대가 비어 있으면 맞지 않는다', () => {
    expect(isArtistMatch('Day6', 'Someone Else')).toBe(false);
    expect(isArtistMatch('Day6', '')).toBe(false);
    expect(isArtistMatch('한로로', 'HANRORO')).toBe(false);
  });
});

describe('pickCover', () => {
  it('후보가 없으면 null이다', () => {
    expect(pickCover([], 'Happy', 'Day6')).toBeNull();
  });

  it('제목과 가수가 모두 맞는 첫 후보를 고르고 matched로 표시한다', () => {
    const list = [
      candidate('Other', 'Other'),
      candidate('Happy', 'DAY6'),
      candidate('Happy', 'DAY6', 'second'),
    ];
    const picked = pickCover(list, 'Happy', 'Day6');
    expect(picked).toEqual({ candidate: list[1], matched: true });
  });

  it('제목과 가수가 모두 맞는 후보가 뒤쪽(2~5위)에 있어도 그것을 고른다', () => {
    const list = [
      candidate('Happy (Cover)', 'Karaoke Band'),
      candidate('Happy', 'Day6'),
    ];
    expect(pickCover(list, 'Happy', 'Day6')).toEqual({
      candidate: list[1],
      matched: true,
    });
  });

  it('제목만 맞으면 그 후보를 고르되 확인 필요(matched=false)로 표시한다', () => {
    const list = [
      candidate('Another Song', 'Another'),
      candidate('Happy', 'Unknown Artist'),
    ];
    expect(pickCover(list, 'Happy', 'Day6')).toEqual({
      candidate: list[1],
      matched: false,
    });
  });

  it('맞는 후보가 없으면 1위를 고르되 확인 필요로 표시한다(영문 표기 케이스)', () => {
    const list = [
      candidate('Red Peter', 'Hanroro'),
      candidate('Other', 'Other'),
    ];
    expect(pickCover(list, '빨간 피터', '한로로')).toEqual({
      candidate: list[0],
      matched: false,
    });
  });
});
