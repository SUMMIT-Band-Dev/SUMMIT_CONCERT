---
spec_id: WORK06-T5
revision: 1
---

# WORK06-T5 — 팀 세팅 화면 (큐시트 파싱 · 미리보기 · 반영)

## 배경

- work06의 마지막 단위다. 전체 범위는 `docs/specs/prd-team-setup.md` 2·3·4·6.1절에 있고, 이 명세와 다르면 **이 명세가 우선**한다
- WORK06-T4(#110, 2026-12-01 Lightsail 배포)가 API를 준비했다 (`apps/api/src/team-setup/`)
  - `POST /team-setup/preview` 본문 `{ days: [{ teams: [{ teamName, slotCount, songs: [{ singer, title }] }] }] }` → 200 `TeamSetupPreviewResponse` (`apps/api/src/team-setup/dto/team-setup-response.ts`). DB에 쓰지 않는다
  - `POST /team-setup/apply` 본문 = 위 본문 + `expectedDeleteTeamIds: string[]`·`expectedDeleteSongIds: string[]` → 200 `{ summary, revalidated }`. 서버가 다시 계산한 삭제 대상과 다르면 409, 동시 반영이면 409. 서버 트랜잭션 타임아웃은 30초다
  - 배열 순서가 곧 순서다: `days[i]` → `day${i + 1}`, 팀 배열 순서 → 공연 순서, 곡 배열 순서 → 곡 순서
  - 서버 검증 상한: 일차 7, 일차당 팀 30, 팀당 곡 칸(`slotCount`)·곡 12. 팀명·가수·제목은 앞뒤 공백 제거 후 비어 있으면 400
  - 팀명 중복·같은 팀 안 곡 중복·`songs.length > slotCount`는 서버가 메시지 배열로 400을 준다
- 어드민 현재 상태 (`apps/admin/`)
  - 메뉴는 `src/lib/nav.ts`의 `NAV_ITEMS`가 단일 출처이고, 아이콘은 `src/components/layout/sidebar.tsx`의 `NAV_ICONS`(href → lucide 아이콘)가 짝짓는다. `src/lib/nav.test.ts`가 메뉴 순서를 고정한다
  - 페이지 패턴: `src/app/(admin)/teams/page.tsx`(메타데이터만, Server Component) + `src/components/teams/teams-page-client.tsx`(TanStack Query)
  - 공용 확인 대화상자 `src/components/common/confirm-dialog.tsx` (WORK06-T2, props `open`·`onOpenChange`·`title`·`description`·`children`·`confirmLabel`·`destructive`·`pending`·`errorMessages`·`onConfirm`)
  - API 클라이언트 `src/lib/api/client.ts`의 `apiRequest`는 기본 타임아웃 15초이고 `timeoutMs`로 늘린다. 실패는 `ApiError`(`kind`: `network`·`timeout`·`conflict`·…, `status`, `messages`)
  - 곡 수 기준 함수 `src/lib/songs/song-count.ts`의 `isExpectedSongCount` (4·6이면 `true`)
  - TanStack Query 키 `src/lib/query-keys.ts`: `teams: ["teams"]`, `teamSongs(id): ["teams", id, "songs"]`
  - 테스트는 vitest `environment: "node"`, `src/**/*.test.ts`만 (`vitest.config.mts`). 컴포넌트 렌더 테스트 환경이 없으므로 로직은 `src/lib/`의 순수 함수로 둔다
  - 어드민에는 CSP가 있다 (`next.config.ts` → `src/lib/csp.ts`). 이 단위는 CSP를 바꾸지 않는다
  - 의존성은 정확한 버전으로 고정한다 (`package.json`에 `^` 없음)
- 엑셀 파서 `read-excel-file` 9.3.20 (MIT, 2026-11-19 배포)을 2026-12-01에 실제 큐시트 샘플(`26-2 공연 큐시트(팀장 작성용).xlsx`, 학생 데이터라 저장소 밖)로 확인했다
  - 기본 내보내기가 모든 시트를 `[{ sheet: string, data: (string | number | boolean | Date | null)[][] }]`로 돌려준다
  - `read-excel-file/browser`는 Web Worker를 쓰고, **`read-excel-file/universal`은 Worker 없이** `ArrayBuffer`를 받는다. 둘의 결과는 같다 (Node 진입점과 JSON 비교로 확인)
  - **시트 숨김 여부를 알려 주지 않는다.** 그래서 이 명세는 PRD 4.1의 "보이는 시트"를 "모든 시트"로 바꾼다 (샘플 두 시트는 모두 보임)
  - 샘플 구조: 헤더 6행(순서 A열·팀명 C열·곡명 D열, 13열). 병합된 팀 칸은 **첫 행에만 값**이 있고 나머지는 `null`. 순서는 숫자(0팀 예시는 `0`), 인터미션 행은 순서 칸이 문자열 `인터미션`이고 곡 칸은 `null`. 팀 칸은 `"N팀\n팀이름"` (줄바꿈 LF, 팀이름에 공백 포함 사례 있음). 1일차 7팀 중 4팀은 곡 칸이 모두 비어 있다(미작성). 곡 칸 하나는 ` - ` 앞이 공백 두 칸이다
- r1 보완 (2026-12-01, Codex 판정): 미리보기 응답의 `deleteTeams`에는 팀명·일차·곡 수만 있고 곡 상세는 유지 팀의 `deleteSongs`에만 있다. r0의 "삭제될 곡 전체 목록" 요구를 응답 범위로 줄였다 (API 변경 금지 유지, 추가 조회 없음)
- 반영(`apply`)은 운영 DB에서 아직 한 번도 실행되지 않았다. 이 화면의 첫 반영이 첫 실행이고, 지난 학기 15팀·64곡이 삭제된다 (PRD 10절)

## 범위

**포함** (모두 `apps/admin/` 아래)

- 의존성 `read-excel-file` **`9.3.20`** 추가 (`package.json` `dependencies`에 정확한 버전, `package-lock.json` 갱신). 다른 의존성은 추가·변경하지 않는다
- 큐시트 파싱 순수 함수, 미리보기 편집(가수↔제목 바꾸기)·요청 변환 순수 함수, 반영 오류 메시지 순수 함수, 각 테스트
- API 함수 `previewTeamSetup`·`applyTeamSetup`과 응답 타입, 테스트
- `/team-setup` 페이지와 화면 컴포넌트, 메뉴(맨 위)·아이콘, `nav.test.ts` 갱신

**제외**

- API·DB 변경 (`apps/api/` 변경 금지). 서버 응답의 영어 기본 검증 메시지는 화면이 먼저 상한을 검사해 피한다
- 시트 숨김 판별, 큐시트의 다른 열(시간·악기·음향·조명·비고) 읽기, 서버 측 파싱·파일 업로드
- 팀 관리·곡 관리 화면 변경 (곡 수 배지 등은 T2에서 끝났다)
- CSP 변경, Web Worker 사용 (`read-excel-file/browser`·`/web-worker` 진입점 금지)
- 실제 큐시트 파일을 저장소에 넣는 일 (Public 레포, 학생 데이터). 테스트는 구조를 본뜬 2차원 배열로만 쓴다
- 정책 경로와 `docs/specs/`. work06 종료 기록은 머지 후 일반 브랜치 PR로 처리한다

## 설계 결정

### 의존성과 불러오기

- `import("read-excel-file/universal")`을 **팀 세팅 화면 컴포넌트 안에서 동적으로** 불러온다 (파일을 고른 뒤에만 내려받게 해서 다른 화면 번들에 넣지 않는다). 정적 `import`나 다른 진입점(`read-excel-file`, `/browser`, `/node`, `/web-worker`)은 쓰지 않는다
- 파일은 `await file.arrayBuffer()`로 넘긴다. `src/lib/`의 순수 함수는 이 패키지를 import하지 않는다 (타입도 자체 정의)
- 파서가 예외를 던지면(엑셀이 아닌 파일 등) "엑셀(.xlsx) 파일을 읽지 못했습니다. 파일을 확인해 주세요."를 보여 준다. `<input type="file" accept=".xlsx">`

### 큐시트 파싱 (`src/lib/team-setup/cue-sheet.ts`)

```ts
export type CueSheetCell = string | number | boolean | Date | null;
export interface CueSheetInput { sheet: string; data: CueSheetCell[][] }
export interface ParsedSong { singer: string; title: string; cell: string }          // cell: 곡명 칸 주소 예 "D12"
export interface ParsedTeam { label: string; teamName: string; slotCount: number; songs: ParsedSong[]; cell: string } // label: 첫 줄 예 "1팀", cell: 팀 칸 주소
export interface ParsedDay { sheetName: string; teams: ParsedTeam[] }
export interface CueSheetError { sheetName: string; cell: string | null; message: string }
export interface CueSheetParseResult { days: ParsedDay[]; errors: CueSheetError[] }
export function parseCueSheet(sheets: CueSheetInput[]): CueSheetParseResult;
export function toCellAddress(rowIndex: number, columnIndex: number): string; // (11, 3) → "D12", (0, 26) → "AA1"
```

- **시트 = 일차**, 입력 순서대로 `days[0]`, `days[1]` … (화면에서 `day1`… 와 시트명을 함께 보여 준다)
- **헤더 행**: 위에서부터 처음으로, 앞뒤 공백을 뗀 문자열 셀 중에 `순서`와 정확히 같은 칸, `팀명`과 정확히 같은 칸, `곡명`으로 시작하는 칸이 모두 있는 행. 열 위치는 그 행에서 처음 맞는 칸이다 (열 위치를 고정하지 않는다). 없으면 오류 `{ cell: null, message: "헤더(순서·팀명·곡명)를 찾지 못했습니다." }`
- 헤더 아래 행을 차례로 읽는다. 행 길이가 짧으면 없는 칸은 `null`. 문자열은 앞뒤 공백을 떼고, 빈 문자열은 `null`로 본다
- **셀 값 읽기**: 순서 값은 유한한 숫자이거나 `/^\d+$/` 문자열(숫자로 바꿈)일 때 숫자. 팀 칸·곡 칸은 문자열만 인정한다
- **구간(팀) 규칙** — 한 행에서 이 순서로 판단한다
  1. 팀 칸이 비어 있지 않으면 **새 팀 구간**을 연다. 팀 칸을 `/\r?\n/`로 나눠 각 줄의 앞뒤 공백을 떼고 빈 줄을 버린다. 첫 줄이 `/^0\s*팀/`이면 **0팀 예시 구간**(통째로 무시). 그 밖에 줄이 2개 미만이면 오류 "팀 칸은 'N팀' 다음 줄에 팀 이름을 적어 주세요." (그 구간은 무시). 첫 줄이 `label`, 둘째 줄의 연속 공백을 한 칸으로 줄인 값이 `teamName`. 이 행도 아래 규칙으로 곡 칸 판단을 이어 간다
  2. 순서 칸이 문자열이고 `인터미션`을 포함하면 현재 구간을 닫는다 (그 행의 곡 칸은 읽지 않는다)
  3. 순서 값이 숫자면 곡 칸 하나(슬롯)다. 열린 구간이 없으면 오류 "팀 칸이 없는 곡 행입니다."(순서 칸 주소). 0팀 구간이면 무시
  4. 순서 칸이 비어 있으면: 열린 구간(0팀 제외)에서 곡 칸이 채워져 있으면 오류 "순서 값이 비어 있습니다."(순서 칸 주소), 아니면 그 행을 건너뛴다
  5. 그 밖의 순서 값(숫자가 아닌 문자열·불리언·날짜)은 0팀 구간이면 무시, 아니면 오류 "순서 값이 숫자가 아닙니다."(순서 칸 주소)
- **곡 칸 수** `slotCount` = 그 구간의 슬롯 행 수
- **곡 순서** = 슬롯을 순서 값 오름차순(같으면 행 순서)으로 놓은 뒤, 곡 칸이 채워진 슬롯만 차례로 `songs`에 넣는다. 비어 있는 곡 칸은 미작성(오류 아님)
- **팀 순서** = 시트 안에서 구간이 나온 순서
- **순서 값 중복**: 한 시트에서 0팀 구간을 뺀 슬롯끼리 순서 값이 같으면 두 번째 칸에 오류 "순서 값이 중복되었습니다."
- **곡명 칸**: 원문에서 **첫 번째 ` - `(공백-하이픈-공백)** 위치로 나눠 앞은 가수, 뒤는 제목. 양쪽 모두 앞뒤 공백을 떼고 연속 공백(줄바꿈 포함)을 한 칸으로 줄인다. ` - `가 없거나 어느 쪽이든 비면 오류 "곡명은 '음악가 - 곡 이름' 형식으로 적어 주세요."(곡명 칸 주소). 가수 안의 공백 없는 하이픈(`Sik-k, …`)은 나누지 않는다
- **상한** (서버와 같은 값, `src/lib/team-setup/limits.ts`의 `TEAM_SETUP_LIMITS = { maxDays: 7, maxTeamsPerDay: 30, maxSlots: 12 }`): 시트 수 초과는 `{ sheetName: 첫 초과 시트명, cell: null }` 오류, 일차의 팀 수 초과·팀의 곡 칸 수 초과는 그 시트·팀 칸 주소로 오류
- 헤더가 있는데 (0팀을 뺀) 팀이 하나도 없는 시트는 오류 "팀이 없습니다." (`cell: null`)
- 오류가 있어도 `days`는 읽은 데까지 채워 돌려준다. **오류가 하나라도 있으면 화면은 서버 미리보기·반영을 막는다**
- 팀명 중복·곡 중복은 파서가 판정하지 않는다 (서버 400 메시지를 그대로 보여 준다)

### 미리보기 편집과 요청 변환 (`src/lib/team-setup/draft.ts`)

```ts
export function swapSingerTitle(days: ParsedDay[], dayIndex: number, teamIndex: number, songIndex?: number): ParsedDay[];
export function toTeamSetupRequest(days: ParsedDay[]): TeamSetupRequest;
export function slotBadge(team: ParsedTeam): { text: string; warning: boolean };
```

- `swapSingerTitle`: `songIndex`가 있으면 그 곡만, 없으면 그 팀의 모든 곡의 `singer`·`title`을 맞바꾼 **새 배열**을 돌려준다. 입력은 바꾸지 않는다. 범위 밖 인덱스면 입력을 그대로(같은 참조) 돌려준다
- `toTeamSetupRequest`: `{ days: days.map(d => ({ teams: d.teams.map(t => ({ teamName, slotCount, songs: songs.map(s => ({ singer, title })) })) })) }`. `label`·`cell`·`sheetName`은 보내지 않는다 (서버는 선언되지 않은 필드를 400으로 거부한다)
- `slotBadge`: `text = \`${songs.length}/${slotCount}곡\``, `warning = !isExpectedSongCount(slotCount) || songs.length !== slotCount`

### 반영 오류 메시지 (`src/lib/team-setup/apply-error.ts`)

`applyErrorMessages(error: unknown): string[]`

- `ApiError`이고 `kind`가 `timeout` 또는 `network`면 `["반영 결과를 확인하지 못했습니다. 반영됐을 수 있으니 다시 시도하기 전에 '변경 미리보기'를 다시 실행해 확인해 주세요."]` (서버는 커밋했을 수 있다. 자동 재시도 금지)
- 그 밖의 `ApiError`는 `error.messages`
- `ApiError`가 아니면 `["알 수 없는 오류로 반영하지 못했습니다."]`

### API 함수 (`src/lib/api/team-setup.ts`)

- 타입: `TeamSetupRequest`, `ApplyTeamSetupRequest = TeamSetupRequest & { expectedDeleteTeamIds: string[]; expectedDeleteSongIds: string[] }`, `TeamSetupPreviewResponse`, `TeamSetupApplyResponse`, `TeamSetupWarningCode` — `apps/api/src/team-setup/dto/team-setup-response.ts`·`team-setup.dto.ts`를 그대로 옮긴다 (파일 머리에 미러링 출처 주석)
- `previewTeamSetup(body, options?)` → `apiRequest<TeamSetupPreviewResponse>("/team-setup/preview", { method: "POST", body, ...options })`
- `applyTeamSetup(body, options?)` → `apiRequest<TeamSetupApplyResponse>("/team-setup/apply", { method: "POST", body, timeoutMs: TEAM_SETUP_APPLY_TIMEOUT_MS, ...options })`, `TEAM_SETUP_APPLY_TIMEOUT_MS = 60_000` (서버 트랜잭션 30초 + 대기·재검증 여유)

### 화면 (`/team-setup`)

- `src/app/(admin)/team-setup/page.tsx`: 메타데이터 `"팀 세팅 · SUMMIT 관리자"`, `<TeamSetupPageClient />`만 렌더링 (`teams/page.tsx`와 같은 형태)
- 컴포넌트는 `src/components/team-setup/` 아래에 둔다. `PageHeader` 제목 "팀 세팅", 설명 "공연 큐시트(.xlsx)를 올려 팀·곡·순서를 한 번에 반영합니다."
- 메뉴: `NAV_ITEMS` **맨 앞**에 `{ href: "/team-setup", label: "팀 세팅" }`(그룹 없음), `NAV_ICONS`에 `"/team-setup": FileSpreadsheet`
- **흐름과 상태** (화면 상태는 컴포넌트 `useState`, 서버 호출은 `useMutation`)
  1. **파일 선택** → 동적 import로 읽기 → `parseCueSheet`. 새 파일을 고르면 이전 초안·서버 미리보기·반영 결과를 모두 지운다
  2. **파싱 오류**가 있으면 `role="alert"` 목록으로 `시트명 · 칸 주소 · 메시지`를 보여 주고, 아래 버튼들을 비활성화한다
  3. **초안 미리보기**: 일차마다 `day{N} · 시트명` 제목, 팀마다 공연 순서·팀명·`slotBadge` 배지(`warning`이면 `tone="warning"`)·곡 목록(`가수 - 제목`)과 곡별 "가수↔제목" 버튼, 팀별 "이 팀 가수↔제목 모두 바꾸기" 버튼. 바꾸기를 누르면 **서버 미리보기를 지운다** (다시 실행해야 반영 가능)
  4. **변경 미리보기** 버튼 → `previewTeamSetup(toTeamSetupRequest(draft))`. 보낸 요청 본문을 응답과 **함께 보관**한다(반영 때 같은 본문을 보내기 위해). 실패하면 `ApiError.messages`를 `role="alert"`로 보여 준다
  5. **서버 미리보기 표시**: 팀마다 `생성`/`갱신` 배지, 곡마다 `유지`/`추가`, 팀의 `deleteSongs`는 "삭제 예정"으로 취소선, `songsUnwritten` 팀은 "곡 미작성 — 기존 곡 유지"(갱신 팀) 표시, `deleteTeams`는 "삭제 예정 팀" 목록(팀명 · 일차(없으면 "미배정") · N곡), `warnings`의 `message` 목록. `hasChanges`가 `false`면 "변경 사항이 없습니다."를 보여 주고 반영 버튼을 비활성화한다
  6. **반영** 버튼(서버 미리보기가 있고 `hasChanges`일 때만 활성) → `ConfirmDialog`
     - 제목 "팀 세팅 반영", 설명 "아래 내용이 실제 팀 관리·곡 관리 데이터에 반영됩니다. 삭제한 팀·곡과 그 유튜브 링크·앨범 커버는 되돌릴 수 없습니다."
     - 본문: 생성·갱신 팀 수, 추가·유지 곡 수, 삭제될 곡 총수(`deleteSongIds.length`), 그리고 아래 두 목록 (모두 미리보기 응답만으로 만든다. 곡을 따로 조회하지 않는다)
       - **삭제될 팀**: `deleteTeams` 전체를 `팀명 · 일차(없으면 "미배정") · 소속 곡 N곡 함께 삭제`로. 삭제 팀의 곡은 제목을 나열하지 않는다 (응답에 곡 상세가 없고, 팀과 함께 전부 지워진다)
       - **유지 팀에서 삭제될 곡**: 각 팀의 `deleteSongs`를 `팀명 · 가수 - 제목`으로 (`songsUnwritten` 팀은 비어 있다)
     - 삭제 대상의 정확성은 서버가 보장한다: 반영 요청의 삭제 id 집합(미리보기의 `deleteTeamIds`·`deleteSongIds`)이 서버가 다시 계산한 값과 다르면 409로 거부된다
     - `confirmLabel` "반영", 삭제 대상이 하나라도 있으면 `destructive`
     - 확인 → 보관한 본문 + `expectedDeleteTeamIds: preview.deleteTeamIds`, `expectedDeleteSongIds: preview.deleteSongIds`로 `applyTeamSetup`
  7. **반영 성공**: 대화상자를 닫고, `queryClient.invalidateQueries({ queryKey: queryKeys.teams })`(접두사 일치 — 팀 목록과 모든 팀별 곡 목록), 서버 미리보기를 지우고, 결과 요약(`summary`의 여섯 숫자)과 공개 사이트 안내를 `role="status"`로 보여 준다. 안내는 `revalidated`가 `true`면 "반영했습니다. 공개 사이트 셋리스트에 바로 보입니다.", `false`면 "반영했습니다. 예매하기의 출연진 표시는 최대 1시간 늦게 바뀔 수 있습니다."
  8. **반영 실패**: 대화상자를 연 채 `applyErrorMessages(error)`를 `errorMessages`로 보여 준다. 409(미리보기 이후 변경·동시 반영)·타임아웃이면 서버 미리보기를 지워 다시 실행하게 한다
- 요청 중(파싱·미리보기·반영)에는 파일 선택·바꾸기·미리보기·반영 버튼을 비활성화한다
- 모든 셀 값·서버 메시지는 **텍스트로만** 렌더링한다 (`dangerouslySetInnerHTML` 금지, work05 D9)

## 수용 기준

- AC-01 `apps/admin/package.json`의 `dependencies`에 `"read-excel-file": "9.3.20"`이 추가되고 그 밖의 의존성 줄은 바뀌지 않았으며, `package-lock.json`의 `node_modules/read-excel-file` 버전이 `9.3.20`이다
- AC-02 `read-excel-file`을 불러오는 곳은 팀 세팅 화면 컴포넌트의 동적 `import("read-excel-file/universal")` 하나뿐이고, `src/lib/` 아래 파일은 이 패키지를 import하지 않는다
- AC-03 `parseCueSheet`가 헤더 텍스트로 열을 찾고(열 순서·헤더 행 위치가 달라도), 시트 순서대로 일차를, 구간 순서대로 팀을, 순서 값 오름차순으로 곡을 만들며, `slotCount`가 구간의 슬롯 행 수다. `cue-sheet.test.ts`가 샘플 구조(헤더 6행, 병합으로 `null`인 팀 칸, 인터미션 행, 0팀 예시, 6칸 팀, 순서가 뒤섞인 행)를 본뜬 2차원 배열로 확인한다
- AC-04 팀 칸 둘째 줄이 팀명(연속 공백 한 칸)이고, `0팀` 구간은 통째로 무시되며, 곡 칸이 모두 빈 팀은 `songs: []`·`slotCount` 유지로 나온다. 테스트가 있다
- AC-05 곡명 칸을 첫 ` - `에서 나눠 가수·제목으로 만들고 공백을 정리하며, `Sik-k, X - 제목`과 `가수  - 제목`(공백 두 칸)을 올바르게 나눈다. 테스트가 있다
- AC-06 오류 규칙 — 헤더 없음, 팀 이름 줄 없음, 팀 칸 없는 곡 행, 순서 값 비어 있음(곡 칸 있음), 숫자 아닌 순서 값, 순서 값 중복, ` - ` 없는 곡명, 팀 없는 시트, 상한 초과 — 이 각각 "큐시트 파싱" 절의 메시지와 시트명·칸 주소로 나온다. `toCellAddress`가 `(11, 3) → "D12"`, `(0, 26) → "AA1"`이다. 테스트가 있다
- AC-07 `swapSingerTitle`이 곡 하나·팀 전체를 맞바꾼 새 배열을 돌려주고 입력을 바꾸지 않으며, `toTeamSetupRequest`가 `teamName`·`slotCount`·`songs[{ singer, title }]`만 담고, `slotBadge`가 `"3/4곡"`·경고 여부를 설계대로 계산한다. `draft.test.ts`가 확인한다
- AC-08 `applyErrorMessages`가 `timeout`·`network`이면 결과 확인 안내 문장 하나, 그 밖의 `ApiError`면 `messages`, 그 밖이면 기본 문장을 돌려준다. 테스트가 있다
- AC-09 `previewTeamSetup`·`applyTeamSetup`이 `POST /team-setup/preview`·`/team-setup/apply`로 본문을 그대로 보내고, `applyTeamSetup`만 `timeoutMs: 60_000`을 넘기며, `src/lib/api/team-setup.test.ts`가 `apiRequest` 모킹으로 경로·메서드·본문·타임아웃·오류 전달을 확인한다 (`songs.test.ts`와 같은 방식)
- AC-10 `NAV_ITEMS`의 첫 항목이 `{ href: "/team-setup", label: "팀 세팅" }`(그룹 없음)이고 `nav.test.ts`가 새 순서를 고정하며, `sidebar.tsx`의 `NAV_ICONS`에 `"/team-setup"`이 있다
- AC-11 `/team-setup` 페이지가 "화면" 절의 흐름대로 동작한다 — 파싱 오류가 있으면 미리보기·반영 버튼 비활성, 바꾸기 후 서버 미리보기 지움, 반영은 서버 미리보기가 있고 `hasChanges`일 때만, 확인 대화상자에 삭제될 팀(`deleteTeams` 전체: 팀명·일차·곡 수)과 유지 팀에서 삭제될 곡(각 팀 `deleteSongs`: 팀명·가수·제목) 목록과 삭제 곡 총수(미리보기 응답 밖의 곡 조회 없음), 반영 요청 본문은 미리보기에 보낸 본문 + 미리보기의 삭제 id, 성공 시 `queryKeys.teams` 접두사 무효화와 결과·재검증 안내, 실패 시 대화상자 유지와 `applyErrorMessages` 표시
- AC-12 `apps/admin/src/` 아래에 `dangerouslySetInnerHTML`이 새로 생기지 않았다
- AC-13 `origin/develop` 대비 변경 파일이 `apps/admin/` 아래(`src/`·`package.json`·`package-lock.json`)에만 있고, `apps/admin/next.config.ts`·`src/lib/csp.ts`는 바뀌지 않았다
- AC-14 `apps/admin`에서 `npm run lint`·`npm run build`·`npm run typecheck`·`npm test`가 통과한다
- AC-15 [manual] main 배포 후 `https://admin.summit-concert.live` 팀 세팅에서 실제 큐시트를 올리면 일차·팀·곡 칸 수·미작성 팀이 엑셀과 같게 보이고, 가수↔제목 바꾸기가 동작하며, "변경 미리보기"가 삭제 예정 팀(지난 학기 팀)과 경고를 보여 준다 (**반영 버튼은 누르지 않는다** — 첫 반영은 아래 "첫 반영 절차"로 사용자가 따로 한다)

## 테스트 계획

의존성은 구현을 시작할 때 먼저 추가한다.

```bash
# apps/admin 폴더에서 — package.json·package-lock.json 갱신
npm install read-excel-file@9.3.20 --save-exact
```

구현 후 **커밋하기 전에** `git add -A apps/admin`으로 스테이지하고 아래를 실행해 명령과 결과를 PR 본문에 남긴다.

```bash
# 저장소 루트에서 — 범위 확인 (AC-13) — 기대: apps/admin/ 아래만
git diff --cached --name-status origin/develop
git status --short
git diff --cached --name-only origin/develop -- apps/admin/next.config.ts apps/admin/src/lib/csp.ts   # 기대: 출력 없음

# 의존성 확인 (AC-01) — 기대: +    "read-excel-file": "9.3.20", 한 줄만 추가
git diff --cached origin/develop -- apps/admin/package.json

# 불러오는 곳 확인 (AC-02) — 기대: 화면 컴포넌트의 import("read-excel-file/universal") 한 곳만
git grep -n "read-excel-file" -- apps/admin/src

# 금지 API 확인 (AC-12) — 기대: 출력 없음
git diff --cached -U0 origin/develop -- apps/admin/src | grep -n "^+.*dangerouslySetInnerHTML"

# apps/admin 폴더에서
npm run lint
npm run typecheck
npm test
npm run build
```

- `npm install`이 네트워크·실행 정책 문제로 실패하면 멈추고 보고한다. 다른 버전·다른 패키지로 바꾸지 않는다
- `npm test`에서 **이번 변경 목록에 없는 파일**이 타임아웃(`Test timed out`)만으로 실패하면 그 파일만 `npx vitest run <파일>`로 다시 실행한다. 단독 실행이 통과하면 진행하고 두 결과를 모두 PR 본문에 적는다. 최종 판정은 CI의 `npm test`(AC-14)다
- 단독 실행에서도 실패하거나, 타임아웃이 아닌 실패이거나, 이번 변경 목록에 있는 파일이 실패하면 멈추고 보고한다. 타임아웃 값과 `vitest.config.mts`를 바꿔서 통과시키지 않는다
- 실제 큐시트 파일을 테스트 픽스처로 쓰거나 저장소에 넣지 않는다. 운영 API를 호출하지 않는다

### 사용자 확인 절차 (AC-15)

어드민 프로덕션은 `main` 배포이고 배포별 프리뷰 URL은 API CORS 밖이라 로그인이 막힌다. 그래서 `develop` → `main` 반영 후 확인한다.

1. `https://admin.summit-concert.live` → 사이드바 맨 위 **팀 세팅**
2. 실제 큐시트(.xlsx)를 고른다 → 일차마다 `day1 · 시트명`, 팀이 엑셀 순서대로, 팀마다 `작성 곡 수/곡 칸 수` 배지가 엑셀과 같다. 곡을 적지 않은 팀은 `0/4곡`처럼 경고 배지다. 0팀 예시는 없다
3. 곡 하나에서 "가수↔제목"을 눌러 바뀌는지, 다시 눌러 원래대로 돌아오는지 본다
4. **변경 미리보기** → 모든 팀이 `생성`, 지난 학기 팀이 "삭제 예정 팀"(곡 수 포함), 경고 목록이 보인다
5. **반영 버튼은 누르지 않는다**

## 첫 반영 절차 (사용자, 머지 조건 아님)

첫 반영은 지난 학기 팀·곡을 모두 지운다. 큐시트가 완성된 뒤(미작성 팀이 없을 때) 진행한다.

1. Supabase 대시보드 → Table Editor에서 `Line Up`·`Setlist`를 각각 **Export → CSV**로 내려받아 보관한다 (또는 Database → Backups에서 최근 백업 시각 확인)
2. 팀 세팅에서 큐시트를 올리고 **변경 미리보기** → 삭제 예정 팀·곡과 경고를 확인한다
3. **반영** → 확인 대화상자의 삭제 목록을 확인하고 "반영"
4. 결과 요약을 확인하고, 팀 관리·곡 관리와 공개 사이트 `/setlist`·`/event-goods`를 새로고침해 순서를 확인한다
5. 실패하면 서버 트랜잭션이 롤백되어 데이터는 그대로다. 화면의 오류 문구를 그대로 기록해 Claude에 전달한다. "반영 결과를 확인하지 못했습니다"가 나오면 다시 누르지 말고 변경 미리보기를 다시 실행해 반영 여부부터 확인한다
