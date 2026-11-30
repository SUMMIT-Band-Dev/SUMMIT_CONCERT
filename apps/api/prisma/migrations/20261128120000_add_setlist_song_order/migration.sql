-- 곡 순서 컬럼 추가 (work06 T1)
--
-- [배경] 팀 안에서 곡을 삭제·재정렬할 수 있도록 곡 순서를 별도로 저장한다.
-- [배포 순서] DB 먼저, 코드 나중 — 새 API는 songOrder를 읽으므로 컬럼이 먼저 있어야 한다.
-- 구 API는 새 컬럼을 읽지 않아 무해하다. 대기 중인 T7 적용 전에는 T7 코드 이상을 배포한다.
-- [원자성] 파일 전체가 하나의 암묵적 트랜잭션으로 실행되며 도중 실패하면 전부 롤백된다.
-- [lock_timeout] 컬럼 추가는 Setlist에 ACCESS EXCLUSIVE를 잡는다. 5초 안에 잠그지 못하면 실패한다.
-- [백필] 팀별 기존 id 오름차순을 유지해 1..N으로 채운다. 구 API가 만든 NULL은 조회 시 뒤로 보낸다.
SET LOCAL lock_timeout = '5s';

ALTER TABLE "Setlist" ADD COLUMN "songOrder" SMALLINT;

UPDATE "Setlist" AS s
SET "songOrder" = ranked.rn
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "teamId" ORDER BY id) AS rn
  FROM "Setlist"
) AS ranked
WHERE s.id = ranked.id;
