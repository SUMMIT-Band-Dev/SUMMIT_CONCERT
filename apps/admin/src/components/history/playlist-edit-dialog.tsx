"use client";

import { useEffect, useId } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updatePlaylist } from "@/lib/api/history";
import type { ApiError } from "@/lib/api/errors";
import type { HistoryPlaylist, SaveResult } from "@/lib/api/types";
import { parsePlaylistId } from "@/lib/history/playlist-link";
import { playlistEditSchema, toPlaylistUpdatePayload, type PlaylistEditValues } from "@/lib/history/playlist-schema";
import { queryKeys } from "@/lib/query-keys";

interface PlaylistEditDialogProps {
  playlist: HistoryPlaylist;
  onOpenChange: (open: boolean) => void;
  /** 저장 결과를 화면에 알리기 위해 부모로 올려 준다 */
  onSaved: (result: SaveResult<HistoryPlaylist>) => void;
}

/**
 * 재생목록 이름·링크 수정. 열 때마다 새로 마운트한다(부모가 조건부로 렌더링).
 *
 * 링크를 **다른 재생목록**으로 바꾸면 서버가 유튜브에서 새로 읽어 영상을 통째로 바꾼다(이름은 그대로).
 * 같은 재생목록이면 링크를 보내지 않아 유튜브를 다시 부르지 않는다.
 */
export function PlaylistEditDialog({ playlist, onOpenChange, onSaved }: PlaylistEditDialogProps) {
  const queryClient = useQueryClient();
  const ids = { title: useId(), url: useId() };
  const {
    register,
    handleSubmit,
    control,
    setFocus,
    formState: { errors },
  } = useForm<PlaylistEditValues>({
    resolver: zodResolver(playlistEditSchema),
    defaultValues: { title: playlist.title, url: playlist.youtubeUrl },
  });

  const mutation = useMutation<SaveResult<HistoryPlaylist>, ApiError, { title?: string; url?: string }>({
    mutationFn: (payload) => updatePlaylist(playlist.id, payload),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.history });
      onSaved(result);
      onOpenChange(false);
    },
  });

  useEffect(() => setFocus("title"), [setFocus]);

  const watchedUrl = useWatch({ control, name: "url" });
  const nextId = parsePlaylistId(watchedUrl ?? "");
  const linkChanged = nextId !== null && nextId !== playlist.youtubePlaylistId;

  const onSubmit = handleSubmit((values) => {
    if (mutation.isPending) return;
    const payload = toPlaylistUpdatePayload(playlist, values, parsePlaylistId);
    if (Object.keys(payload).length === 0) {
      onOpenChange(false); // 바뀐 것이 없으면 요청하지 않는다
      return;
    }
    mutation.mutate(payload);
  });

  return (
    <Dialog open onOpenChange={(open) => !mutation.isPending && onOpenChange(open)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>재생목록 수정</DialogTitle>
          <DialogDescription>공개 사이트에 보이는 이름과 연결된 유튜브 재생목록 링크를 바꿉니다.</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={onSubmit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor={ids.title}>재생목록 이름</Label>
            <Input id={ids.title} {...register("title")} aria-invalid={!!errors.title} disabled={mutation.isPending} />
            {errors.title ? (
              <p role="alert" className="text-small text-destructive">
                {errors.title.message}
              </p>
            ) : null}
          </div>
          <div className="grid gap-2">
            <Label htmlFor={ids.url}>재생목록 링크</Label>
            <Input id={ids.url} {...register("url")} aria-invalid={!!errors.url} disabled={mutation.isPending} />
            {errors.url ? (
              <p role="alert" className="text-small text-destructive">
                {errors.url.message}
              </p>
            ) : null}
            {linkChanged ? (
              <p className="text-small text-muted-foreground">
                다른 재생목록입니다. 저장하면 유튜브에서 새로 읽어 영상 목록이 이 재생목록의 영상으로 바뀝니다. 이름은 위에 적은 대로 유지됩니다.
              </p>
            ) : null}
          </div>
          {mutation.isError ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>
                {mutation.error.messages.map((message, index) => (
                  <span key={index} className="block">
                    {message}
                  </span>
                ))}
              </AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>
              취소
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? (linkChanged ? "유튜브에서 불러오는 중…" : "저장 중…") : "저장"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
