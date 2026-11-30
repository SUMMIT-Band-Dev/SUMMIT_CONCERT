"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CardImageThumb } from "@/components/teams/card-image-thumb";
import { isApiError } from "@/lib/api/errors";
import { autoFillAlbumCovers, type AutoFillItem } from "@/lib/api/songs";
import type { Song } from "@/lib/api/types";
import { queryKeys } from "@/lib/query-keys";
import {
  describeMatch,
  removeProcessed,
  resultRank,
  takeNextChunk,
  tallyAutoFill,
  waitSeconds,
} from "@/lib/songs/album-cover-auto-fill";
import { AlbumCoverDialog } from "./album-cover-dialog";

type Phase = "confirm" | "running" | "done";

/** 서버 호출 상한(분당 15회)에 걸려 기다리는 횟수의 상한. 계속 걸리면 다른 곳이 상한을 쓰고 있는 것이라 멈춘다 */
const MAX_WAITS = 20;
/** 서버의 분당 호출 상한. 안내 문구의 예상 시간 계산에만 쓴다 */
const SEARCHES_PER_MINUTE = 15;

interface AlbumCoverAutoFillDialogProps {
  /** 자동 채우기 대상(커버가 없는 곡). 대화상자를 연 시점의 목록을 그대로 쓴다 */
  songs: Song[];
  onOpenChange: (open: boolean) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 앨범 커버가 없는 곡을 iTunes에서 검색해 한 번에 채우는 대화상자.
 *
 * 확인 → 진행(5곡씩 나눠 요청, 호출 상한에 걸리면 서버가 알려 준 시간만큼 기다렸다가 이어서) → 결과 순서다.
 * 검색 결과는 틀릴 수 있어서(2026-09 실측에서 검색 1위가 맞은 곡은 64곡 중 48곡), 끝나면 채운 커버와 가져온 트랙을
 * 보여 주고 곡 제목·가수가 맞지 않는 것을 맨 위에 올려 사람이 바로 확인하게 한다. 틀린 곡은 행의 버튼으로 바로 바꾼다.
 * 매번 열 때 새로 마운트한다(부모가 조건부로 렌더링).
 */
export function AlbumCoverAutoFillDialog({ songs, onOpenChange }: AlbumCoverAutoFillDialogProps) {
  const queryClient = useQueryClient();
  // 진행 중에 곡 목록 쿼리가 갱신돼도 대상이 바뀌지 않게 연 시점의 목록을 고정한다
  const [targets] = useState(songs);
  const [phase, setPhase] = useState<Phase>("confirm");
  const [items, setItems] = useState<AutoFillItem[]>([]);
  const [waitLeft, setWaitLeft] = useState<number | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [errorMessages, setErrorMessages] = useState<string[] | null>(null);
  const [cancelRequested, setCancelRequested] = useState(false);
  const [coverSong, setCoverSong] = useState<Song | null>(null);
  // 결과 목록에서 직접 다른 커버로 바꾼 곡(곡 id → 새 주소)
  const [changed, setChanged] = useState<Record<string, string | null>>({});
  const cancelRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  // 대화상자가 닫히거나 화면을 떠나면 진행 중인 요청과 기다림을 끊는다
  useEffect(() => () => abortRef.current?.abort(), []);

  async function run() {
    const controller = new AbortController();
    abortRef.current = controller;
    cancelRef.current = false;
    setCancelRequested(false);
    setPhase("running");
    setItems([]);
    setGaveUp(false);
    setErrorMessages(null);

    const stillGoing = () => !cancelRef.current && !controller.signal.aborted;
    const collected: AutoFillItem[] = [];
    let queue = targets.map((song) => song.id);
    let waits = 0;
    let gaveUpWaiting = false;

    try {
      while (queue.length > 0 && stillGoing()) {
        const response = await autoFillAlbumCovers(takeNextChunk(queue), { signal: controller.signal });
        collected.push(...response.items);
        setItems([...collected]);

        const before = queue.length;
        queue = removeProcessed(queue, response.items);

        if (response.stopped === "rate_limit") {
          waits += 1;
          if (waits > MAX_WAITS) {
            gaveUpWaiting = true;
            break;
          }
          // 서버가 알려 준 시간만큼 기다렸다가 남은 곡을 이어서 보낸다(중단하면 바로 빠져나온다)
          for (let left = waitSeconds(response.retryAfterSeconds); left > 0 && stillGoing(); left -= 1) {
            setWaitLeft(left);
            await sleep(1000);
          }
          setWaitLeft(null);
        } else if (queue.length === before) {
          break; // 진행이 없는데 멈춘 이유도 없으면 무한 반복을 막는다
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setErrorMessages(isApiError(error) ? error.messages : ["알 수 없는 오류로 자동 채우기가 중단되었습니다."]);
      }
    } finally {
      abortRef.current = null;
      setWaitLeft(null);
      setGaveUp(gaveUpWaiting);
      setPhase("done");
      // 채워진 커버가 표에 바로 보이도록 대상 팀의 곡 목록을 다시 받는다
      const teamIds = new Set(targets.map((song) => song.teamId).filter((id): id is string => id !== null));
      for (const teamId of teamIds) void queryClient.invalidateQueries({ queryKey: queryKeys.teamSongs(teamId) });
    }
  }

  const songById = new Map(targets.map((song) => [song.id, song]));
  const tally = tallyAutoFill(items);
  const unprocessed = Math.max(0, targets.length - items.length);
  const sorted = [...items].sort((a, b) => resultRank(a) - resultRank(b));
  const estimatedMinutes = Math.max(1, Math.ceil(targets.length / SEARCHES_PER_MINUTE));

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && phase !== "running" && onOpenChange(false)}>
        <DialogContent
          className="sm:max-w-xl"
          showCloseButton={phase !== "running"}
          onEscapeKeyDown={(event) => (phase === "running" || coverSong !== null) && event.preventDefault()}
          onInteractOutside={(event) => (phase === "running" || coverSong !== null) && event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>앨범 커버 자동 채우기</DialogTitle>
            <DialogDescription>
              {phase === "confirm"
                ? `앨범 커버가 없는 ${targets.length}곡을 iTunes에서 검색해 채웁니다.`
                : phase === "running"
                  ? `처리 중입니다. 창을 닫지 말고 기다려 주세요. (${items.length}/${targets.length}곡)`
                  : "자동 채우기가 끝났습니다. 채워진 커버를 확인해 주세요."}
            </DialogDescription>
          </DialogHeader>

          {phase === "confirm" ? (
            <ul className="grid list-disc gap-1.5 pl-5 text-sm text-muted-foreground">
              <li>곡 제목과 가수가 맞는 검색 결과를 우선 고르고, 맞는 것이 없으면 검색 1위의 커버를 채웁니다.</li>
              <li>이미 커버가 있는 곡은 건드리지 않습니다.</li>
              <li>
                검색 결과가 틀릴 수 있습니다. 지난 실측에서 검색 1위가 맞은 곡은 64곡 중 48곡(약 75%)이었습니다. 제목·가수가
                맞지 않는 곡은 &lsquo;확인 필요&rsquo;로 맨 위에 모아 보여 주니, 확인하고 틀린 곡은 &lsquo;다른 커버 고르기&rsquo;로 바꿔 주세요.
              </li>
              <li>
                검색은 분당 15곡까지만 할 수 있어 곡이 많으면 중간에 자동으로 기다립니다. 예상 소요 시간은 약 {estimatedMinutes}분입니다.
                끝날 때까지 창을 닫지 마세요.
              </li>
            </ul>
          ) : null}

          {phase === "running" ? (
            <div className="grid gap-2">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={targets.length}
                aria-valuenow={items.length}
                className="h-2 overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full bg-primary transition-[width]"
                  style={{ width: `${targets.length === 0 ? 0 : Math.round((items.length / targets.length) * 100)}%` }}
                />
              </div>
              <p className="text-sm text-muted-foreground">
                지금까지 채움 {tally.filled + tally.needsCheck}곡 · 건너뜀 {tally.skipped}곡 · 결과 없음 {tally.noResult}곡 · 실패 {tally.failed}곡
              </p>
              {waitLeft !== null ? (
                <p role="status" className="text-sm font-medium">
                  검색 횟수 제한 때문에 {waitLeft}초 뒤에 이어서 진행합니다.
                </p>
              ) : null}
            </div>
          ) : null}

          {phase === "done" ? (
            <div className="grid gap-3">
              <p className="text-sm font-medium">
                채움 {tally.filled + tally.needsCheck}곡
                {tally.needsCheck > 0 ? <span className="text-badge-warning-fg"> (확인 필요 {tally.needsCheck}곡)</span> : null}
                <span className="font-normal text-muted-foreground">
                  {" "}
                  · 건너뜀 {tally.skipped}곡 · 결과 없음 {tally.noResult}곡 · 실패 {tally.failed}곡
                  {unprocessed > 0 ? ` · 처리하지 못함 ${unprocessed}곡` : ""}
                </span>
              </p>
              {gaveUp ? (
                <Alert variant="destructive" role="alert">
                  <AlertDescription>검색 횟수 제한이 계속 풀리지 않아 중단했습니다. 잠시 뒤 처리하지 못한 곡만 다시 시도해 주세요.</AlertDescription>
                </Alert>
              ) : null}
              {errorMessages ? (
                <Alert variant="destructive" role="alert">
                  <AlertDescription>
                    {errorMessages.map((message, index) => (
                      <span key={index} className="block">
                        {message}
                      </span>
                    ))}
                  </AlertDescription>
                </Alert>
              ) : null}
              {tally.needsCheck > 0 ? (
                <p className="text-sm text-muted-foreground">
                  &lsquo;확인 필요&rsquo;는 곡 제목·가수가 맞는 결과를 찾지 못해 검색 1위를 채운 곡입니다. 가져온 곡 이름을 보고 틀리면 &lsquo;다른 커버 고르기&rsquo;로 바꿔 주세요.
                </p>
              ) : null}
              <ul className="grid max-h-[45vh] gap-2 overflow-y-auto pr-1">
                {sorted.map((item) => {
                  const song = songById.get(item.songId);
                  const changedUrl = Object.hasOwn(changed, item.songId) ? changed[item.songId] : undefined;
                  const shownCover = changedUrl ?? item.albumCoverUrl;
                  const canChange = song !== undefined && item.status !== "skipped";
                  return (
                    <li key={item.songId} className="flex items-start gap-3 rounded-md border p-3 text-sm">
                      <CardImageThumb url={shownCover} alt={`${song?.title ?? "곡"} 앨범 커버`} className="size-14 shrink-0" iconClassName="size-5" />
                      <div className="grid min-w-0 flex-1 gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <ResultBadge item={item} changed={changedUrl !== undefined} />
                          <span className="font-medium">{song?.title ?? `곡 ${item.songId}`}</span>
                          {song?.singer ? <span className="text-muted-foreground">· {song.singer}</span> : null}
                        </div>
                        {item.status === "filled" ? (
                          <p className="break-words text-muted-foreground">가져온 곡: {describeMatch(item) || "정보 없음"}</p>
                        ) : (
                          <p className="text-muted-foreground">{item.message}</p>
                        )}
                        {canChange ? (
                          <div>
                            <Button type="button" size="sm" variant="outline" onClick={() => setCoverSong(song)}>
                              다른 커버 고르기
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          <DialogFooter>
            {phase === "confirm" ? (
              <>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  취소
                </Button>
                <Button type="button" onClick={() => void run()} disabled={targets.length === 0}>
                  자동 채우기 시작 ({targets.length}곡)
                </Button>
              </>
            ) : null}
            {phase === "running" ? (
              <Button
                type="button"
                variant="outline"
                disabled={cancelRequested}
                onClick={() => {
                  cancelRef.current = true;
                  setCancelRequested(true);
                }}
              >
                {cancelRequested ? "지금 처리 중인 곡까지만 하고 멈춥니다…" : "중단"}
              </Button>
            ) : null}
            {phase === "done" ? (
              <Button type="button" onClick={() => onOpenChange(false)}>
                닫기
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 결과 목록에서 바로 다른 커버를 고른다. 반영하면 그 행의 커버가 새 것으로 바뀐다 */}
      <AlbumCoverDialog
        song={coverSong}
        teamId={coverSong?.teamId ?? ""}
        onOpenChange={(open) => !open && setCoverSong(null)}
        onApplied={(updated) => setChanged((current) => ({ ...current, [updated.id]: updated.albumCoverUrl }))}
      />
    </>
  );
}

function ResultBadge({ item, changed }: { item: AutoFillItem; changed: boolean }) {
  if (changed) return <StatusBadge tone="success">직접 변경함</StatusBadge>;
  if (item.status === "filled") {
    return item.matched ? <StatusBadge tone="success">채움</StatusBadge> : <StatusBadge tone="warning">확인 필요</StatusBadge>;
  }
  if (item.status === "skipped") return <StatusBadge tone="neutral">건너뜀</StatusBadge>;
  if (item.status === "no_result") return <StatusBadge tone="neutral">결과 없음</StatusBadge>;
  return <StatusBadge tone="danger">실패</StatusBadge>;
}
