"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DndContext, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ImageOff } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/page-states";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteSong, listTeamSongs, reorderTeamSongs } from "@/lib/api/songs";
import type { ApiError } from "@/lib/api/errors";
import type { Song, Team } from "@/lib/api/types";
import { queryKeys } from "@/lib/query-keys";
import { moveId } from "@/lib/reorder";
import { shrinkAlbumCoverUrl } from "@/lib/songs/album-cover-url";
import { cn } from "@/lib/utils";

interface SongTableProps {
  team: Team;
  onCreate: () => void;
  onEdit: (song: Song) => void;
  onSetCover: (song: Song) => void;
}

/** 팀의 곡을 표시 순서로 번호 매기고, 드래그 재정렬과 확인 후 삭제를 제공한다. */
export function SongTable({ team, onCreate, onEdit, onSetCover }: SongTableProps) {
  const queryClient = useQueryClient();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const [pendingOrderIds, setPendingOrderIds] = useState<string[] | null>(null);
  const [deletingSong, setDeletingSong] = useState<Song | null>(null);
  const query = useQuery({
    queryKey: queryKeys.teamSongs(team.id),
    queryFn: ({ signal }) => listTeamSongs(team.id, { signal }),
  });
  const reorderMutation = useMutation<Song[], ApiError, string[]>({
    mutationFn: (ids) => reorderTeamSongs(team.id, ids),
    onSuccess: (songs) => { queryClient.setQueryData(queryKeys.teamSongs(team.id), songs); },
    onSettled: () => setPendingOrderIds(null),
  });
  const deleteMutation = useMutation<Song[], ApiError, string>({
    mutationFn: (id) => deleteSong(id),
    onSuccess: async (songs) => {
      queryClient.setQueryData(queryKeys.teamSongs(team.id), songs);
      await queryClient.invalidateQueries({ queryKey: queryKeys.teams, exact: true });
      setDeletingSong(null);
    },
  });
  const songs = query.data ?? [];
  const orderedIds = songs.map((song) => song.id);
  // 요청 중 임시 순서만 표시하며, 서버 응답을 받기 전에는 캐시를 바꾸지 않는다.
  const displaySongs = pendingOrderIds
    ? pendingOrderIds.map((id) => songs.find((song) => song.id === id)).filter((song): song is Song => song !== undefined)
    : songs;

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || reorderMutation.isPending || deleteMutation.isPending) return;
    const nextIds = moveId(orderedIds, String(active.id), String(over.id));
    if (!nextIds) return;
    setPendingOrderIds(nextIds);
    reorderMutation.mutate(nextIds);
  }

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-section font-medium">{team.teamName}</h2>
        {reorderMutation.isPending ? <span className="text-small text-muted-foreground">순서 적용 중…</span> : null}
        <Button type="button" size="sm" onClick={onCreate}>곡 등록</Button>
      </div>
      {query.isPending ? <LoadingState /> : null}
      {query.isError ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : null}
      {reorderMutation.isError ? <p role="alert" className="text-sm text-destructive">{reorderMutation.error.messages.join(" ")}</p> : null}
      {query.isSuccess ? (
        songs.length === 0 ? (
          <EmptyState title="등록된 곡이 없습니다" description="'곡 등록' 버튼으로 이 팀의 첫 곡을 추가해 주세요." bare />
        ) : (
          <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <Table totalCount={songs.length}>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10" aria-hidden="true" />
                  <TableHead className="w-14 text-center">순서</TableHead>
                  <TableHead className="w-16 text-center">커버</TableHead>
                  <TableHead>곡 제목</TableHead>
                  <TableHead>가수</TableHead>
                  <TableHead className="w-48 text-center">동작</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <SortableContext items={orderedIds} strategy={verticalListSortingStrategy}>
                  {displaySongs.map((song, index) => (
                    <SortableSongRow
                      key={song.id} song={song} order={index + 1}
                      disabled={reorderMutation.isPending || deleteMutation.isPending}
                      deleteDisabled={reorderMutation.isPending || deleteMutation.isPending}
                      onEdit={onEdit} onSetCover={onSetCover}
                      onDelete={(target) => { deleteMutation.reset(); setDeletingSong(target); }}
                    />
                  ))}
                </SortableContext>
              </TableBody>
            </Table>
          </DndContext>
        )
      ) : null}
      <ConfirmDialog
        open={deletingSong !== null}
        onOpenChange={(open) => { if (!open) setDeletingSong(null); }}
        title="곡 삭제"
        description="연결된 유튜브 링크와 앨범 커버도 함께 지워지며 되돌릴 수 없습니다"
        confirmLabel="삭제" destructive pending={deleteMutation.isPending}
        errorMessages={deleteMutation.error?.messages}
        onConfirm={() => { if (deletingSong && !deleteMutation.isPending) deleteMutation.mutate(deletingSong.id); }}
      >
        {deletingSong ? <p>{deletingSong.title} · {deletingSong.singer ?? "—"}</p> : null}
      </ConfirmDialog>
    </div>
  );
}

interface SortableSongRowProps {
  song: Song;
  order: number;
  disabled: boolean;
  deleteDisabled: boolean;
  onEdit: (song: Song) => void;
  onSetCover: (song: Song) => void;
  onDelete: (song: Song) => void;
}

function SortableSongRow({ song, order, disabled, deleteDisabled, onEdit, onSetCover, onDelete }: SortableSongRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: song.id, disabled });
  return (
    <TableRow ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn(isDragging && "relative z-10 bg-accent")}>
      <TableCell>
        <button type="button" aria-label={`${song.title} 순서 옮기기`} disabled={disabled}
          className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
          {...attributes} {...listeners}>
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
      </TableCell>
      <TableCell className="text-center tabular">{order}</TableCell>
      <TableCell>
        <div className="mx-auto flex size-8 items-center justify-center overflow-hidden rounded-md border bg-muted">
          {song.albumCoverUrl ? <img src={shrinkAlbumCoverUrl(song.albumCoverUrl)} alt={`${song.title} 앨범 커버`} className="size-full object-cover" /> : <ImageOff aria-hidden="true" className="size-4 text-muted-foreground" />}
        </div>
      </TableCell>
      <TableCell className="font-medium">{song.title}</TableCell>
      <TableCell className="text-muted-foreground">{song.singer ?? "—"}</TableCell>
      <TableCell>
        <div className="flex items-center justify-center gap-1">
          <Button type="button" variant="subtle" size="sm" onClick={() => onEdit(song)}>수정</Button>
          <Button type="button" variant="subtle" size="sm" onClick={() => onSetCover(song)}>커버</Button>
          <Button type="button" variant="destructive" size="sm" disabled={deleteDisabled} onClick={() => onDelete(song)}>삭제</Button>
        </div>
      </TableCell>
    </TableRow>
  );
}
