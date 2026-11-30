---
spec_id: WORK06-T3
revision: 0
---

# WORK06-T3 — 공개 사이트 팀·곡 정렬을 어드민 순서로 맞춤

## 배경

- work06의 셋째 단위다. 전체 범위는 `docs/specs/prd-team-setup.md` 7·8절에 있고, 이 명세와 다르면 **이 명세가 우선**한다
- 어드민에서 정한 순서가 이미 DB에 있다
  - `Line Up."performanceOrder"`: 일차별 공연 순서. 어드민 팀 관리에서 드래그로 바꾼다. 비어 있을 수 있다(`null`)
  - `Setlist."songOrder"`: 팀 안의 곡 순서(1..N). WORK06-T1(#100)이 추가·백필했고, WORK06-T2(#103)부터 어드민에서 드래그로 바꾼다. 비어 있을 수 있다(`null`)
  - 어드민 API의 정렬 기준은 팀 `day → performanceOrder → id`, 곡 `songOrder → id`다 (`apps/api`)
- 공개 사이트는 이 순서를 쓰지 않고 `id` 순으로 보여 준다
  - `src/lib/fetch-line-up-and-setlist.ts`의 `fetchLineUpRows`·`fetchSetlistRows`가 `.order("id", { ascending: true })`로 읽는다. `/setlist`(`src/app/setlist/page.tsx`)와 `/event-goods`(`src/app/event-goods/page.tsx`)가 이 두 함수를 쓴다
  - 홈 캐러셀(`src/components/ui/card-carousel.tsx`, Client Component)은 `useEffect`에서 `Line Up`을 직접 `.order("id")`로 읽는다
  - 그 뒤의 빌더(`src/lib/line-up.ts`의 `buildLineUpCards`·`buildTracksByTeamId`·`buildTeamsByDay`)와 화면 컴포넌트는 받은 순서를 그대로 쓴다. 다시 정렬하는 코드는 없다
- 예매하기의 일차별 출연진(`src/lib/concert-content.ts` `getLineupByDay`)은 이미 `performanceOrder → id`로 정렬한다
- 루트에는 테스트 러너가 없다(`package.json` 스크립트는 `dev`·`build`·`start`·`lint`·`typecheck`). 루트 CI는 `npm run lint`·`npm run typecheck`만 실행한다. 그래서 정렬 비교 로직은 **import가 없는 파일**로 두고, Node 24의 타입 제거 실행으로 테스트 계획에서 확인한다

## 범위

**포함** (모두 루트 `src/` 아래)

- 정렬 비교 순수 함수 파일 `src/lib/display-order.ts` (신규)
- `src/lib/line-up.ts`에 행 정렬 함수 `sortLineUpRows`·`sortSetlistRows` 추가
- `src/lib/fetch-line-up-and-setlist.ts`의 두 조회 함수가 정렬된 행을 돌려주게 하고, 행 타입에 순서 필드 추가
- `src/components/ui/card-carousel.tsx`가 같은 팀 정렬을 쓰게 함

**제외**

- Supabase 쿼리 변경. 조회 대상·`select`·`.order("id")`·쿼리 수를 모두 그대로 두고, 받은 행을 메모리에서 정렬한다 (PRD 7절 "쿼리 수는 그대로", 성능 회귀 금지). 조회 행은 팀 15개·곡 64개 수준이다
- `src/lib/concert-content.ts` `getLineupByDay` — 이미 순서를 반영한다. 이번에 공통 함수로 바꾸지 않는다
- 홈 캐러셀을 Server Component로 옮기는 일, 테이블명 후보 반복 구조 정리 — 정렬과 무관한 리팩터링
- 루트 테스트 러너·의존성 추가 (`package.json`·`package-lock.json` 변경 금지)
- `apps/admin`·`apps/api`·DB 변경
- 정책 경로와 `docs/specs/`. work06 상태 문서 갱신은 머지 후 일반 브랜치 PR로 처리한다

## 설계 결정

### `src/lib/display-order.ts` (신규)

- **`import`·`export ... from` 문을 쓰지 않는다** (타입 import 포함). 테스트 계획에서 `node`로 이 파일을 직접 불러오는데, `@/` 경로 별칭은 Node가 풀지 못한다
- TypeScript 문법은 타입 표기·`interface`·`type`만 쓴다. `enum`·`namespace`·생성자 매개변수 속성처럼 타입 제거만으로 실행되지 않는 문법은 쓰지 않는다
- 내보내는 것
  - `readOrder(value: unknown): number | null` — `typeof value === "number"`이고 `Number.isFinite(value)`이면 그 값, 아니면 `null`. 문자열 숫자(`"3"`)는 `null`이다
  - `interface TeamOrderKey { day: number | null; performanceOrder: number | null; id: number | null }`
  - `interface SongOrderKey { songOrder: number | null; id: number | null }`
  - `compareTeamOrder(a: TeamOrderKey, b: TeamOrderKey): number` — `day` → `performanceOrder` → `id` 오름차순
  - `compareSongOrder(a: SongOrderKey, b: SongOrderKey): number` — `songOrder` → `id` 오름차순
- 각 키는 `null`을 **값이 있는 것보다 뒤로** 보낸다. 둘 다 `null`이면 다음 키로 넘어간다 (어드민 API의 `nulls last`와 같다)

### `src/lib/line-up.ts`

- `sortLineUpRows(rows: LineUpRow[]): LineUpRow[]` — 키를 `{ day: parseDay(row.day), performanceOrder: readOrder(row.performanceOrder), id: readOrder(row.id) }`로 만들어 `compareTeamOrder`로 정렬한 **새 배열**을 돌려준다
- `sortSetlistRows(rows: SetlistRow[]): SetlistRow[]` — 키 `{ songOrder: readOrder(row.songOrder), id: readOrder(row.id) }`, `compareSongOrder`, 새 배열
- 두 함수 모두 입력 배열을 바꾸지 않는다 (`[...rows].sort(...)` 또는 `toSorted`)
- 일차는 기존 `parseDay`로 읽는다. `day10`이 `day2`보다 뒤에 온다 (문자열 비교 금지)
- 기존 빌더(`buildLineUpCards`·`buildTracksByTeamId`·`buildTeamsByDay`)와 `parseDay`는 바꾸지 않는다. 빌더는 받은 순서를 유지하므로 정렬된 행을 넘기면 화면 순서가 따라온다

### `src/lib/fetch-line-up-and-setlist.ts`

- `LineUpRow`에 `performanceOrder?: number | null`, `SetlistRow`에 `songOrder?: number | null`을 추가한다
- `fetchLineUpRows`는 `sortLineUpRows(data as LineUpRow[])`, `fetchSetlistRows`는 `sortSetlistRows(data as SetlistRow[])`를 돌려준다
- 쿼리 체인(`.from(tableName).select("*").order("id", { ascending: true })`)과 테이블명 후보 반복은 그대로 둔다
- `line-up.ts`는 이 파일에서 타입만 가져온다(`import type`). 이 파일이 `line-up.ts`의 함수를 가져와도 런타임 순환이 생기지 않으므로 그대로 쓴다

### `src/components/ui/card-carousel.tsx`

- 조회 결과 `data`를 기존 `map`·`filter`에 넘기기 전에 `sortLineUpRows`로 정렬한다 (`LineUpRow[]`로 단언해 넘긴다). 결과적으로 카드가 1일차 공연 순서 → 2일차 공연 순서로 이어진다
- 쿼리, 노출 조건(팀명·이미지·유효 일차), 나머지 동작은 바꾸지 않는다

## 수용 기준

- AC-01 `src/lib/display-order.ts`가 있고 `import`·`export ... from` 문이 없으며, `readOrder`·`TeamOrderKey`·`SongOrderKey`·`compareTeamOrder`·`compareSongOrder`를 설계 결정대로 내보낸다 (`null`은 값보다 뒤, 키 순서 `day → performanceOrder → id`, `songOrder → id`)
- AC-02 테스트 계획의 "정렬 비교 확인" 명령 출력이 기대값 `teams 9,3,2,1,4 | songs 30,10,20,40 | read 2 null null null`과 같다
- AC-03 `src/lib/line-up.ts`의 `sortLineUpRows`·`sortSetlistRows`가 설계 결정의 키로 `compareTeamOrder`·`compareSongOrder`를 써서 정렬한 새 배열을 돌려주고 입력 배열을 바꾸지 않는다. 일차는 `parseDay`로 읽는다
- AC-04 `fetchLineUpRows`가 `sortLineUpRows`, `fetchSetlistRows`가 `sortSetlistRows`를 거친 행을 돌려주고, `LineUpRow`에 `performanceOrder`, `SetlistRow`에 `songOrder` 필드가 있다
- AC-05 `card-carousel.tsx`가 조회한 행을 카드로 바꾸기 전에 `sortLineUpRows`로 정렬한다
- AC-06 Supabase 조회가 바뀌지 않았다 — 테스트 계획의 "쿼리 변경 확인" 명령 출력이 비어 있다 (`.from(`·`.select(`·`.order(`가 들어간 줄의 추가·삭제 없음)
- AC-07 `buildLineUpCards`·`buildTracksByTeamId`·`buildTeamsByDay`·`parseDay`의 본문이 바뀌지 않았다
- AC-08 `origin/develop` 대비 변경 파일이 `src/lib/display-order.ts`·`src/lib/line-up.ts`·`src/lib/fetch-line-up-and-setlist.ts`·`src/components/ui/card-carousel.tsx`뿐이다 (`package.json`·`package-lock.json` 변경 없음)
- AC-09 루트에서 `npm run lint`·`npm run typecheck`가 통과한다
- AC-10 [manual] 구현 PR의 공개 사이트 Vercel 프리뷰에서 `/setlist`·`/event-goods`·홈 캐러셀의 팀 순서와 `/event-goods`의 곡 순서가 운영 어드민(`https://admin.summit-concert.live`)의 팀 관리·곡 관리 순서와 같다

## 테스트 계획

구현 후 **커밋하기 전에** `git add -A src`로 스테이지하고, 저장소 루트에서 아래를 실행해 명령과 결과를 PR 본문에 남긴다.

```bash
# 범위 확인 (AC-08) — 기대: 4개 파일만
git diff --cached --name-status origin/develop
git status --short

# 쿼리 변경 확인 (AC-06) — 기대: 출력 없음
git diff --cached -U0 origin/develop -- src | grep -E '^[-+].*\.(from|select|order)\('

# 정렬 비교 확인 (AC-02) — Node 24 이상. 기대 출력: teams 9,3,2,1,4 | songs 30,10,20,40 | read 2 null null null
node --input-type=module -e "
import { compareTeamOrder, compareSongOrder, readOrder } from './src/lib/display-order.ts';
const teams = [
  { day: 2, performanceOrder: 1, id: 1 },
  { day: 1, performanceOrder: null, id: 2 },
  { day: 1, performanceOrder: 2, id: 3 },
  { day: null, performanceOrder: 1, id: 4 },
  { day: 1, performanceOrder: 1, id: 9 },
];
const songs = [
  { songOrder: 2, id: 10 },
  { songOrder: null, id: 40 },
  { songOrder: 3, id: 20 },
  { songOrder: 1, id: 30 },
];
console.log('teams ' + [...teams].sort(compareTeamOrder).map((t) => t.id).join(',')
  + ' | songs ' + [...songs].sort(compareSongOrder).map((s) => s.id).join(',')
  + ' | read ' + [readOrder(2), readOrder('3'), readOrder(Number.NaN), readOrder(null)].map(String).join(' '));
"

# CI와 같은 검사 (AC-09)
npm run lint
npm run typecheck
```

- `grep`이 아무것도 찾지 못하면 종료 코드 1로 끝난다. 이 명령은 출력이 없는 것이 통과다
- `node` 명령이 `ERR_UNKNOWN_FILE_EXTENSION`이나 문법 오류로 실패하면 `node -v`를 함께 적고 멈춰서 보고한다. 테스트 러너나 의존성을 추가해서 우회하지 않는다
- Windows PowerShell에서 여러 줄 `-e` 인자가 깨지면, 같은 내용을 저장소 밖 임시 파일(`.mjs`, 경로는 절대 경로로 `import`)에 써서 `node <파일>`로 실행하고 그 사실을 PR 본문에 적는다. 임시 파일은 커밋하지 않는다

### 사용자 확인 절차 (AC-10)

공개 사이트는 Supabase를 브라우저·서버에서 직접 읽으므로 PR 프리뷰에서 운영 데이터로 확인할 수 있다 (어드민과 달리 CORS 제약이 없다). 셋리스트 조회는 no-store라 새로고침하면 바로 반영된다.

1. 운영 어드민 팀 관리에서 1·2일차 팀 순서를, 곡 관리에서 곡이 있는 팀 두 곳의 곡 순서를 적어 둔다
2. 구현 PR의 `Vercel – summit-concert` 프리뷰 링크를 연다
3. 홈: 캐러셀 카드가 1일차 공연 순서 → 2일차 공연 순서로 이어진다
4. `/setlist`: 일차 탭마다 팀 카드가 공연 순서대로다 (카드 이미지가 없는 팀은 원래 나오지 않는다)
5. `/event-goods`: 일차마다 팀이 공연 순서대로이고, 1에서 적은 두 팀의 곡이 어드민 곡 순서와 같다
6. (선택) 어드민에서 테스트 곡 순서를 바꾼 뒤 `/event-goods`를 새로고침하면 바뀐 순서가 보이고, 확인 후 원래 순서로 되돌린다
