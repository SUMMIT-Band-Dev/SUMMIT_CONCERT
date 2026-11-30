-- 공연 포스터 동영상 컬럼 추가 (QA 4차)
--
-- [배경] 홈 메인 배경을 이미지 대신 동영상으로 자동 재생한다. 동영상이 없거나 재생되지 않으면
-- 기존 posterImageUrl 이미지가 그대로 보인다. 그래서 이미지 컬럼은 건드리지 않고 컬럼만 하나 더한다.
-- [배포 순서] DB 먼저, 코드 나중 — 새 API와 공개 사이트가 이 컬럼을 읽으므로 컬럼이 먼저 있어야 한다.
-- 구 API·구 공개 사이트는 이 컬럼을 읽지 않아 무해하다.
-- [원자성] 파일 전체가 하나의 암묵적 트랜잭션으로 실행되며 도중 실패하면 전부 롤백된다.
-- [lock_timeout] 컬럼 추가는 Concert에 ACCESS EXCLUSIVE를 잡는다(행이 1개뿐이라 순식간이다).
-- 5초 안에 잠그지 못하면 실패한다.
SET LOCAL lock_timeout = '5s';

ALTER TABLE "Concert" ADD COLUMN "posterVideoUrl" TEXT;
