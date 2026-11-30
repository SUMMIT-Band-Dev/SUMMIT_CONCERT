-- 홍보 영상 링크 컬럼 추가 (티켓 안내 → 홍보 영상 교체)
--
-- [배경] 공개 '홍보 영상' 페이지에 영상 2개를 놓고, 누르면 어드민이 등록한 링크로 이동한다.
-- 링크는 공연당 하나뿐인 값이라 Concert(행 1개)에 컬럼으로 둔다. 비어 있으면(NULL) 공개 사이트가
-- 가운데에 'Coming Soon!'이 적힌 빈 칸을 보여 준다.
-- [배포 순서] DB 먼저, 코드 나중 — 새 API가 이 컬럼을 읽고 쓰므로 컬럼이 먼저 있어야 한다.
-- 구 API·구 공개 사이트는 이 컬럼을 읽지 않아 무해하다. 공개 사이트는 이 컬럼 조회가 실패해도(컬럼이 아직 없어도)
-- 빈 칸으로 대체해 빌드·화면이 깨지지 않게 만들어 두었다.
-- [원자성] 파일 전체가 하나의 암묵적 트랜잭션으로 실행되며 도중 실패하면 전부 롤백된다.
-- [lock_timeout] 컬럼 추가는 Concert에 ACCESS EXCLUSIVE를 잡는다(행이 1개뿐이라 순식간이다).
-- 5초 안에 잠그지 못하면 실패한다.
SET LOCAL lock_timeout = '5s';

ALTER TABLE "Concert" ADD COLUMN "promoVideo1Url" TEXT;
ALTER TABLE "Concert" ADD COLUMN "promoVideo2Url" TEXT;
