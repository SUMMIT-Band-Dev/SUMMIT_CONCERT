"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, ExternalLink, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ErrorState } from "@/components/layout/page-states";
import { CardImageThumb } from "@/components/teams/card-image-thumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { deletePlaylist, getPlaylist, refreshPlaylist } from "@/lib/api/history";
import type { ApiError } from "@/lib/api/errors";
import type { HistoryPlaylist, SaveResult } from "@/lib/api/types";
import { formatDuration } from "@/lib/history/format";
import { queryKeys } from "@/lib/query-keys";
import { PlaylistEditDialog } from "./playlist-edit-dialog";

interface PlaylistCardProps {
  playlist: HistoryPlaylist;
  index: number;
  total: number;
  /** 다른 동작(순서 변경 등)이 진행 중이라 버튼을 잠가야 할 때 */
  busy: boolean;
  onMove: (direction: -1 | 1) => void;
  /** 저장·삭제·다시 불러오기 결과를 화면 위쪽 안내로 올려 준다 */
  onResult: (result: SaveResult<unknown>) => void;
}

function formatSyncedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ko-KR", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** 재생목록 하나: 대표 이미지·이름·링크와 동작 버튼, 펼치면 유튜브처럼 영상 목록을 보여 준다 */
export function PlaylistCard({ playlist, index, total, busy, onMove, onResult }: PlaylistCardProps) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const refresh = useMutation<SaveResult<HistoryPlaylist>, ApiError>({
    mutationFn: () => refreshPlaylist(playlist.id),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.history });
      onResult(result);
    },
  });
  const remove = useMutation<SaveResult<{ id: string }>, ApiError>({
    mutationFn: () => deletePlaylist(playlist.id),
    onSuccess: async (result) => {
      setConfirmDelete(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.history });
      onResult(result);
    },
  });

  const locked = busy || refresh.isPending || remove.isPending;

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-start gap-4">
          <CardImageThumb url={playlist.thumbnailUrl} alt={`${playlist.title} 대표 이미지`} className="aspect-video w-44 shrink-0" iconClassName="size-6" />
          <div className="grid min-w-0 flex-1 content-start gap-1">
            <h2 className="break-words text-base font-semibold">{playlist.title}</h2>
            <a
              href={playlist.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-fit max-w-full items-center gap-1 break-all text-small text-primary underline underline-offset-4"
            >
              {playlist.youtubeUrl}
              <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
            </a>
            <p className="text-small text-muted-foreground">
              영상 {playlist.videoCount}개 · 마지막으로 불러온 시각 {formatSyncedAt(playlist.syncedAt)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" size="icon" variant="outline" aria-label="위로 옮기기" disabled={locked || index === 0} onClick={() => onMove(-1)}>
              <ArrowUp aria-hidden="true" />
            </Button>
            <Button type="button" size="icon" variant="outline" aria-label="아래로 옮기기" disabled={locked || index === total - 1} onClick={() => onMove(1)}>
              <ArrowDown aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {open ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
            {open ? "영상 목록 접기" : `영상 ${playlist.videoCount}개 보기`}
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" />
            이름·링크 수정
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => refresh.mutate()}>
            <RefreshCw aria-hidden="true" className={refresh.isPending ? "animate-spin" : undefined} />
            {refresh.isPending ? "불러오는 중…" : "다시 불러오기"}
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => setConfirmDelete(true)}>
            <Trash2 aria-hidden="true" />
            삭제
          </Button>
        </div>

        {refresh.isError ? <ErrorState error={refresh.error} /> : null}
        {open ? <PlaylistVideoList playlist={playlist} /> : null}
      </CardContent>

      {editing ? <PlaylistEditDialog playlist={playlist} onOpenChange={setEditing} onSaved={onResult} /> : null}
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={(next) => {
          setConfirmDelete(next);
          if (!next) remove.reset();
        }}
        title="재생목록을 삭제할까요?"
        description={`'${playlist.title}'을(를) 과거 무대 보기에서 뺍니다. 유튜브의 원본 재생목록은 그대로이고, 나중에 링크로 다시 등록할 수 있습니다.`}
        confirmLabel="삭제"
        destructive
        pending={remove.isPending}
        errorMessages={remove.isError ? remove.error.messages : undefined}
        onConfirm={() => remove.mutate()}
      />
    </Card>
  );
}

/** 펼칠 때 영상 목록을 가져온다. 모양은 유튜브 재생목록처럼 번호·썸네일(길이)·제목·채널 순이다 */
function PlaylistVideoList({ playlist }: { playlist: HistoryPlaylist }) {
  const query = useQuery({
    queryKey: queryKeys.historyPlaylist(playlist.id),
    queryFn: ({ signal }) => getPlaylist(playlist.id, { signal }),
    // 다시 불러오기·수정으로 영상이 바뀌면 syncedAt이 바뀐다. 키에 넣지 않아도 invalidate(history)가 이 키까지 무효화한다
  });

  if (query.isPending) return <p className="text-small text-muted-foreground">영상 목록을 불러오는 중…</p>;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const videos = query.data.videos ?? [];
  if (videos.length === 0) return <p className="text-small text-muted-foreground">저장된 영상이 없습니다.</p>;

  return (
    <ol className="grid max-h-[28rem] gap-2 overflow-y-auto rounded-lg border p-2">
      {videos.map((video, position) => (
        <li key={video.id} className="flex items-center gap-3 rounded-md p-1.5 hover:bg-muted/50">
          <span className="w-6 shrink-0 text-center text-small text-muted-foreground">{position + 1}</span>
          <div className="relative shrink-0">
            <CardImageThumb url={video.thumbnailUrl} alt="" className="aspect-video w-32" iconClassName="size-5" />
            {video.durationSeconds ? (
              <span className="absolute bottom-1 right-1 rounded bg-foreground/80 px-1 text-caption font-medium text-background">
                {formatDuration(video.durationSeconds)}
              </span>
            ) : null}
          </div>
          <div className="grid min-w-0 gap-0.5">
            <a
              href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.youtubeVideoId)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="line-clamp-2 break-words text-sm font-medium hover:underline"
            >
              {video.title}
            </a>
            {video.channelTitle ? <span className="truncate text-small text-muted-foreground">{video.channelTitle}</span> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
