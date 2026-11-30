"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isApiError } from "@/lib/api/errors";
import type { Song } from "@/lib/api/types";
import { autoLinkYoutube, type AutoLinkItem, type AutoLinkStopReason } from "@/lib/api/youtube";
import { queryKeys } from "@/lib/query-keys";
import { chunkIds, resultRank, stoppedMessage, tallyAutoLink } from "@/lib/youtube/auto-link";

type Phase = "confirm" | "running" | "done";

/** 유튜브 검색은 하루 약 100회까지라, 이 수를 넘으면 중간에 멈출 수 있다고 미리 알린다 */
const DAILY_SEARCH_NOTICE_THRESHOLD = 80;

interface AutoLinkDialogProps {
  /** 자동 연결 대상(미연결 곡). 대화상자를 연 시점의 목록을 그대로 쓴다 */
  songs: Song[];
  /** "전체 팀의" 또는 "'팀명'의"처럼 안내 문구에 붙일 범위 */
  scopeLabel: string;
  onOpenChange: (open: boolean) => void;
}

/**
 * 미연결 곡을 유튜브에서 검색해 한 번에 연결하는 대화상자.
 *
 * 확인 → 진행(5곡씩 나눠 요청) → 결과 순서다. 검색 결과는 틀릴 수 있어서, 끝나면 연결한 영상 목록을
 * 보여 주고 영상 제목에 곡 제목이 없는 연결을 맨 위에 올려 사람이 바로 확인하게 한다.
 * 틀린 곡은 표의 "수정하기"로 바꾼다. 매번 열 때 새로 마운트한다(부모가 조건부로 렌더링).
 */
export function AutoLinkDialog({ songs, scopeLabel, onOpenChange }: AutoLinkDialogProps) {
  const queryClient = useQueryClient();
  // 진행 중에 곡 목록 쿼리가 갱신돼도 대상이 바뀌지 않게 연 시점의 목록을 고정한다
  const [targets] = useState(songs);
  const [phase, setPhase] = useState<Phase>("confirm");
  const [items, setItems] = useState<AutoLinkItem[]>([]);
  const [stopped, setStopped] = useState<AutoLinkStopReason | null>(null);
  const [errorMessages, setErrorMessages] = useState<string[] | null>(null);
  const [cancelRequested, setCancelRequested] = useState(false);
  const cancelRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  // 대화상자가 닫히거나 화면을 떠나면 진행 중인 요청을 끊는다
  useEffect(() => () => abortRef.current?.abort(), []);

  async function run() {
    const controller = new AbortController();
    abortRef.current = controller;
    cancelRef.current = false;
    setCancelRequested(false);
    setPhase("running");
    setItems([]);
    setStopped(null);
    setErrorMessages(null);

    const collected: AutoLinkItem[] = [];
    let stopReason: AutoLinkStopReason | null = null;
    try {
      for (const ids of chunkIds(targets.map((song) => song.id))) {
        if (cancelRef.current) break;
        const response = await autoLinkYoutube(ids, { signal: controller.signal });
        collected.push(...response.items);
        setItems([...collected]);
        if (response.stopped) {
          stopReason = response.stopped;
          break;
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setErrorMessages(isApiError(error) ? error.messages : ["알 수 없는 오류로 자동 연결이 중단되었습니다."]);
      }
    } finally {
      abortRef.current = null;
      setStopped(stopReason);
      setPhase("done");
      // 연결된 영상이 표에 바로 보이도록 대상 팀의 곡 목록을 다시 받는다
      const teamIds = new Set(targets.map((song) => song.teamId).filter((id): id is string => id !== null));
      for (const teamId of teamIds) void queryClient.invalidateQueries({ queryKey: queryKeys.teamSongs(teamId) });
    }
  }

  const songById = new Map(targets.map((song) => [song.id, song]));
  const tally = tallyAutoLink(items);
  const unprocessed = Math.max(0, targets.length - items.length);
  const sorted = [...items].sort((a, b) => resultRank(a) - resultRank(b));
  const stopNotice = stoppedMessage(stopped);

  return (
    <Dialog open onOpenChange={(open) => !open && phase !== "running" && onOpenChange(false)}>
      <DialogContent
        className="sm:max-w-xl"
        showCloseButton={phase !== "running"}
        onEscapeKeyDown={(event) => phase === "running" && event.preventDefault()}
        onInteractOutside={(event) => phase === "running" && event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>유튜브 자동 연결</DialogTitle>
          <DialogDescription>
            {phase === "confirm"
              ? `${scopeLabel} 미연결 ${targets.length}곡을 유튜브에서 검색해 연결합니다.`
              : phase === "running"
                ? `처리 중입니다. 창을 닫지 말고 기다려 주세요. (${items.length}/${targets.length}곡)`
                : "자동 연결이 끝났습니다. 연결된 영상을 확인해 주세요."}
          </DialogDescription>
        </DialogHeader>

        {phase === "confirm" ? (
          <ul className="grid list-disc gap-1.5 pl-5 text-sm text-muted-foreground">
            <li>&lsquo;가수 곡 제목&rsquo;으로 검색해, 영상 제목에 곡 제목이 들어 있는 첫 영상을 연결합니다.</li>
            <li>이미 연결된 곡은 건드리지 않습니다.</li>
            <li>검색 결과가 틀릴 수 있습니다. 끝나면 연결한 영상 목록이 나오니 확인하고, 틀린 곡은 &lsquo;수정하기&rsquo;로 바꿔 주세요.</li>
            <li>유튜브 검색은 곡 1개당 1회이고 하루 약 100회까지만 쓸 수 있습니다.</li>
            {targets.length > DAILY_SEARCH_NOTICE_THRESHOLD ? (
              <li className="font-medium text-foreground">
                곡이 많아 오늘 검색 횟수를 넘으면 중간에 멈춥니다. 남은 곡은 하루 뒤에 다시 시도하면 됩니다.
              </li>
            ) : null}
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
              지금까지 연결 {tally.linked + tally.needsCheck}곡 · 건너뜀 {tally.skipped}곡 · 결과 없음 {tally.noResult}곡 · 실패 {tally.failed}곡
            </p>
          </div>
        ) : null}

        {phase === "done" ? (
          <div className="grid gap-3">
            <p className="text-sm font-medium">
              연결 {tally.linked + tally.needsCheck}곡
              {tally.needsCheck > 0 ? <span className="text-badge-warning-fg"> (확인 필요 {tally.needsCheck}곡)</span> : null}
              <span className="font-normal text-muted-foreground">
                {" "}
                · 건너뜀 {tally.skipped}곡 · 결과 없음 {tally.noResult}곡 · 실패 {tally.failed}곡
                {unprocessed > 0 ? ` · 처리하지 못함 ${unprocessed}곡` : ""}
              </span>
            </p>
            {stopNotice ? (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{stopNotice}</AlertDescription>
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
                &lsquo;확인 필요&rsquo;는 영상 제목에 곡 제목이 없는 연결입니다. 영상을 열어 확인하고, 틀리면 표에서 &lsquo;수정하기&rsquo;로 바꿔 주세요.
              </p>
            ) : null}
            <ul className="grid max-h-[45vh] gap-2 overflow-y-auto pr-1">
              {sorted.map((item) => {
                const song = songById.get(item.songId);
                return (
                  <li key={item.songId} className="grid gap-1 rounded-lg border p-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <ResultBadge item={item} />
                      <span className="font-medium">{song?.title ?? `곡 ${item.songId}`}</span>
                      {song?.singer ? <span className="text-muted-foreground">· {song.singer}</span> : null}
                    </div>
                    {item.status === "linked" && item.url ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-words text-primary underline underline-offset-4"
                      >
                        {item.videoTitle || item.url}
                        {item.channelTitle ? <span className="text-muted-foreground no-underline"> · {item.channelTitle}</span> : null}
                      </a>
                    ) : (
                      <p className="text-muted-foreground">{item.message}</p>
                    )}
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
                자동 연결 시작 ({targets.length}곡)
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
  );
}

function ResultBadge({ item }: { item: AutoLinkItem }) {
  if (item.status === "linked") {
    return item.titleMatched ? <StatusBadge tone="success">연결됨</StatusBadge> : <StatusBadge tone="warning">확인 필요</StatusBadge>;
  }
  if (item.status === "skipped") return <StatusBadge tone="neutral">건너뜀</StatusBadge>;
  if (item.status === "no_result") return <StatusBadge tone="neutral">결과 없음</StatusBadge>;
  return <StatusBadge tone="danger">실패</StatusBadge>;
}
