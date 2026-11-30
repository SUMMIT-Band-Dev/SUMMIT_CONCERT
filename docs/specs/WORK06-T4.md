---
spec_id: WORK06-T4
revision: 0
---

# WORK06-T4 — 팀 세팅 반영 API (미리보기 · 반영)

## 배경

- work06의 넷째 단위다. 전체 범위는 `docs/specs/prd-team-setup.md` 3·5·8·10절에 있고, 이 명세와 다르면 **이 명세가 우선**한다
- 큐시트 엑셀은 어드민(브라우저)이 읽어 **구조화된 JSON**으로 보낸다 (PRD 확정 사항 #6). 엑셀 파싱·0팀 제외·가수↔제목 바꾸기·인터미션 처리는 WORK06-T5(어드민)의 일이고, 이 API는 정리된 팀·곡 목록만 받는다
- 지금 API에 있는 것 (`apps/api/src/`)
  - 팀: `teams/teams.service.ts` — 등록·수정·재정렬 후 `this.revalidation.revalidate(['lineup'])`를 부른다. 팀 삭제 엔드포인트는 없다
  - 곡: `songs/songs.service.ts` — `songOrder`(WORK06-T1), 곡 삭제·재정렬, `lockTeamRow`(`"Line Up"` 행 `FOR NO KEY UPDATE`), 비교용 `normalizeForCompare`(NFC·trim·소문자, **연속 공백은 줄이지 않음**)
  - 스키마 (`prisma/schema.prisma`): `LineUp { id BigInt, teamName, day String?, cardImageUrl String? @map("image_src"), performanceOrder Int? @db.SmallInt }`, `Setlist { id BigInt, teamId BigInt?, songOrder Int? @db.SmallInt, title, singer String?, albumCoverUrl, youtubeUrl }`. FK `fk_setlist_team`은 `NoAction`이라 팀을 지우려면 그 팀의 곡을 먼저 지워야 한다
  - 재검증: `revalidation/revalidation.service.ts`의 `revalidate(tags): Promise<boolean>` (실패해도 예외 없이 `false`). 공개 사이트의 `lineup` 태그는 예매하기 출연진(`getLineupByDay`)이 쓴다. `/setlist`·`/event-goods`는 no-store라 재검증이 필요 없다
  - 잠금 순서의 단일 출처: `common/lock-order.ts` (`"Line Up"` → `"Setlist"`), `common/lock-order.spec.ts`
  - 전역 `ValidationPipe`는 `whitelist`·`forbidNonWhitelisted`·`transform`·`stopAtFirstError` (`app.setup.ts`). 중첩 DTO 예: `concert-content/dto/update-concert-content.dto.ts`(`@ValidateNested({ each: true })` + `@Type`)
  - DB 연결은 Supabase Session pooler(포트 5432)다 (`prisma.config.ts`, `.env.example`). 트랜잭션 단위 advisory lock을 쓸 수 있다
- 운영 DB에는 지난 학기 팀 15개·곡 64개가 있고 새 큐시트와 팀명이 겹치지 않는다. 첫 반영은 사실상 "기존 팀 전체 삭제 + 새 팀 생성"이다 (PRD 1·10절)

## 범위

**포함** (모두 `apps/api/` 아래)

- 새 모듈 `src/team-setup/` — 컨트롤러, 서비스, 순수 계획 함수, DTO, 응답 타입, 상수, 각 테스트
- `POST /team-setup/preview` (쓰기 없음), `POST /team-setup/apply` (한 트랜잭션, 삭제 대상 대조, 동시 반영 거부, 커밋 후 `lineup` 재검증)
- `src/app.module.ts`에 `TeamSetupModule` 등록
- `src/common/lock-order.ts`의 경로 표와 `lock-order.spec.ts`의 경로 목록에 새 경로 추가 (`LOCK_ORDER` 상수는 그대로)
- `apps/api/README.md`의 엔드포인트 표에 한 줄 추가

**제외**

- 어드민 화면·엑셀 파서 — WORK06-T5
- DB 스키마·마이그레이션 변경 (`prisma/` 변경 금지). 이 단위는 마이그레이션이 없다
- 기존 팀·곡 API의 동작 변경, 단건 팀 삭제 엔드포인트 (PRD 9절)
- 삭제된 팀의 카드 이미지 Storage 파일 정리 — 고아 파일로 남긴다 (PRD 9절)
- 큐시트의 다른 열(악기·음향·조명·비고) 저장
- `cors.ts`·`cors.spec.ts` 변경 — `POST`와 `Authorization`·`Content-Type`은 이미 허용돼 있다
- 의존성 추가 (`package.json`·`package-lock.json` 변경 금지)
- 정책 경로와 `docs/specs/`. work06 상태 문서 갱신은 머지 후 일반 브랜치 PR로 처리한다

## 설계 결정

### 엔드포인트

| 메서드·경로 | 핸들러 | 본문 | 응답 |
| --- | --- | --- | --- |
| `POST /team-setup/preview` | `TeamSetupController.preview` | `TeamSetupRequestDto` | 200, `TeamSetupPreviewResponse` |
| `POST /team-setup/apply` | `TeamSetupController.apply` | `ApplyTeamSetupDto` | 200, `TeamSetupApplyResponse` |

- 두 핸들러 모두 `@HttpCode(HttpStatus.OK)` (`auth.controller.ts`와 같은 표기). 생성(201)이 아니라 계산·일괄 반영이다
- `@Public()`을 붙이지 않는다 (전역 Guard가 인증을 요구)
- 모듈 `TeamSetupModule`은 `RevalidationModule`을 import하고 `TeamSetupController`·`TeamSetupService`를 등록한다. `PrismaModule`은 전역이다

### 요청 DTO (`src/team-setup/dto/team-setup.dto.ts`)

배열 순서가 곧 순서다. 일차·공연 순서·곡 순서를 숫자로 받지 않는다 (`reorder-teams.dto.ts`와 같은 이유).

```ts
class TeamSetupSongDto  { singer: string; title: string }
class TeamSetupTeamDto  { teamName: string; slotCount: number; songs: TeamSetupSongDto[] }
class TeamSetupDayDto   { teams: TeamSetupTeamDto[] }
class TeamSetupRequestDto { days: TeamSetupDayDto[] }
class ApplyTeamSetupDto extends TeamSetupRequestDto {
  expectedDeleteTeamIds: string[];
  expectedDeleteSongIds: string[];
}
```

- `days[i]`는 `day${i + 1}`이다 (시트 순서 = 일차, PRD 4.1). `teams[j]`의 공연 순서는 `j + 1`, `songs[k]`의 곡 순서는 `k + 1`
- 검증 (위반은 전역 파이프의 400)
  - `days`: `@IsArray`·`@ArrayNotEmpty`·`@ArrayMaxSize(TEAM_SETUP_MAX_DAYS)`·`@ValidateNested({ each: true })`·`@Type(() => TeamSetupDayDto)`
  - `teams`: 같은 조합, `@ArrayMaxSize(TEAM_SETUP_MAX_TEAMS_PER_DAY)`. 팀이 없는 일차는 400
  - `teamName`: `create-team.dto.ts`의 팀명 규칙과 같다 (`@TrimString`·비어 있음 금지·`TEAM_NAME_MAX_LENGTH`, 같은 메시지 상수)
  - `slotCount`: `@IsInt`·`@Min(1)`·`@Max(TEAM_SETUP_MAX_SLOTS)`
  - `songs`: `@IsArray`·`@ArrayMaxSize(TEAM_SETUP_MAX_SLOTS)`·`@ValidateNested({ each: true })`·`@Type`. **빈 배열 허용** (미작성 팀)
  - `singer`·`title`: `create-song.dto.ts`와 같은 규칙과 메시지 상수 (`@TrimString`·비어 있음 금지·`SINGER_MAX_LENGTH`·`SONG_TITLE_MAX_LENGTH`)
  - `expectedDeleteTeamIds`·`expectedDeleteSongIds`: `@IsArray`(빈 배열 허용)·`@IsString({ each: true })`·`@Matches(/^\d+$/, { each: true })`, 상한 `TEAM_SETUP_MAX_EXPECTED_IDS`
- 상수 (`src/team-setup/team-setup.constants.ts`): `TEAM_SETUP_MAX_DAYS = 7`, `TEAM_SETUP_MAX_TEAMS_PER_DAY = 30`, `TEAM_SETUP_MAX_SLOTS = 12`, `TEAM_SETUP_MAX_EXPECTED_IDS = 1000`, `EXPECTED_SLOT_COUNTS = [4, 6] as const`, `TEAM_SETUP_LOCK_KEY = 2026112801`, `TEAM_SETUP_TX_TIMEOUT_MS = 30_000`, `TEAM_SETUP_TX_MAX_WAIT_MS = 5_000`, 아래 메시지 상수들

### 비교 정규화

`normalizeKey(value: string | null): string` = `(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()` (PRD 5절). **비교에만 쓰고 저장값에는 쓰지 않는다.** `songs.service.ts`의 `normalizeForCompare`는 바꾸지 않는다 (연속 공백 처리가 달라 공유하지 않는다).

- 팀 키 = `normalizeKey(teamName)`
- 곡 키 = `normalizeKey(singer) + '\u0000' + normalizeKey(title)`

### 계획 함수 (`src/team-setup/team-setup.plan.ts`, 순수 함수)

`planTeamSetup(input: TeamSetupRequestDto, current: CurrentTeam[]): TeamSetupPlan` — DB를 읽지 않고 쓰지도 않는다. 서비스가 현재 상태를 읽어 넘긴다.

```ts
interface CurrentSong { id: bigint; title: string; singer: string | null; songOrder: number | null }
interface CurrentTeam {
  id: bigint; teamName: string; day: string | null; performanceOrder: number | null;
  songs: CurrentSong[];   // songOrder 오름차순(NULL은 뒤) → id 오름차순으로 정렬돼 있다
}
```

1. **입력 차단 오류 → 400** (`BadRequestException`에 메시지 **배열**로 모두 모아 던진다)
   - 요청 전체에서 팀 키 중복 (일차가 달라도 중복) — 메시지에 팀명
   - 같은 팀 안 곡 키 중복 — 메시지에 팀명·곡
   - `songs.length > slotCount` — 메시지에 팀명
2. **DB 차단 오류 → 409**: `current`에 팀 키가 같은 팀이 2개 이상 — 메시지에 팀명. 입력 오류가 있으면 입력 오류(400)를 먼저 던진다
3. **팀 대응** (팀 키 기준, 일차와 무관)
   - 대응됨 → `action: 'update'`. `day`·`performanceOrder`만 바꾼다. `teamName`·`cardImageUrl`은 건드리지 않는다
   - 요청에만 있음 → `action: 'create'` (`cardImageUrl` 없음)
   - DB에만 있음 (일차·미배정 무관) → 삭제 대상. 그 팀의 곡도 모두 삭제 대상
4. **곡 대응** (대응된 팀 안에서, 곡 키 기준)
   - **미작성 보호**: 요청의 `songs`가 빈 배열이면 그 팀의 기존 곡은 대응·삭제·순서 변경 모두 하지 않는다 (`songsUnwritten: true`)
   - 대응됨 → `action: 'keep'`. 행을 유지하고 `songOrder`만 요청 순서로 바꾼다. `title`·`singer`·`albumCoverUrl`·`youtubeUrl`은 건드리지 않는다. 응답의 `singer`·`title`은 **DB 값**이다
   - DB에 같은 곡 키가 2개 이상이면 `current.songs` 순서의 첫 행만 대응시키고 나머지는 삭제 대상
   - 요청에만 있음 → `action: 'create'` (요청 값 그대로 저장)
   - DB에만 있음 → 삭제 대상
   - 새 팀의 곡은 모두 `create`
5. **경고** (반영 가능, 순서: 일차 → 팀 순서, 마지막에 전체 경고)

   | `code` | 조건 | `day`·`teamName` |
   | --- | --- | --- |
   | `UNUSUAL_SLOT_COUNT` | `slotCount`가 4·6이 아님 | 그 팀 |
   | `SONG_COUNT_MISMATCH` | `0 < songs.length < slotCount` | 그 팀 |
   | `SONGS_UNWRITTEN` | `songs.length === 0` (대응된 팀은 기존 곡 유지, 새 팀은 곡 없이 생성) | 그 팀 |
   | `DELETE_SONGS` | 대응된 팀에서 삭제될 곡이 있음 | 그 팀 |
   | `DELETE_TEAMS` | 삭제될 팀이 있음 (한 건, 팀 수 포함) | `null`·`null` |

   `message`는 사람이 읽는 한국어 문장이다
6. **변경 여부** `hasChanges`: 생성·삭제가 하나라도 있거나, 대응된 팀의 `day`·`performanceOrder`, 유지 곡의 `songOrder`가 현재 값과 하나라도 다르면 `true`. 같은 입력을 반영한 직후 상태로 다시 계산하면 `false`다 (멱등, PRD 5절 #5)
7. 삭제 id 목록 `deleteTeamIds`·`deleteSongIds`는 10진 문자열로, 숫자 오름차순 정렬. `deleteSongIds`는 **삭제될 팀의 곡과 대응된 팀에서 빠지는 곡을 모두** 담는다

### 응답 타입 (`src/team-setup/dto/team-setup-response.ts`)

id는 기존 응답처럼 문자열이다.

```ts
interface TeamSetupPreviewResponse {
  days: Array<{
    day: string;                        // 'day1' …
    teams: Array<{
      action: 'create' | 'update';
      teamId: string | null;            // create면 null
      teamName: string;                 // update면 DB 값, create면 요청 값
      performanceOrder: number;
      slotCount: number;
      songsUnwritten: boolean;
      songs: Array<{ action: 'keep' | 'create'; songId: string | null; singer: string | null; title: string; songOrder: number }>;
      deleteSongs: Array<{ songId: string; singer: string | null; title: string }>;
    }>;
  }>;
  deleteTeams: Array<{ teamId: string; teamName: string; day: string | null; songCount: number }>;
  deleteTeamIds: string[];
  deleteSongIds: string[];
  warnings: Array<{ code: TeamSetupWarningCode; day: string | null; teamName: string | null; message: string }>;
  hasChanges: boolean;
}

interface TeamSetupApplyResponse {
  summary: { createdTeams: number; updatedTeams: number; deletedTeams: number; createdSongs: number; keptSongs: number; deletedSongs: number };
  revalidated: boolean;
}
```

- `songsUnwritten`인 대응 팀은 `songs`·`deleteSongs`가 빈 배열이다 (기존 곡은 보여 주지 않고 건드리지도 않는다)
- `updatedTeams`는 대응된 팀 수(값이 실제로 바뀌었는지와 무관), `keptSongs`는 `keep` 곡 수

### 서비스 (`src/team-setup/team-setup.service.ts`)

생성자는 `PrismaService`와 `RevalidationService`만 받는다.

현재 상태 읽기 `loadCurrent(client)`: `lineUp.findMany({ include: { songs: { orderBy: [{ songOrder: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }] } }, orderBy: { id: 'asc' } })` **한 번**으로 읽어 `CurrentTeam[]`으로 바꾼다 (팀별 추가 쿼리 금지).

**미리보기** `preview(dto)`: 트랜잭션·잠금 없이 `loadCurrent(this.prisma)` → `planTeamSetup` → 응답. DB에 쓰지 않고 재검증도 부르지 않는다.

**반영** `apply(dto)`: `this.prisma.$transaction(fn, { timeout: TEAM_SETUP_TX_TIMEOUT_MS, maxWait: TEAM_SETUP_TX_MAX_WAIT_MS })` 안에서 이 순서로 진행한다.

1. **동시 반영 거부**: `` tx.$queryRaw`SELECT pg_try_advisory_xact_lock(${TEAM_SETUP_LOCK_KEY}) AS locked` `` — `false`면 409 `TEAM_SETUP_BUSY_MESSAGE` ("다른 팀 세팅 반영이 진행 중입니다. 잠시 후 다시 시도해 주세요."). 잠금은 트랜잭션이 끝나면 자동으로 풀린다
2. **팀 행 잠금**: `` tx.$queryRaw`SELECT id FROM "Line Up" FOR UPDATE` `` (전체 행). 곡 등록·수정·삭제·재정렬이 잡는 `FOR NO KEY UPDATE`와 충돌하므로, 반영 중에는 그 요청들이 기다린다
3. `loadCurrent(tx)` → `planTeamSetup(dto, current)` (400·409는 그대로 전파되어 롤백)
4. **삭제 대상 대조**: `dto.expectedDeleteTeamIds`·`expectedDeleteSongIds`를 각각 집합으로 보고 계획의 `deleteTeamIds`·`deleteSongIds`와 **정확히 같지 않으면** 409 `TEAM_SETUP_STALE_MESSAGE` ("미리보기 이후 데이터가 바뀌었습니다. 미리보기를 다시 실행해 주세요."). 순서·중복 표기는 따지지 않는다
5. **쓰기** — 모두 순차 실행(`for` 루프, `Promise.all` 금지)
   1. `setlist.deleteMany({ where: { id: { in: deleteSongIds } } })` (비어 있으면 생략)
   2. `lineUp.deleteMany({ where: { id: { in: deleteTeamIds } } })` (비어 있으면 생략). 곡을 먼저 지워야 FK에 걸리지 않는다
   3. 일차·팀 순서대로: `update` 팀은 `lineUp.update({ where: { id }, data: { day, performanceOrder } })`, `create` 팀은 `lineUp.create({ data: { teamName, day, performanceOrder } })` (`mapUniqueViolation`으로 감싸 `teams.service.ts`와 같은 id 충돌 메시지)
   4. 그 팀의 곡: `keep` 곡은 `setlist.update({ where: { id }, data: { songOrder } })`, `create` 곡들은 `setlist.createMany({ data: [...] })` 한 번 (`teamId`·`title`·`singer`·`songOrder`, `mapUniqueViolation`으로 `SONG_ID_CONFLICT_MESSAGE`). `songsUnwritten` 팀은 곡을 건드리지 않는다
6. 트랜잭션이 **커밋된 뒤** `this.revalidation.revalidate(['lineup'])`를 한 번 부르고 결과를 `revalidated`로 돌려준다. 트랜잭션이 실패하면 부르지 않는다

- 같은 입력을 두 번 반영해도 두 번째는 생성·삭제가 없다 (갱신 쿼리는 같은 값으로 실행돼도 된다)
- 반영과 같은 시점에 들어온 `POST /teams`(팀 등록)는 `FOR UPDATE`로 막히지 않는다 (새 행). 관리자 1인 전제라 수용한다 (PRD 10절) — 서비스 주석에 남긴다

### 잠금 순서 문서 (`src/common/lock-order.ts`, `lock-order.spec.ts`)

- `LOCK_ORDER` 상수와 `locksBefore`는 바꾸지 않는다
- 주석 표에 세 줄을 추가한다: `DELETE /songs/:id`(Line Up `FOR NO KEY UPDATE` → Setlist DELETE·UPDATE, 1→2), `PATCH /teams/:teamId/songs/reorder`(Line Up `FOR NO KEY UPDATE` → Setlist UPDATE, 1→2), `POST /team-setup/apply`(advisory lock → Line Up 전체 `FOR UPDATE` → Setlist DELETE·UPDATE·INSERT → Line Up DELETE·UPDATE·INSERT, 1→2). 마지막 행 설명에 "Line Up 행은 2단계에서 이미 잠겨 있어 이후 Line Up 쓰기는 새 잠금 대기를 만들지 않는다", "advisory lock은 이 경로만 잡으므로 다른 경로와 순환 대기가 생기지 않는다"를 적는다
- `lock-order.spec.ts`의 `paths`에 `['곡 삭제', ['Line Up', 'Setlist']]`, `['곡 재정렬', ['Line Up', 'Setlist']]`, `['팀 세팅 반영', ['Line Up', 'Setlist']]`를 추가한다

## 수용 기준

- AC-01 `TeamSetupController`가 `@Controller('team-setup')`이고 `preview`(`POST preview`)·`apply`(`POST apply`) 두 핸들러가 `@HttpCode(HttpStatus.OK)`이며, 클래스·핸들러에 `@Public()`이 없고, 서비스에 DTO를 그대로 넘긴다. 컨트롤러 스펙이 경로·메서드·응답 코드·`@Public()` 부재·위임 인자를 고정한다
- AC-02 `TeamSetupModule`이 `RevalidationModule`을 import하고 `AppModule`의 `imports`에 등록돼 있다
- AC-03 요청 DTO가 "요청 DTO" 절대로 검증하고, DTO 스펙이 다음을 400으로 확인한다: 빈 `days`, 팀이 없는 일차, `TEAM_SETUP_MAX_DAYS` 초과, 빈 팀명, `slotCount` 0·13·소수, 13곡, 빈 가수·제목, 선언되지 않은 필드, 숫자 문자열이 아닌 expected id. 빈 `songs`와 빈 expected 배열은 통과한다
- AC-04 `normalizeKey`가 NFC·앞뒤 공백 제거·연속 공백 한 칸·소문자를 적용하고, `songs.service.ts`의 `normalizeForCompare`는 바뀌지 않았다
- AC-05 `planTeamSetup`이 팀을 팀 키로 대응시켜 대응 팀은 `update`(`day`·`performanceOrder`만), 새 팀은 `create`, DB에만 있는 팀(미배정 포함)과 그 곡은 삭제 대상으로 만들고, `performanceOrder`를 일차별 1..N, `day`를 `day${i + 1}`로 정한다. 단위 테스트가 이를 확인한다
- AC-06 `planTeamSetup`이 대응 팀 안에서 곡 키로 `keep`(DB 값·`songOrder`만 변경)·`create`·삭제를 정하고, `songOrder`를 1..N으로 매기며, DB 중복 곡은 첫 행만 유지한다. 단위 테스트가 대소문자·연속 공백·NFD 입력의 대응, 유지 곡의 DB 표기 유지, 중복 곡 처리를 확인한다
- AC-07 곡이 빈 배열인 대응 팀은 기존 곡이 `keep`·삭제·순서 변경 어디에도 들어가지 않고 `songsUnwritten: true`이며 `SONGS_UNWRITTEN` 경고가 있다. 단위 테스트가 있다
- AC-08 입력 차단 오류(팀 키 중복 — 다른 일차 포함, 팀 안 곡 키 중복, `songs.length > slotCount`)는 모든 메시지를 담은 400, DB의 팀 키 중복은 409이며 입력 오류가 함께 있으면 400이 먼저다. 단위 테스트가 있다
- AC-09 경고 다섯 종이 "계획 함수" 5번 표의 조건·`day`·`teamName`대로 나오고, `deleteTeamIds`·`deleteSongIds`가 숫자 오름차순 문자열이며 `deleteSongIds`가 삭제 팀의 곡을 포함한다. 단위 테스트가 있다
- AC-10 같은 입력을 반영한 결과 상태로 다시 계획하면 생성·삭제가 없고 `hasChanges`가 `false`이며, 순서만 다를 때는 `true`다. 단위 테스트가 있다
- AC-11 `preview`가 `lineUp.findMany`(곡 포함) 한 번으로 현재 상태를 읽고, 트랜잭션·쓰기·재검증을 부르지 않는다. 서비스 스펙이 확인한다
- AC-12 `apply`가 `$transaction`을 `{ timeout: TEAM_SETUP_TX_TIMEOUT_MS, maxWait: TEAM_SETUP_TX_MAX_WAIT_MS }`로 열고, advisory lock → `"Line Up"` 전체 `FOR UPDATE` → 현재 상태 읽기 → 대조 → 곡 삭제 → 팀 삭제 → 팀 갱신·생성 → 곡 갱신·생성 순서로 실행한다. 서비스 스펙이 호출 순서를 확인한다
- AC-13 advisory lock이 `false`면 409(`TEAM_SETUP_BUSY_MESSAGE`), 삭제 대상이 기대값과 집합으로 다르면 409(`TEAM_SETUP_STALE_MESSAGE`)이고, 두 경우 모두 쓰기 쿼리와 재검증을 부르지 않는다. 순서만 다른 기대값은 통과한다. 서비스 스펙이 확인한다
- AC-14 `apply`가 성공하면 커밋 뒤 `revalidate(['lineup'])`를 한 번 부르고 그 결과와 `summary`를 돌려주며, 트랜잭션이 실패하면 부르지 않는다. `songsUnwritten` 팀의 곡에는 쓰기가 없고, 대응 팀 갱신 데이터에 `teamName`·`cardImageUrl`이 없다. 서비스 스펙이 확인한다
- AC-15 `lock-order.ts`의 `LOCK_ORDER`가 그대로이고 주석 표에 세 경로가 추가됐으며, `lock-order.spec.ts`의 `paths`에 세 항목이 추가됐다
- AC-16 `apps/api/README.md` 엔드포인트 표에 `POST /team-setup/preview`·`POST /team-setup/apply` 줄이 있다
- AC-17 `origin/develop` 대비 변경 파일이 `apps/api/src/team-setup/` 아래와 `apps/api/src/app.module.ts`, `apps/api/src/common/lock-order.ts`, `apps/api/src/common/lock-order.spec.ts`, `apps/api/README.md`뿐이다 (`prisma/`·`package.json`·`package-lock.json`·`cors.ts` 변경 없음)
- AC-18 `apps/api`에서 `npm run lint`·`npm run build`·`npm test`·`npm run typecheck`가 통과한다
- AC-19 [manual] 구현 PR 머지 후 Lightsail API를 재배포하고, 운영 API에 토큰 없이 `POST /team-setup/preview`를 호출하면 401이며, 로그인 토큰으로 테스트 계획의 "미리보기 확인" 요청을 보내면 200과 현재 15팀이 `deleteTeams`에 들어간 미리보기가 오고 DB는 바뀌지 않는다 (`apply`는 호출하지 않는다 — 실제 반영은 WORK06-T5 화면에서 한다)

## 테스트 계획

구현 후 **커밋하기 전에** `git add -A apps/api`로 스테이지하고 아래를 실행해 명령과 결과를 PR 본문에 남긴다.

```bash
# 저장소 루트에서 — 범위 확인 (AC-17)
git diff --cached --name-status origin/develop
git status --short
git diff --cached --name-only origin/develop -- apps/api/prisma apps/api/package.json apps/api/package-lock.json apps/api/src/common/cors.ts apps/api/src/common/cors.spec.ts apps/api/src/songs   # 기대: 출력 없음

# apps/api 폴더에서 — DB에 접속하지 않는 명령만
DATABASE_URL="postgresql://localhost:5432/ci" npx prisma generate
npm run lint
npm run build
npm run typecheck
npm test
```

- 서비스 스펙은 `PrismaService`를 대역으로 둔다 (`songs.service.spec.ts`처럼). 실제 DB에 접속하는 테스트를 만들지 않는다
- `npm test`에서 **이번 변경 목록에 없는 파일**이 타임아웃(`Test timed out`)만으로 실패하면 그 파일만 `npx vitest run <파일>`로 다시 실행한다. 단독 실행이 통과하면 진행하고 두 결과를 모두 PR 본문에 적는다. 최종 판정은 CI의 `npm test`(AC-18)다
- 단독 실행에서도 실패하거나, 타임아웃이 아닌 실패이거나, 이번 변경 목록에 있는 파일이 실패하면 멈추고 보고한다. 타임아웃 값과 `vitest.config.ts`를 바꿔서 통과시키지 않는다
- `migrate`·`db push`와 운영 API 호출은 하지 않는다

### 사용자 확인 절차 (AC-19)

DB를 바꾸지 않는 확인만 한다. 반영(`apply`)은 T5 화면에서 큐시트로 처음 실행한다.

1. 구현 PR 머지 후 Lightsail API를 develop 기준으로 재배포한다 (`apps/api/deploy/README.md`). 마이그레이션은 없다
2. 토큰 없이 호출 → `401`

   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" -X POST https://api.summit-concert.live/team-setup/preview -H "Content-Type: application/json" -d '{"days":[{"teams":[{"teamName":"배포 확인용","slotCount":4,"songs":[]}]}]}'
   ```

3. `https://admin.summit-concert.live`에 로그인한 탭에서 개발자 도구 콘솔을 열고 아래를 붙여넣는다 (토큰은 어드민이 `localStorage`의 `summit-admin-token`에 저장한 값을 그대로 쓰며, 화면에 출력하지 않는다)

   ```js
   const res = await fetch("https://api.summit-concert.live/team-setup/preview", {
     method: "POST",
     headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("summit-admin-token")}` },
     body: JSON.stringify({ days: [{ teams: [{ teamName: "배포 확인용", slotCount: 4, songs: [] }] }] }),
   });
   const body = await res.json();
   console.log(res.status, body.days?.[0]?.teams?.[0]?.action, body.deleteTeams?.length, body.warnings?.map((w) => w.code), body.hasChanges);
   ```

   기대 출력: `200 'create' 15 ['SONGS_UNWRITTEN', 'DELETE_TEAMS'] true` (팀 수는 그 시점 운영 DB의 팀 수)
4. 어드민 팀 관리·곡 관리를 새로고침해 아무것도 바뀌지 않았음을 확인한다

## 운영 주의 (T5에서 첫 반영 전)

- 첫 반영에서 지난 학기 팀·곡이 모두 삭제된다. 반영 전에 Supabase 백업 또는 `Line Up`·`Setlist` 내보내기를 확인한다 (PRD 10절)
