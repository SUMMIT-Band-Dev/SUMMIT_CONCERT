---
spec_id: WORK06-T6
revision: 0
---

# WORK06-T6 — 팀 세팅 초안 편집 (오류 칸 수정 · 텍스트 편집 · 드래그 순서 · 곡/팀 추가·삭제 · 일차 이동)

## 배경

- work06의 여섯째 단위다. WORK06-T5(#114, 2026-12-01 main 배포)로 팀 세팅 화면이 생겼지만, 운영에서 실제 큐시트를 올려 보니 두 가지가 막혔다 (사용자 확인, 2026-12-01)
  - 곡명 칸 하나가 `기린- 쏜애플`(하이픈 앞 공백 없음)이라 파싱 오류가 났고, **오류가 하나라도 있으면 모든 버튼이 비활성**이라 화면에서 아무것도 할 수 없었다 (`team-setup-page-client.tsx`의 `parsedDraft`·`validDraft`)
  - 화면에서 고칠 수 있는 것이 "가수↔제목 바꾸기"뿐이라, 오탈자·순서·빠진 곡을 고치려면 엑셀을 고쳐 다시 올려야 한다
- 사용자 결정 (2026-12-01)
  - 형식이 틀린 곡 칸과 팀 이름 줄이 없는 팀 칸은 **화면에서 고칠 수 있게** 한다. 구조가 깨진 오류(헤더 없음·순서 값 문제 등)만 계속 막는다
  - 편집 범위: 가수·제목·팀명 직접 입력, 곡 순서·팀 순서 변경, 곡 추가·삭제, 팀 추가·삭제·일차 이동 — **모두**
  - 순서 변경은 **드래그** (팀 관리·곡 관리와 같은 `@dnd-kit` 패턴)
- 지금 코드 (`apps/admin/src/`)
  - `lib/team-setup/cue-sheet.ts` `parseCueSheet` — T5 명세 "큐시트 파싱" 절대로 동작. ` - ` 없는 곡명과 이름 줄 없는 팀 칸을 `CueSheetError`로 낸다
  - `lib/team-setup/draft.ts` — 배열 인덱스로 찾는 `swapSingerTitle`, `toTeamSetupRequest`, `slotBadge`
  - `components/team-setup/team-setup-page-client.tsx` — 초안을 `ParsedDay[]`로 들고, 길이 초과 검사(`draftErrors`)를 컴포넌트 안에서 한다 (테스트 없음)
  - 드래그 패턴: `components/teams/team-day-table.tsx`·`components/songs/song-table.tsx` (`DndContext` + `PointerSensor({ activationConstraint: { distance: 4 } })` + `SortableContext(verticalListSortingStrategy)` + `useSortable` 손잡이), 순수 함수 `lib/reorder.ts`의 `moveId`
  - 길이 상한: `lib/teams/team-schema.ts`의 `TEAM_NAME_MAX_LENGTH`(100), `lib/songs/song-schema.ts`의 `SINGER_MAX_LENGTH`(100)·`SONG_TITLE_MAX_LENGTH`(200). 팀 세팅 상한: `lib/team-setup/limits.ts`의 `TEAM_SETUP_LIMITS`(일차 7·일차당 팀 30·곡 칸 12)
  - `lib/api/team-setup.ts` 첫 줄에 UTF-8 BOM이 있다 (T5 리뷰)
- 서버(`apps/api/src/team-setup/`, WORK06-T4)는 바꾸지 않는다. 서버는 팀명 중복(정규화: NFC → trim → 연속 공백 한 칸 → 소문자)·팀 안 곡 중복·`songs.length > slotCount`를 400으로 거부하고, 문자열은 앞뒤 공백을 뗀 뒤 비어 있으면 400이다

## 범위

**포함** (모두 `apps/admin/src/` 아래)

- `parseCueSheet`의 두 오류를 "고칠 수 있는 상태"로 바꾸기
- 편집 가능한 초안 모델과 편집·검증·요청 변환 순수 함수 (`lib/team-setup/draft.ts` 재작성) + 테스트
- 팀 세팅 화면의 초안 편집 UI (입력란·드래그·추가·삭제·일차 이동·문제 목록)
- `lib/api/team-setup.ts`의 BOM 제거 (내용 변경 없음)

**제외**

- API·DB 변경 (`apps/api/` 변경 금지), 의존성 추가·변경 (`package.json`·`package-lock.json` 변경 금지)
- 곡을 다른 팀으로 옮기기 (삭제 후 다른 팀에 추가로 대신한다), 일차(시트) 추가·삭제·순서 변경, 엑셀로 내보내기
- 편집 되돌리기(undo), 초안 자동 저장 (새로고침하면 사라진다 — 화면에 안내만 한다)
- 키보드 드래그 (`KeyboardSensor`) — 팀 관리·곡 관리와 같은 수준
- 서버 미리보기·반영 흐름 자체 (T5 그대로: 미리보기에 보낸 본문 + 미리보기 삭제 id로 반영)
- 정책 경로와 `docs/specs/`. work06 종료 기록은 머지 후 일반 브랜치 PR로 처리한다

## 설계 결정

### 파서 변경 (`lib/team-setup/cue-sheet.ts`)

- `ParsedSong`에 `raw: string | null`을 더한다. 정상 곡은 `null`
- **` - ` 없는 곡명 칸** (또는 나눈 한쪽이 빈 칸): 오류를 내지 않고 슬롯의 곡을 `{ singer: "", title: "", cell, raw: <앞뒤 공백 뗀 원문> }`으로 만든다. 그 밖의 곡명 처리(첫 ` - `에서 나누기·공백 정리)는 그대로다
- **이름 줄 없는 팀 칸** (0팀 아님, 줄 1개): 오류를 내지 않고 팀을 `{ label: 그 줄, teamName: "", … }`으로 만들어 정상 구간처럼 슬롯을 모은다
- **일차당 팀 수·팀당 곡 칸 수 상한과 "팀이 없습니다"**: 파서 오류에서 빼고 초안 검증(`validateDraft`)으로 옮긴다 (편집으로 고칠 수 있다)
- 파서 오류(`CueSheetError`)로 남는 것 — **화면이 계속 막는 구조 오류**: 헤더 없음, 팀 칸이 없는 곡 행, 순서 값 비어 있음(곡 칸 있음), 순서 값이 숫자 아님, 순서 값 중복, 시트 수 상한 초과. 메시지·칸 주소는 T5 그대로

### 초안 모델과 순수 함수 (`lib/team-setup/draft.ts`, 재작성)

```ts
export interface DraftSong { key: string; singer: string; title: string; cell: string | null; raw: string | null }
export interface DraftTeam { key: string; label: string | null; teamName: string; slotCount: number; cell: string | null; songs: DraftSong[] }
export interface DraftDay { key: string; sheetName: string; teams: DraftTeam[] }
export type Draft = DraftDay[];
```

- `key`는 드래그·React key·편집 대상 지정용 고정 문자열이다. 서버로 보내지 않는다
- `createDraft(days: ParsedDay[]): Draft` — 키는 `day-${d}`, `team-${d}-${t}`, `song-${d}-${t}-${s}` (파싱 결과의 인덱스)
- 새로 만드는 팀·곡의 키는 **호출하는 쪽이 넘긴다** (함수를 순수하게 유지). 화면은 `crypto.randomUUID()`로 만든 `new-team-…`·`new-song-…`를 쓴다
- 편집 함수 — 모두 **새 배열**을 돌려주고 입력을 바꾸지 않는다. 대상 키가 없으면 **입력을 그대로(같은 참조)** 돌려준다

  | 함수 | 동작 |
  | --- | --- |
  | `updateTeamName(draft, teamKey, value)` | `teamName = value` (입력 그대로 보관, 공백 정리는 요청 변환·검증에서) |
  | `updateSong(draft, songKey, field: "singer" \| "title", value)` | 그 필드를 `value`로 |
  | `swapSingerTitle(draft, teamKey, songKey?)` | `songKey`가 있으면 그 곡만, 없으면 그 팀 모든 곡의 `singer`·`title`을 맞바꿈 |
  | `addSong(draft, teamKey, songKey)` | 팀 끝에 `{ key: songKey, singer: "", title: "", cell: null, raw: null }`. 곡 수가 `slotCount`보다 커지면 `slotCount = 곡 수` |
  | `removeSong(draft, songKey)` | 곡 제거 (`slotCount`는 그대로) |
  | `moveSong(draft, teamKey, activeKey, overKey)` | 그 팀 안에서 `moveId`로 이동. `moveId`가 `null`이면 입력 그대로 |
  | `setSlotCount(draft, teamKey, value)` | `slotCount = value` (범위 검사는 `validateDraft`) |
  | `addTeam(draft, dayKey, teamKey)` | 그 일차 끝에 `{ key: teamKey, label: null, teamName: "", slotCount: 4, cell: null, songs: [] }` |
  | `removeTeam(draft, teamKey)` | 팀(과 그 곡) 제거 |
  | `moveTeam(draft, dayKey, activeKey, overKey)` | 그 일차 안에서 `moveId`로 이동 |
  | `moveTeamToDay(draft, teamKey, targetDayKey)` | 원래 일차에서 빼서 대상 일차 **끝**에 붙임. 같은 일차거나 대상이 없으면 입력 그대로 |

- `toTeamSetupRequest(draft): TeamSetupRequest` — 팀명·가수·제목은 **앞뒤 공백을 떼고 연속 공백을 한 칸으로** 줄여 보낸다. `teamName`·`slotCount`·`songs[{ singer, title }]`만 담는다 (`key`·`label`·`cell`·`raw`·`sheetName` 금지)
- `slotBadge(team: DraftTeam)` — T5와 같다 (`${songs.length}/${slotCount}곡`, `!isExpectedSongCount(slotCount) || songs.length !== slotCount`면 경고)
- `normalizeKey(value: string): string` — 서버와 같은 비교 정규화 (NFC → trim → `/\s+/g` → `" "` → 소문자)

### 초안 검증 (`validateDraft(draft): DraftIssue[]`, 같은 파일)

```ts
export interface DraftIssue { dayKey: string; teamKey: string | null; songKey: string | null; cell: string | null; message: string }
```

**문제가 하나라도 있으면 서버 미리보기·반영을 막는다.** 문자열은 앞뒤 공백을 떼고 연속 공백을 줄인 값으로 검사한다. 일차 → 팀 → 곡 순서로, 아래 순서대로 낸다. `cell`은 그 팀·곡의 `cell`(없으면 `null`)이다.

| 대상 | 조건 | `message` |
| --- | --- | --- |
| 일차 | 팀이 0개 | `팀이 없는 일차입니다. 팀을 추가하거나 다른 일차의 팀을 옮겨 주세요.` |
| 일차 | 팀이 `maxTeamsPerDay` 초과 | `일차별 팀은 30개까지 입력할 수 있습니다.` |
| 팀 | 팀명이 비어 있음 | `팀 이름을 입력해 주세요.` |
| 팀 | 팀명이 `TEAM_NAME_MAX_LENGTH` 초과 | `팀 이름은 100자를 넘을 수 없습니다.` |
| 팀 | 정규화 팀명이 **앞선 팀**(모든 일차 통틀어)과 같음 | `팀 이름이 중복되었습니다: <팀명>` |
| 팀 | `slotCount`가 1~`maxSlots` 정수가 아님 | `곡 칸 수는 1~12 사이로 입력해 주세요.` |
| 팀 | 곡 수 > `slotCount` | `곡 수가 곡 칸 수보다 많습니다. 곡 칸 수를 늘리거나 곡을 삭제해 주세요.` |
| 곡 | 가수·제목이 모두 비어 있고 `raw`가 있음 | `엑셀 곡명 형식을 확인해 가수와 제목을 입력해 주세요. (원문: <raw>)` |
| 곡 | (위가 아닐 때) 가수가 비어 있음 / 제목이 비어 있음 | `가수를 입력해 주세요.` / `곡 제목을 입력해 주세요.` |
| 곡 | 가수가 `SINGER_MAX_LENGTH` 초과 / 제목이 `SONG_TITLE_MAX_LENGTH` 초과 | `가수는 100자를 넘을 수 없습니다.` / `곡 제목은 200자를 넘을 수 없습니다.` |
| 곡 | 같은 팀 앞선 곡과 정규화 (가수, 제목)이 같음 | `같은 팀에 중복된 곡이 있습니다: <가수> - <제목>` |

- 숫자 상한은 메시지에 상수 값을 그대로 쓴다 (`TEAM_SETUP_LIMITS`, 길이 상수)
- T5의 화면 안 `draftErrors`는 지우고 이 함수로 대체한다

### 화면 (`components/team-setup/`)

컴포넌트는 필요하면 파일을 나눈다 (예: `draft-editor.tsx`, `draft-team-card.tsx`). 페이지 흐름(파일 선택 → 미리보기 → 확인 → 반영)과 T5의 서버 미리보기·확인 대화상자·결과 표시·오류 처리는 그대로 둔다.

- **파일을 읽은 뒤**: 파서 오류(구조 오류)가 있으면 지금처럼 `role="alert"` 목록만 보여 주고 **편집기를 그리지 않는다**. 없으면 `createDraft`로 초안을 만들어 편집기를 보여 준다
- **편집기**
  - 위쪽 안내 문구: `이 화면에서 고친 내용은 저장되지 않습니다. 반영하기 전에 새로고침하면 사라집니다.`
  - 일차마다 제목 `day{N} · 시트명`, 팀 목록(드래그), 맨 아래 **팀 추가** 버튼
  - 팀 카드: 드래그 손잡이(`aria-label="<팀명 또는 '새 팀'> 순서 옮기기"`), 공연 순서 번호(`index + 1`), **팀명 입력란**, **곡 칸 수 입력란**(`type="number"`, `min=1`, `max=12`), `slotBadge` 배지, **일차 이동** 선택 상자(다른 일차 목록, `day{N} · 시트명`), "이 팀 가수↔제목 모두 바꾸기", **팀 삭제** 버튼(초안에서만 빼므로 확인 대화상자 없음), 곡 목록(드래그), **곡 추가** 버튼
  - 곡 행: 드래그 손잡이, 곡 순서 번호, **가수 입력란**, **제목 입력란**, "가수↔제목", **삭제** 버튼. `raw`가 있으면 그 아래에 `엑셀 원문: <raw>`
  - 문제(`validateDraft`)가 있는 입력란은 `aria-invalid="true"`. 편집기 위에 문제 목록을 `role="alert"`로 보여 준다: `day{N} · <팀명 또는 '새 팀'>[ · <칸 주소>] · <메시지>`
- **드래그**: 팀은 일차별 `DndContext`/`SortableContext`, 곡은 팀별 `DndContext`/`SortableContext`. 센서는 `PointerSensor({ activationConstraint: { distance: 4 } })`, 손잡이에만 리스너를 건다. 놓으면 `moveTeam`·`moveSong`
- **초안이 바뀌는 모든 동작**(입력·바꾸기·추가·삭제·이동·드래그)은 서버 미리보기와 반영 결과를 지우고 미리보기 오류를 초기화한다 (T5의 바꾸기와 같은 규칙)
- **변경 미리보기·반영 버튼**: `validateDraft(draft).length === 0`이고 요청 중이 아닐 때만 활성. 본문은 `toTeamSetupRequest(draft)`
- 요청 중(파싱·미리보기·반영)에는 모든 입력·버튼·드래그 손잡이를 비활성화한다
- 모든 값은 텍스트·입력값으로만 렌더링한다 (`dangerouslySetInnerHTML` 금지)

## 수용 기준

- AC-01 `parseCueSheet`가 ` - ` 없는 곡명 칸을 오류 없이 `{ singer: "", title: "", raw: <원문>, cell }` 곡으로, 이름 줄 없는 팀 칸을 오류 없이 `teamName: ""` 팀으로 만들고, 일차당 팀 수·팀당 곡 칸 수 상한과 "팀이 없습니다"를 파서 오류로 내지 않는다. 구조 오류 여섯 가지는 T5와 같은 메시지·칸 주소로 남는다. `cue-sheet.test.ts`가 확인한다
- AC-02 `createDraft`가 설계의 키 규칙으로 초안을 만들고, 편집 함수 11개가 표대로 동작하며 모두 입력을 바꾸지 않고 새 배열을 돌려주고, 대상이 없으면 같은 참조를 돌려준다. `draft.test.ts`가 함수마다 확인한다
- AC-03 `addSong`이 곡 수가 `slotCount`를 넘으면 `slotCount`를 곡 수로 올리고, `removeSong`은 `slotCount`를 바꾸지 않으며, `moveTeamToDay`가 대상 일차 끝에 붙인다. 테스트가 있다
- AC-04 `toTeamSetupRequest`가 공백을 정리한 `teamName`·`slotCount`·`songs[{ singer, title }]`만 담는다 (키·셀·원문·시트명 없음). 테스트가 있다
- AC-05 `validateDraft`가 설계 표의 11개 조건을 표의 메시지·순서로 내고, 팀명 중복은 일차를 넘어 정규화(NFC·공백·대소문자)로 판정하며, 문제가 없는 초안은 빈 배열이다. 테스트가 있다
- AC-06 `team-setup-page-client.tsx`에 `draftErrors`가 없고, 화면의 검증은 `validateDraft` 하나로 한다
- AC-07 구조 오류가 있으면 편집기를 그리지 않고 오류 목록만 보이며, 없으면 편집기에 팀명·곡 칸 수·가수·제목 입력란, 일차 이동 선택 상자, 팀·곡 추가·삭제 버튼, 바꾸기 버튼, 팀·곡 드래그 손잡이가 있다
- AC-08 초안이 바뀌는 모든 동작이 서버 미리보기·반영 결과·미리보기 오류를 지우고, 변경 미리보기·반영 버튼은 `validateDraft`가 비어 있고 요청 중이 아닐 때만 활성이며, 요청 중에는 입력·버튼·손잡이가 비활성이다
- AC-09 팀 드래그는 일차 안에서 `moveTeam`, 곡 드래그는 팀 안에서 `moveSong`을 부르고, 센서·손잡이 구성이 `team-day-table.tsx`와 같다
- AC-10 `lib/api/team-setup.ts`의 BOM이 없고 그 밖의 내용은 바뀌지 않았으며, `apps/admin/src/`에 `dangerouslySetInnerHTML`이 새로 생기지 않았다
- AC-11 `origin/develop` 대비 변경 파일이 `apps/admin/src/` 아래에만 있다 (`package.json`·`package-lock.json`·`apps/api/` 변경 없음)
- AC-12 `apps/admin`에서 `npm run lint`·`npm run build`·`npm run typecheck`·`npm test`가 통과한다
- AC-13 [manual] main 배포 후 `https://admin.summit-concert.live` 팀 세팅에서 실제 큐시트를 올려 아래 "사용자 확인 절차"가 모두 기대대로 동작하고, 변경 미리보기에 편집한 내용(팀명·순서·곡)이 반영돼 보인다 (**반영 버튼은 누르지 않는다**)

## 테스트 계획

구현 후 **커밋하기 전에** `git add -A apps/admin`으로 스테이지하고 아래를 실행해 명령과 결과를 PR 본문에 남긴다.

```bash
# 저장소 루트에서 — 범위 확인 (AC-11) — 기대: apps/admin/src/ 아래만
git diff --cached --name-status origin/develop
git status --short

# 화면 안 검증 제거 확인 (AC-06) — 기대: 출력 없음
git grep -n "draftErrors" -- apps/admin/src

# BOM 제거 확인 (AC-10) — 기대: 출력 없음
git grep -l $'^\xEF\xBB\xBF' -- apps/admin/src

# 금지 API 확인 (AC-10) — 기대: 출력 없음
git diff --cached -U0 origin/develop -- apps/admin/src | grep -n "^+.*dangerouslySetInnerHTML"

# apps/admin 폴더에서
npm run lint
npm run typecheck
npm test
npm run build
```

- `npm test`에서 **이번 변경 목록에 없는 파일**이 타임아웃(`Test timed out`)만으로 실패하면 그 파일만 `npx vitest run <파일>`로 다시 실행한다. 단독 실행이 통과하면 진행하고 두 결과를 모두 PR 본문에 적는다. 최종 판정은 CI의 `npm test`(AC-12)다
- 단독 실행에서도 실패하거나, 타임아웃이 아닌 실패이거나, 이번 변경 목록에 있는 파일이 실패하면 멈추고 보고한다. 타임아웃 값과 `vitest.config.mts`를 바꿔서 통과시키지 않는다
- 실제 큐시트 파일을 테스트 픽스처로 쓰거나 저장소에 넣지 않는다. 운영 API를 호출하지 않는다

### 사용자 확인 절차 (AC-13)

`develop` → `main` 반영 후 `https://admin.summit-concert.live` → 팀 세팅에서 확인한다.

1. 하이픈 앞 공백이 빠진 곡 칸(`기린- 쏜애플` 같은 칸)이 있는 큐시트를 올린다 → 오류로 막히지 않고 편집기가 보이며, 그 곡 행에 `엑셀 원문: …`과 문제 목록이 보이고 변경 미리보기 버튼은 비활성이다
2. 그 곡의 가수·제목을 입력한다 → 문제 목록에서 사라지고 (다른 문제가 없으면) 변경 미리보기 버튼이 켜진다
3. 팀명 하나를 고쳐 본다. 곡 하나를 드래그해 순서를 바꾸고, 팀 하나를 드래그해 공연 순서를 바꾼다 → 번호가 다시 매겨진다
4. 곡 추가 → 빈 행과 "가수를 입력해 주세요" 문제가 생기고, 그 행을 삭제하면 사라진다
5. 팀 추가 → 빈 팀과 "팀 이름을 입력해 주세요" 문제가 생기고, 팀 삭제로 지운다
6. 팀 하나를 일차 이동으로 다른 일차로 옮긴다 → 그 일차 끝에 붙는다. 다시 원래 일차로 옮긴다
7. 곡 칸 수를 바꿔 배지 경고가 바뀌는지 본다
8. **변경 미리보기** → 3에서 바꾼 팀명·순서가 미리보기에 반영돼 보인다. **반영 버튼은 누르지 않는다**
