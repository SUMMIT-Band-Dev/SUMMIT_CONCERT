---
spec_id: WORK06-T2
revision: 0
---

# WORK06-T2 — 어드민 곡 관리 보강 (곡 삭제 · 드래그 순서 변경 · 곡 수 배지)

## 배경

- work06의 둘째 단위다. 전체 범위는 `docs/specs/prd-team-setup.md` 6.2·8절에 있고, 이 명세와 다르면 **이 명세가 우선**한다
- WORK06-T1(#100, 2026-11-30 운영 배포)이 API를 준비했다
  - `DELETE /songs/:id` → 200, 그 팀의 남은 곡 `SongResponse[]` (1..N 재번호)
  - `PATCH /teams/:teamId/songs/reorder` 본문 `{ songIds: string[] }` → 200, 재정렬된 `SongResponse[]`. 팀의 곡 id **전체**와 집합이 같아야 하고 부분 목록은 400
  - `SongResponse.songOrder: number | null`, `GET /teams` 항목에만 `songCount: number`
- 어드민은 아직 이를 쓰지 않는다
  - `apps/admin/src/lib/api/songs.ts`·`song-table.tsx` 주석은 "삭제 엔드포인트 없음", "순서는 서버가 id 순으로 고정, 재정렬 기능 없음"이라고 적혀 있다
  - `apps/admin/src/lib/api/types.ts`의 `Song`에 `songOrder`, `Team` 목록에 `songCount`가 없다
  - 확인 대화상자 공용 컴포넌트가 없다. T5(팀 세팅 반영)도 같은 대화상자를 쓴다
- 팀 드래그 재정렬은 이미 있다 (`apps/admin/src/components/teams/team-day-table.tsx`, `@dnd-kit` 6.3.1·sortable 10.0.0). 곡 재정렬은 이 패턴을 따른다
- 어드민 테스트는 vitest `environment: "node"`, `src/**/*.test.ts`만 실행한다 (`apps/admin/vitest.config.ts`). 컴포넌트 렌더 테스트 환경이 없으므로 로직은 `src/lib/`의 순수 함수로 빼서 테스트한다

## 범위

**포함** (모두 `apps/admin/src/` 아래)

- 타입·API 함수: `Song.songOrder`, 팀 목록 항목의 `songCount`, `deleteSong`, `reorderTeamSongs`
- 공용 확인 대화상자 `ConfirmDialog`
- 곡 표: 순서 열, 드래그 순서 변경, 곡별 삭제(확인 대화상자)
- 곡 관리 왼쪽 팀 목록의 곡 수 배지 (4·6곡이 아니면 경고)
- 곡 수가 바뀌는 동작 뒤 팀 목록(`songCount`) 갱신, 팀 재정렬 뒤에도 `songCount` 유지
- 순수 함수와 그 단위 테스트, 이 단위로 사실과 달라지는 기존 주석·안내 문구 수정

**제외**

- API·DB 변경 — T1에서 끝났다. `apps/api/`는 바꾸지 않는다
- 공개 사이트 정렬 — WORK06-T3. 이 단위 배포 후에도 공개 사이트는 T3 전까지 곡을 `id` 순으로 보여 준다
- 팀 삭제 UI — PRD 9절 (팀 세팅 반영으로만 삭제)
- 팀 세팅 화면 — WORK06-T5
- 키보드 드래그(`KeyboardSensor`) — 팀 표도 `PointerSensor`만 쓴다. 같은 수준으로 맞춘다
- 의존성 추가·버전 변경 (`package.json`·`package-lock.json`). 대화상자는 기존 `src/components/ui/dialog.tsx`로 만든다
- 정책 경로와 `docs/specs/`는 바꾸지 않는다

## 설계 결정

### 타입 (`src/lib/api/types.ts`)

- `Song`에 `songOrder: number | null`을 추가한다 (미러링: `apps/api/src/songs/dto/song-response.ts`)
- `TeamListItem = Team & { songCount: number }`를 추가한다 (미러링: `apps/api/src/teams/dto/team-response.ts`의 `TeamListItemResponse`). `Team`에는 `songCount`를 넣지 않는다 — 팀 등록·수정·재정렬·카드 이미지 응답에는 없다

### API 함수

- `src/lib/api/teams.ts`: `listTeams`의 반환 타입을 `Promise<TeamListItem[]>`로 바꾼다. 다른 팀 함수의 반환 타입은 그대로 `Team`·`Team[]`
- `src/lib/api/songs.ts`에 추가한다 (경로의 id는 기존 함수처럼 `encodeURIComponent`)
  - `deleteSong(id, options?)` → `apiRequest<Song[]>(\`/songs/${id}\`, { method: "DELETE", ...options })` — 본문 없음
  - `reorderTeamSongs(teamId, songIds, options?)` → `apiRequest<Song[]>(\`/teams/${teamId}/songs/reorder\`, { method: "PATCH", body: { songIds }, ...options })`
- `songs.ts`·`teams.ts` 머리 주석과 `listTeamSongs` 주석의 "삭제 엔드포인트 없음", "재정렬 기능 없음", "id 오름차순 고정" 문장을 현재 계약(`songOrder` → `id` 순 정렬, 삭제·재정렬 가능)으로 고친다. 팀 삭제 엔드포인트가 없다는 `teams.ts` 설명은 사실이므로 유지한다

### 순수 함수 (`src/lib/`)

- `src/lib/reorder.ts` — `moveId(ids: readonly string[], activeId: string, overId: string): string[] | null`
  - `activeId`를 `overId` 자리로 옮긴 새 배열을 돌려준다. 같은 id이거나 둘 중 하나가 `ids`에 없으면 `null`
  - 입력 배열을 바꾸지 않는다
  - `team-day-table.tsx`의 `handleDragEnd` 안 splice 로직을 이 함수로 바꾸고, 곡 표도 같은 함수를 쓴다 (동작은 그대로)
- `src/lib/songs/song-count.ts` — `EXPECTED_SONG_COUNTS = [4, 6] as const`, `isExpectedSongCount(count: number): boolean` (4 또는 6이면 `true`, 0을 포함한 그 밖의 값은 `false`)

### 공용 확인 대화상자 (`src/components/common/confirm-dialog.tsx`)

- `src/components/ui/dialog.tsx`의 `Dialog`·`DialogContent`·`DialogHeader`·`DialogTitle`·`DialogDescription`·`DialogFooter`로 만든다
- props: `open`, `onOpenChange`, `title`, `description`, `children?`(본문, 예: 삭제 대상 목록), `confirmLabel`, `cancelLabel?`(기본 "취소"), `destructive?`(확인 버튼 `variant="destructive"`), `pending?`, `errorMessages?: string[]`, `onConfirm: () => void`
- `pending`이 `true`이면 확인·취소 버튼을 비활성화하고, Esc·바깥 클릭·닫기 버튼으로도 닫히지 않는다 (요청 중 닫혀 결과를 놓치지 않게)
- `errorMessages`가 있으면 확인 버튼 위에 `role="alert"`로 보여 준다
- 대화상자는 `onConfirm`만 부르고 닫지 않는다. 성공 뒤 닫는 것은 호출하는 쪽이 정한다 (실패하면 열린 채 오류를 보여 줌)
- 모든 문자열은 텍스트로만 렌더링한다 (`dangerouslySetInnerHTML` 금지, work05 D9)

### 곡 표 (`src/components/songs/song-table.tsx`)

- 열: 드래그 핸들 · 순서 · 커버 · 곡 제목 · 가수 · 동작(수정 · 커버 · 삭제)
  - 순서 열은 표시 순서의 1부터 번호 (`team-day-table.tsx`와 같이 `index + 1`)
- **드래그 순서 변경** — `team-day-table.tsx`와 같은 방식이다
  - `DndContext` + `PointerSensor`(`activationConstraint: { distance: 4 }`) + `SortableContext`(`verticalListSortingStrategy`)
  - 놓으면 `moveId`로 새 순서를 만들어 **현재 표의 곡 id 전체**를 `reorderTeamSongs(team.id, nextIds)`로 보낸다
  - 낙관적 갱신은 하지 않는다. 요청 중에는 임시 순서로 보여 주며 "순서 적용 중…"을 표시하고, 성공하면 응답으로 `queryKeys.teamSongs(team.id)` 캐시를 `setQueryData`한다. 실패하면 오류 메시지(`ApiError.messages`)를 표 위에 보여 주고 원래 순서로 돌아간다
- **삭제** — 동작 열의 "삭제" 버튼(`variant="destructive"`, `size="sm"`)을 누르면 `ConfirmDialog`를 연다
  - 제목 "곡 삭제", 본문에 곡 제목·가수와 "연결된 유튜브 링크와 앨범 커버도 함께 지워지며 되돌릴 수 없습니다" 안내, 확인 버튼 "삭제"(`destructive`)
  - 확인하면 `deleteSong(song.id)`. 성공하면 응답(남은 곡)으로 `queryKeys.teamSongs(team.id)`를 `setQueryData`하고, 팀 목록을 무효화(`invalidateQueries({ queryKey: queryKeys.teams, exact: true })`)한 뒤 대화상자를 닫는다. 실패하면 대화상자를 연 채 오류를 보여 준다
- **동시 조작 막기**: 재정렬 요청 중에는 드래그 핸들과 삭제 버튼을 비활성화하고, 삭제 요청 중에는 드래그 핸들을 비활성화한다
- 컴포넌트 주석의 "순서 열이 없다 …" 문단을 현재 동작으로 고친다

### 곡 수 배지와 팀 목록 갱신

- `songs-page-client.tsx`의 `TeamSelectButton` 오른쪽에 `Badge`로 `${songCount}곡`을 보여 준다. `isExpectedSongCount`가 `false`이면 `tone="warning"`, 아니면 `tone="neutral"`
- 곡 수가 바뀌는 동작 뒤 팀 목록을 다시 받는다
  - 곡 등록 성공 (`song-form-dialog.tsx`, 등록일 때만): 기존 곡 목록 무효화에 더해 `invalidateQueries({ queryKey: queryKeys.teams, exact: true })`
  - 곡 삭제 성공: 위 "삭제" 항목
- 팀 재정렬(`team-day-table.tsx`) 성공 시 `setQueryData`로 캐시를 바꿀 때, 응답 `Team`에는 `songCount`가 없으므로 **현재 캐시의 같은 id 항목에서 `songCount`를 옮겨** 넣는다 (캐시 타입 `TeamListItem[]`). 없으면 0
- `songs-page-client.tsx`의 `PageHeader` 설명을 "팀을 선택해 해당 팀의 곡을 등록·수정·삭제하고, 순서와 앨범 커버를 설정합니다."로 바꾼다

## 수용 기준

- AC-01 `types.ts`의 `Song`에 `songOrder: number | null`이 있고, `TeamListItem = Team & { songCount: number }`가 있으며, `Team`에는 `songCount`가 없다. `listTeams`의 반환 타입이 `Promise<TeamListItem[]>`이다
- AC-02 `songs.ts`에 `deleteSong`(본문 없는 `DELETE /songs/:id`, 반환 `Song[]`)과 `reorderTeamSongs`(`PATCH /teams/:teamId/songs/reorder`, 본문 `{ songIds }`, 반환 `Song[]`)가 있고, `src/lib/api/songs.test.ts`가 `apiRequest` 모킹으로 경로·메서드·본문(인코딩 포함)과 오류 전달을 확인한다 (`youtube.test.ts`와 같은 방식)
- AC-03 `songs.ts`·`teams.ts`·`song-table.tsx`에 "곡 삭제 엔드포인트가 없다", "곡 재정렬 기능이 없다", "순서는 id 오름차순으로 고정" 취지의 문장이 남아 있지 않다
- AC-04 `src/lib/reorder.ts`의 `moveId`가 앞→뒤·뒤→앞 이동, 같은 id(`null`), 없는 id(`null`), 입력 배열 불변을 `src/lib/reorder.test.ts`로 확인하고, `team-day-table.tsx`와 `song-table.tsx`가 모두 이 함수를 쓴다
- AC-05 `src/lib/songs/song-count.ts`의 `isExpectedSongCount`가 4·6에 `true`, 0·3·5·7에 `false`임을 `src/lib/songs/song-count.test.ts`가 확인한다
- AC-06 `src/components/common/confirm-dialog.tsx`가 설계 결정의 props를 받고 `ui/dialog.tsx`로 만들어졌으며, `pending`일 때 버튼이 비활성화되고 Esc·바깥 클릭·닫기 버튼으로 닫히지 않으며, `errorMessages`를 `role="alert"`로 보여 주고, `dangerouslySetInnerHTML`을 쓰지 않는다
- AC-07 곡 표에 드래그 핸들·순서 열이 있고, 드래그를 놓으면 표의 곡 id 전체를 `reorderTeamSongs`로 보내며, 성공 시 응답으로 `queryKeys.teamSongs(teamId)` 캐시를 `setQueryData`하고 실패 시 오류 메시지를 보여 준다 (낙관적 갱신 없음)
- AC-08 곡 표의 삭제 버튼이 `ConfirmDialog`(`destructive`)를 열고, 확인 시 `deleteSong`을 부르며, 성공 시 응답으로 `teamSongs` 캐시를 `setQueryData`하고 `queryKeys.teams`를 `exact: true`로 무효화한 뒤 닫고, 실패 시 열린 채 오류를 보여 준다
- AC-09 재정렬 요청 중에는 드래그 핸들과 삭제 버튼이, 삭제 요청 중에는 드래그 핸들이 비활성화된다
- AC-10 곡 관리 팀 목록의 각 팀에 `${songCount}곡` 배지가 있고 `isExpectedSongCount`가 `false`이면 `tone="warning"`이다. 곡 등록 성공 시 `queryKeys.teams`를 `exact: true`로 무효화한다
- AC-11 `team-day-table.tsx`의 재정렬 성공 처리가 캐시 항목의 `songCount`를 보존한다 (응답 `Team`에 `songCount`를 현재 캐시의 같은 id 값으로 합침)
- AC-12 `origin/develop` 대비 변경 파일이 모두 `apps/admin/src/` 아래에 있다 (`package.json`·`package-lock.json` 변경 없음)
- AC-13 `apps/admin`에서 `npm run lint`·`npm run build`·`npm run typecheck`·`npm test`가 통과한다
- AC-14 [manual] main 배포 후 `https://admin.summit-concert.live` 곡 관리에서 팀 목록 곡 수 배지(4·6곡 외 경고 색), 테스트 곡 등록 시 배지 +1, 드래그 순서 변경 후 새로고침해도 순서 유지, 테스트 곡 삭제 시 확인 대화상자 → 삭제 → 배지 −1과 남은 곡 순서 1..N을 확인한다 (머지 전 조건이 아니다)

## 테스트 계획

구현 후 **커밋하기 전에** `git add -A apps/admin`으로 스테이지하고 아래를 실행해 명령과 결과를 PR 본문에 남긴다.

```bash
# 저장소 루트에서 — 범위 확인 (AC-12)
git diff --cached --name-status origin/develop
git status --short
git diff --cached --name-only origin/develop -- apps/admin/package.json apps/admin/package-lock.json   # 기대: 출력 없음

# 남은 옛 문장 확인 (AC-03) — 기대: 출력 없음
git grep -n -E "삭제 엔드포인트는 없다|재정렬 기능이 없다|순서 열이 없다|id. 오름차순으로 \*\*서버가 고정" -- apps/admin/src/lib/api/songs.ts apps/admin/src/components/songs/song-table.tsx

# apps/admin 폴더에서
npm run lint
npm run typecheck
npm test
npm run build
```

- `npm test`에서 **이번 변경 목록(`git diff --cached --name-only origin/develop`)에 없는 파일**이 타임아웃(`Test timed out`)만으로 실패하면 멈추지 말고 그 파일만 `npx vitest run <파일>`로 다시 실행한다. 통과하면 진행하고, 전체 실행 결과와 단독 실행 결과를 둘 다 PR 본문에 적는다. 최종 판정은 CI의 `npm test`(AC-13)다
- 단독 실행에서도 실패하거나, 타임아웃이 아닌 실패이거나, 이번 변경 목록에 있는 파일이 실패하면 멈추고 보고한다. 타임아웃 값과 `vitest.config.ts`를 바꿔서 통과시키지 않는다
- 위 명령은 Windows PowerShell에서 `npm`이 실행 정책으로 막히면 멈추고 보고한다 (2026-11-30 `LocalMachine` `RemoteSigned`로 설정함)

### 사용자 확인 절차 (AC-14)

어드민 Vercel 프로덕션은 `main` 배포이고, 배포별 프리뷰 URL은 API CORS 허용 목록 밖이라 로그인이 막힌다 (`apps/api/deploy/README.md` 문제 해결). 그래서 확인은 `develop` → `main` 반영 후에 한다. 실제 팀의 곡 순서를 바꾸지 않도록 테스트 곡으로 확인한다.

1. `https://admin.summit-concert.live` → 곡 관리. 팀 목록 각 팀 오른쪽에 "N곡" 배지가 있고, 4·6곡이 아닌 팀은 경고 색이다
2. 곡이 있는 팀을 골라 "곡 등록"으로 제목 "배포 확인용", 가수 "테스트"를 등록한다 → 표 맨 아래에 붙고 배지가 1 늘어난다
3. "배포 확인용" 행의 핸들을 끌어 맨 위로 놓는다 → "순서 적용 중…" 뒤 순서 열이 1부터 다시 매겨진다. 새로고침해도 맨 위에 있다
4. "배포 확인용" 행의 "삭제" → 확인 대화상자에 곡 제목·가수와 되돌릴 수 없다는 안내가 보인다 → "삭제" → 행이 사라지고 남은 곡이 원래 순서로 1..N, 배지가 원래 숫자로 돌아온다
5. 팀 관리에서 팀 순서를 한 번 바꿨다가 되돌린 뒤 곡 관리로 돌아와도 배지 숫자가 그대로다 (AC-11)
