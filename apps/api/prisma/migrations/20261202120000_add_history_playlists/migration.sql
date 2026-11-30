-- 과거 무대 보기(유튜브 재생목록) 테이블 추가
--
-- [배경] 어드민이 유튜브 재생목록 링크를 등록하면 API가 재생목록·영상 정보를 읽어 이 테이블에 저장하고,
-- 공개 사이트는 이 테이블을 읽어 갤러리와 영상 목록을 보여 준다(방문자가 열 때마다 유튜브를 호출하지 않는다).
-- [배포 순서] DB 먼저, 코드 나중. 새 테이블이라 구 코드는 영향을 받지 않는다.
-- [원자성] 파일 전체가 하나의 암묵적 트랜잭션으로 실행되며 도중 실패하면 전부 롤백된다.
-- [lock_timeout] 새 테이블만 만들므로 기존 테이블 잠금은 없지만, 20261021120000과 같은 방침으로 5초를 건다.
-- [권한] Supabase public 스키마의 신규 테이블·시퀀스에는 anon·authenticated 권한이 기본 부여된다.
-- RLS는 TRUNCATE를 막지 못하므로 권한도 회수하고, 공개 사이트의 anon SELECT만 다시 허용한다.
-- 쓰기는 RLS를 우회하는 postgres 계정의 API만 수행한다. 시퀀스 권한도 모두 회수한다.
SET LOCAL lock_timeout = '5s';

CREATE TABLE "HistoryPlaylist" (
    "id" BIGSERIAL NOT NULL,
    "youtubePlaylistId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "thumbnailUrl" TEXT,
    "sortOrder" INTEGER NOT NULL,
    "syncedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HistoryPlaylist_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HistoryVideo" (
    "id" BIGSERIAL NOT NULL,
    "playlistId" BIGINT NOT NULL,
    "youtubeVideoId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "channelTitle" TEXT,
    "thumbnailUrl" TEXT,
    "durationSeconds" INTEGER,
    "position" INTEGER NOT NULL,

    CONSTRAINT "HistoryVideo_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HistoryPlaylist_youtubePlaylistId_key" ON "HistoryPlaylist"("youtubePlaylistId");
CREATE INDEX "HistoryPlaylist_sortOrder_idx" ON "HistoryPlaylist"("sortOrder");
CREATE UNIQUE INDEX "HistoryVideo_playlistId_position_key" ON "HistoryVideo"("playlistId", "position");

ALTER TABLE "HistoryVideo" ADD CONSTRAINT "HistoryVideo_playlistId_fkey"
    FOREIGN KEY ("playlistId") REFERENCES "HistoryPlaylist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "HistoryPlaylist" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HistoryVideo" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "HistoryPlaylist" FROM anon, authenticated;
REVOKE ALL ON TABLE "HistoryVideo" FROM anon, authenticated;

GRANT SELECT ON TABLE "HistoryPlaylist" TO anon;
GRANT SELECT ON TABLE "HistoryVideo" TO anon;

CREATE POLICY "HistoryPlaylist anon select" ON "HistoryPlaylist" FOR SELECT TO anon USING (true);
CREATE POLICY "HistoryVideo anon select" ON "HistoryVideo" FOR SELECT TO anon USING (true);

-- 시퀀스 이름을 가정하지 않고 조회하며, 하나라도 찾지 못하면 파일 전체를 롤백한다.
DO $$
DECLARE
    playlist_seq TEXT;
    video_seq TEXT;
BEGIN
    playlist_seq := pg_get_serial_sequence('"HistoryPlaylist"', 'id');
    video_seq := pg_get_serial_sequence('"HistoryVideo"', 'id');

    IF playlist_seq IS NULL OR video_seq IS NULL THEN
        RAISE EXCEPTION '신규 테이블의 id 시퀀스를 찾지 못했습니다. 권한 회수를 건너뛸 수 없어 중단합니다.';
    END IF;

    EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM anon, authenticated', playlist_seq);
    EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM anon, authenticated', video_seq);
END
$$;
