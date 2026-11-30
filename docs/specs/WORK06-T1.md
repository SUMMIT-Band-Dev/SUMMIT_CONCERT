---
spec_id: WORK06-T1
revision: 1
---

# WORK06-T1 — 곡 순서 컬럼 + 곡 삭제·재정렬 API

## 배경

- work06(팀 세팅: 큐시트 엑셀 일괄 반영)의 첫 단위다. 전체 범위는 `docs/specs/prd-team-setup.md`(PR #97)에 있고, 이 명세와 다르면 **이 명세가 우선**한다
- 지금 `Setlist`에는 곡 순서 컬럼이 없다. 곡 순서 = `id` 오름차순이라 새 곡은 항상 맨 뒤에 붙고, 순서 변경·중간 삽입이 불가능하다 (`apps/api/src/songs/songs.service.ts`의 `findAllByTeam` 주석)
- 곡 삭제 API가 없다. 큐시트와 곡 수가 다를 때 팀 안에서 곡을 빼거나 순서를 바꿀 방법이 없다
- 어드민 곡 관리 화면이 팀별 곡 수(4·6곡)를 보여 주려면 팀 목록에 곡 수가 필요하다
- 운영 DB 현황 (2026-11-28 조회): `Setlist` 64행, `teamId`가 NULL인 행 0건. anon 롤은 `Setlist`에 **테이블 단위** SELECT 권한이 있어 새 컬럼도 별도 GRANT 없이 공개 사이트에서 읽힌다
- 운영 DB의 `_prisma_migrations`에 **WORK05-T7의 `20261027120000_drop_youtube_review_objects`가 아직 없다** (미적용). `migrate deploy`는 대기 중인 마이그레이션을 순서대로 모두 적용하므로 배포 순서에 반영한다 ("배포 순서" 절)
- **r1 보완 (2026-11-30)**: r0 구현 중 `apps/api/src/youtube/youtube-url.service.spec.ts`가 실패했다. `YoutubeUrlService`도 `toSongResponse`를 쓰는데, 테스트의 Prisma mock 반환값에 `songOrder`가 없어 결과에 `songOrder: undefined`가 생기고 기대값(`toStrictEqual`)과 키가 달라진다. 운영 코드는 문제없다(실제 `update`는 전체 행을 반환). 이 파일이 r0의 허용 경로(AC-16) 밖이라 범위에 추가한다. 함께 테스트 계획의 타임아웃 처리 절차를 구체화한다

## 범위

**포함**

- 마이그레이션 `apps/api/prisma/migrations/20261128120000_add_setlist_song_order/migration.sql`과 롤백 문서 `apps/api/prisma/rollback/20261128120000_add_setlist_song_order.rollback.sql`
- `apps/api/prisma/schema.prisma`의 `Setlist`에 `songOrder`
- `SongsService`: 조회 정렬 변경, 등록 시 순서 부여, 삭제(`remove`)·재정렬(`reorder`) 추가
- 엔드포인트 `DELETE /songs/:id`, `PATCH /teams/:teamId/songs/reorder`
- 응답: `SongResponse.songOrder`, `GET /teams` 항목의 `songCount`
- 위 변경의 단위 테스트, `apps/api/README.md`의 엔드포인트 표
- `toSongResponse`를 쓰는 기존 테스트의 픽스처 보정: `apps/api/src/youtube/youtube-url.service.spec.ts`의 mock 반환값과 기대값에 `songOrder: null`을 더한다. **이 파일의 그 밖의 내용과 `apps/api/src/youtube/`의 운영 코드는 바꾸지 않는다**

**제외**

- 어드민 화면(곡 삭제 버튼·드래그 순서 변경·곡 수 배지) — WORK06-T2
- 공개 사이트 정렬(`src/lib/fetch-line-up-and-setlist.ts` 등) — WORK06-T3. 이 단위 배포 후에도 공개 사이트는 T3 전까지 `id` 순이다
- 팀 삭제·팀 세팅 일괄 반영 API — WORK06-T4
- `songOrder`의 NOT NULL·UNIQUE 제약 — 배포 사이 구 API가 만든 곡이 NULL일 수 있고, 재정렬 중간 상태가 겹치므로 두지 않는다
- 곡 변경 시 공개 사이트 재검증 — 셋리스트 조회는 no-store라 필요 없다 (work05 D2). `SongsService`에 `RevalidationService`를 주입하지 않는다
- DB에 접속하는 Prisma 명령(`migrate deploy`·`migrate dev`·`db push`·`migrate diff`)은 실행하지 않는다. 공유 폴더의 `apps/api/.env`는 운영 DB를 가리킨다. 적용은 사용자가 한다 (AC-15)
- 정책 경로와 `docs/specs/`는 바꾸지 않는다

## 설계 결정

### 마이그레이션 SQL

머리 주석에 `[배경]`·`[배포 순서]`·`[원자성]`·`[lock_timeout]`·`[백필]`을 쓰고(형식은 `20261027120000_drop_youtube_review_objects/migration.sql`을 따른다), 실행 문장은 이 순서로 정확히 셋이다. `BEGIN`·`COMMIT`은 쓰지 않는다 (파일 전체가 암묵적 트랜잭션).

```sql
SET LOCAL lock_timeout = '5s';

ALTER TABLE "Setlist" ADD COLUMN "songOrder" SMALLINT;

UPDATE "Setlist" AS s
SET "songOrder" = ranked.rn
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "teamId" ORDER BY id) AS rn
  FROM "Setlist"
) AS ranked
WHERE s.id = ranked.id;
```

- 백필은 지금 화면 순서(`id` 오름차순)를 그대로 1..N으로 옮긴다. 기본값(DEFAULT)은 두지 않는다
- `[배포 순서]` 주석에는 "DB 먼저, 코드 나중 — 새 API는 `songOrder`를 읽으므로 컬럼이 먼저 있어야 한다. 구 API는 새 컬럼을 읽지 않아 무해하다"를 적는다

### 롤백 문서

`20261027120000_drop_youtube_review_objects.rollback.sql`의 형식을 따른다 — 모든 SQL은 주석, 첫머리에 "적용하지 않는다"·"적용된 migration.sql은 수정하지 않는다" 경고.

- 0) 실행 순서: 되돌릴 때는 **코드 먼저, DB 나중** (새 코드는 컬럼을 읽으므로 이 커밋 이전 API를 먼저 배포한 뒤 컬럼을 지운다)
- 1) 확인 SQL: `_prisma_migrations`의 이 마이그레이션 행(`logs` 컬럼 제외), `information_schema.columns`에서 `Setlist.songOrder` 존재 여부
- 2) 되돌리는 SQL: `ALTER TABLE "Setlist" DROP COLUMN "songOrder";` (수동 실행용 `BEGIN; SET LOCAL lock_timeout = '5s'; … COMMIT;`과 정방향 마이그레이션용 두 형태)
- 3) Prisma 이력 처리: 실패 기록이면 `migrate resolve --rolled-back`, 성공 기록이면 더 늦은 타임스탬프의 정방향 DROP 마이그레이션을 새로 만든다 (이력은 append-only)
- 경고: 컬럼을 지우면 그동안 바꾼 곡 순서는 사라지고 `id` 순으로 돌아간다

### Prisma 스키마

`model Setlist`에 `songOrder Int? @db.SmallInt` 한 줄만 추가한다 (`LineUp.performanceOrder`와 같은 표기). 다른 모델은 바꾸지 않는다.

### 곡 순서 규칙 (`SongsService`)

- **조회** `findAllByTeam`: `orderBy: [{ songOrder: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }]`. 메서드 주석의 "순서 컬럼이 없다" 설명을 새 규칙으로 바꾼다
- **등록** `create`: 기존 트랜잭션에서 `lockTeamRow` 뒤에 같은 팀의 `songOrder` 최댓값을 `aggregate`로 구해 `+1`(곡이 없거나 모두 NULL이면 1)을 넣는다. 결과가 `SONG_ORDER_MAX`(= 32767, smallint 상한)를 넘으면 409
- **삭제** `remove(id): Promise<SongResponse[]>`
  1. 트랜잭션 안에서 곡을 `findUnique` — 없으면 404 (`SONG_NOT_FOUND_MESSAGE`)
  2. `teamId`가 있으면 `lockTeamRow`로 팀 행을 잠근 뒤 삭제하고, 남은 곡을 조회 정렬 순서대로 `songOrder = 1..N`으로 순차 갱신(`for` 루프, `Promise.all` 금지)
  3. 응답은 그 팀의 남은 곡 전체(조회 정렬). `teamId`가 NULL이면 삭제만 하고 빈 배열
  - 삭제 직전에 행이 사라진 경우(P2025)는 `mapRecordNotFound`로 404
- **재정렬** `reorder(teamId, dto): Promise<SongResponse[]>` — `TeamsService.reorder`와 같은 구조
  1. `songIds`를 `parseBigIntId`로 변환 (실패 시 400), 중복 id면 400
  2. 트랜잭션 안에서 `lockTeamRow` → 그 팀의 곡 id 전체와 **집합이 정확히 같아야** 진행. 팀에 없는 id가 있거나 개수가 다르면 400 (부분 목록 불가)
  3. 배열 순서대로 `songOrder = index + 1`을 순차 갱신하고, 갱신 후 조회 정렬로 그 팀 곡 전체를 반환
  - 곡이 0건인 팀에 대한 재정렬은 `ArrayNotEmpty`로 400
- 잠금 순서: 모든 경로가 `"Line Up"` 행을 먼저 잠그고 `Setlist`를 쓴다. `apps/api/src/common/lock-order.ts`의 `LOCK_ORDER = ['Line Up', 'Setlist']`와 `lock-order.spec.ts`는 바꾸지 않는다

### DTO·상수

- `apps/api/src/songs/dto/reorder-songs.dto.ts`의 `ReorderSongsDto { songIds: string[] }` — `reorder-teams.dto.ts`의 `teamIds`와 같은 데코레이터 조합(`@IsArray`·`@ArrayNotEmpty`·`@ArrayMaxSize(REORDER_MAX_SONGS)`·`@IsString({ each })`·`@Matches(/^\d+$/, { each })`)
- `songs.constants.ts`에 `SONG_ORDER_MAX = 32767`, `REORDER_MAX_SONGS = 50` 추가

### 엔드포인트

| 메서드·경로 | 컨트롤러 | 응답 |
| --- | --- | --- |
| `DELETE /songs/:id` | `SongsController.remove` (`ParseBigIntPipe`) | 200, 그 팀의 남은 곡 `SongResponse[]` |
| `PATCH /teams/:teamId/songs/reorder` | `TeamSongsController.reorder` (`ParseBigIntPipe`) | 200, 재정렬된 `SongResponse[]` |

- 두 컨트롤러 모두 `@Public()`을 붙이지 않는다 (전역 Guard가 인증을 요구)
- CORS는 이미 `DELETE`·`PATCH`와 `Authorization`·`Content-Type`을 허용한다 (`apps/api/src/common/cors.ts`) — `cors.ts`·`cors.spec.ts`를 바꾸지 않는다
- 두 컨트롤러 클래스 주석의 "곡 삭제는 MVP 스코프 밖" 문장을 지운다

### 응답 계약

- `SongResponse`에 `songOrder: number | null`을 추가하고 `toSongResponse`가 그대로 옮긴다. `toSongResponse`의 `Pick`에 `'songOrder'`를 넣는다
- `GET /teams`만 항목에 `songCount: number`(그 팀의 곡 수)를 더한다
  - `team-response.ts`에 `TeamListItemResponse = TeamResponse & { songCount: number }`와 매퍼 `toTeamListItemResponse`를 추가한다
  - `TeamsService.findAll`은 `include: { _count: { select: { songs: true } } }`로 한 번의 쿼리로 센다 (곡별 추가 쿼리 금지)
  - `POST /teams`·`PATCH /teams/:id`·`PATCH /teams/reorder`·`PUT /teams/:id/card-image`의 응답은 **바꾸지 않는다** (`TeamResponse` 그대로)

### 배포 순서 (AC-15)

운영 DB에 T7 마이그레이션이 미적용이므로, 이 단위의 `migrate deploy`는 T7과 T1을 함께 적용한다. T7은 "코드 먼저", T1은 "DB 먼저"라서 다음 순서를 지킨다.

1. 이 구현 PR 머지 **전**에, Lightsail API가 T7 코드(develop의 현재 API — 유튜브 검토 컬럼을 읽지 않음) 이상으로 배포돼 있는지 확인한다. 아니면 이 PR 머지 전 커밋으로 먼저 재배포한다
2. 구현 PR 머지
3. 사용자가 `apps/api`에서 `npx prisma migrate deploy` → T7 DROP과 이 마이그레이션이 차례로 적용된다
4. 확인 SQL (테스트 계획) 결과 확인
5. Lightsail API를 이 PR이 포함된 커밋으로 재배포 (`apps/api/deploy/README.md`)

## 수용 기준

- AC-01 `apps/api/prisma/migrations/20261128120000_add_setlist_song_order/migration.sql`이 있고, 머리 주석에 `[배경]`·`[배포 순서]`·`[원자성]`·`[lock_timeout]`·`[백필]`이 있으며, `BEGIN`·`COMMIT`이 없다
- AC-02 마이그레이션의 실행 문장이 "마이그레이션 SQL" 절의 세 문장(`SET LOCAL lock_timeout = '5s'` → `ADD COLUMN "songOrder" SMALLINT` → `ROW_NUMBER() OVER (PARTITION BY "teamId" ORDER BY id)` 백필)뿐이고 그 순서이며, `DEFAULT`·`NOT NULL`·`UNIQUE`·`DROP`이 없다
- AC-03 `apps/api/prisma/rollback/20261128120000_add_setlist_song_order.rollback.sql`이 있고 "롤백 문서" 절의 0)~3)과 경고를 담으며, 주석이 아닌 SQL 문장이 없다
- AC-04 `schema.prisma`의 `model Setlist`에 `songOrder Int? @db.SmallInt`가 있고, `schema.prisma`의 그 밖의 모델·필드는 바뀌지 않았다 (스키마 유효성은 CI의 `prisma generate` 단계가 확인한다 — AC-14)
- AC-05 `SongsService.findAllByTeam`이 `songOrder` 오름차순(NULL은 뒤) → `id` 오름차순으로 조회하고, 이를 확인하는 단위 테스트가 있다
- AC-06 `SongsService.create`가 팀 행 잠금 뒤 같은 팀의 `songOrder` 최댓값 + 1(없으면 1)을 저장하고, 상한 초과 시 409이며, 각각 단위 테스트가 있다
- AC-07 `DELETE /songs/:id`가 `SongsController.remove`로 연결되고, 서비스는 팀 행을 잠근 뒤 삭제하고 남은 곡의 `songOrder`를 1..N으로 다시 매겨 그 팀의 남은 곡 전체를 반환한다. 없는 곡은 404다. 단위 테스트가 잠금 → 삭제 → 재번호 호출 순서와 404를 확인한다
- AC-08 `PATCH /teams/:teamId/songs/reorder`가 `TeamSongsController.reorder`로 연결되고, 서비스는 팀의 곡 집합과 정확히 같을 때만 배열 순서대로 `songOrder`를 1..N으로 갱신해 반환한다. 중복 id·팀에 없는 id·누락은 400, 없는 팀은 404다. 각각 단위 테스트가 있다
- AC-09 `ReorderSongsDto`가 "DTO·상수" 절의 규칙대로 검증하고(빈 배열·숫자 문자열이 아닌 id·51개 이상은 400), `songs.constants.ts`에 `SONG_ORDER_MAX = 32767`과 `REORDER_MAX_SONGS = 50`이 있으며, DTO 단위 테스트가 있다
- AC-10 `SongResponse`에 `songOrder: number | null`이 있고 `toSongResponse`가 값을 옮기며, 응답 매퍼 테스트가 이를 확인한다
- AC-11 `GET /teams` 응답 항목에 `songCount`가 있고 `TeamsService.findAll`이 `_count`를 쓰는 단일 `findMany`로 센다. `create`·`update`·`reorder`와 카드 이미지 응답에는 `songCount`가 없다. 단위 테스트가 이를 확인한다
- AC-12 컨트롤러 스펙이 두 새 핸들러의 경로(`:id`, `reorder`)·메서드(`DELETE`, `PATCH`)·`@Public()` 부재·서비스 위임 인자를 고정한다
- AC-13 `cors.ts`·`cors.spec.ts`·`lock-order.ts`·`lock-order.spec.ts`가 바뀌지 않았고, `SongsService`의 생성자가 `PrismaService`만 받는다
- AC-14 `apps/api`에서 `npm run build`·`npm run typecheck`·`npm run lint`·`npm test`가 통과한다
- AC-15 [manual] 구현 PR 머지 후 사용자가 "배포 순서" 절대로 운영 DB에 `npx prisma migrate deploy`를 적용하고 확인 SQL 결과가 기대값과 같으며, API 재배포 후 곡 삭제·재정렬이 동작한다 (머지 전 조건이 아니다)
- AC-16 `origin/develop` 대비 변경 파일이 `apps/api/prisma/`, `apps/api/src/songs/`, `apps/api/src/teams/` 아래와 `apps/api/README.md`, `apps/api/src/youtube/youtube-url.service.spec.ts`에만 있다

## 테스트 계획

구현 후 **커밋하기 전에** `apps/api` 변경을 `git add -A apps/api`로 스테이지하고 아래를 실행해 명령과 결과를 PR 본문에 남긴다.

```bash
# 저장소 루트에서 — 범위 확인 (AC-16)
git diff --cached --name-status origin/develop
git status --short
git diff --cached --name-only origin/develop -- apps/api/src/common/cors.ts apps/api/src/common/cors.spec.ts apps/api/src/common/lock-order.ts apps/api/src/common/lock-order.spec.ts   # 기대: 출력 없음 (AC-13)

# apps/api 폴더에서 — DB에 접속하지 않는 명령만
# prisma.config.ts가 DATABASE_URL을 요구하므로 CI(.github/workflows/ci.yml)와 같이 접속하지 않는 더미 값을 준다
DATABASE_URL="postgresql://localhost:5432/ci" npx prisma validate
DATABASE_URL="postgresql://localhost:5432/ci" npx prisma generate
npm run build
npm run typecheck
npm run lint
npm test
```

- `npm test`에서 **이번 변경 목록(`git diff --cached --name-only origin/develop`)에 없는 파일**이 타임아웃(`Test timed out`)만으로 실패하면 — 예: `src/app.setup.spec.ts`, `src/common/cors.spec.ts` — 멈추지 말고 그 파일만 `npx vitest run <파일>`로 다시 실행한다. 단독 실행이 통과하면 진행하고, 전체 실행 결과와 단독 실행 결과를 둘 다 PR 본문에 적는다. 최종 판정은 CI의 `npm test`(AC-14)다
- 단독 실행에서도 실패하거나, 타임아웃이 아닌 실패이거나, 이번 변경 목록에 있는 파일이 실패하면 멈추고 보고한다
- 테스트의 타임아웃 값(`testTimeout`, `it(..., timeout)`)이나 `vitest.config.ts`를 바꿔서 통과시키지 않는다 (`cors.spec.ts`는 AC-13으로 변경 금지)
- `migrate deploy`·`migrate dev`·`db push`는 실행하지 않는다

### 사용자 확인 절차 (AC-15)

1. Lightsail API가 T7 코드 이상인지 확인 (아니면 이 PR 머지 전 커밋으로 재배포)
2. 구현 PR 머지 후 `apps/api`에서 `npx prisma migrate deploy` — 출력에 `20261027120000_drop_youtube_review_objects`와 `20261128120000_add_setlist_song_order` 두 개가 적용됐다고 나온다
3. 확인 SQL — 기대: 첫 줄 0행, 둘째 줄 0, 셋째 줄 0 (첫 줄은 2026-11-28 운영 데이터에 같은 백필 규칙을 `WITH`로 시뮬레이션해 0행임을 확인했다)

   ```sql
   SELECT "teamId" FROM "Setlist" GROUP BY "teamId"
   HAVING MIN("songOrder") <> 1 OR MAX("songOrder") <> COUNT(*) OR COUNT(DISTINCT "songOrder") <> COUNT(*);
   SELECT COUNT(*) FROM "Setlist" WHERE "songOrder" IS NULL;
   SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'Setlist' AND column_name = 'youtube_review_status';
   ```

4. Lightsail API 재배포 (`apps/api/deploy/README.md`)
5. 어드민 로그인 토큰으로 테스트 곡을 하나 등록 → `PATCH /teams/:teamId/songs/reorder`로 순서를 바꿔 응답 순서 확인 → `DELETE /songs/:id`로 그 곡을 지우고 남은 곡이 1..N인지 확인 (어드민 화면은 T2 전까지 이 기능이 없으므로 API 직접 호출)
