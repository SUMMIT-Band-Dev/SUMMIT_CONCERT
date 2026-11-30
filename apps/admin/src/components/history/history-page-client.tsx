"use client";

import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SaveResultNotice } from "@/components/concert-content/save-result-notice";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorState, LoadingState } from "@/components/layout/page-states";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createPlaylist, listPlaylists, reorderPlaylists } from "@/lib/api/history";
import type { ApiError } from "@/lib/api/errors";
import type { HistoryPlaylist, SaveResult } from "@/lib/api/types";
import { PUBLIC_PAGE_PATHS } from "@/lib/concert-content/public-page-url";
import { moveId } from "@/lib/history/format";
import { playlistCreateSchema, type PlaylistCreateValues } from "@/lib/history/playlist-schema";
import { queryKeys } from "@/lib/query-keys";
import { PlaylistCard } from "./playlist-card";

/** 방금 한 동작의 결과 안내. 저장 알림과 서버가 덧붙인 안내(예: 영상이 많아 일부만 저장)를 함께 보여 준다 */
interface LastResult {
  revalidated: boolean;
  notice: string | null;
}

function toLastResult(result: SaveResult<unknown>): LastResult {
  const data = result.data as { notice?: unknown } | null;
  return { revalidated: result.revalidated, notice: typeof data?.notice === "string" ? data.notice : null };
}

export function HistoryPageClient() {
  const queryClient = useQueryClient();
  const urlId = useId();
  const [last, setLast] = useState<LastResult | null>(null);
  const query = useQuery({ queryKey: queryKeys.history, queryFn: ({ signal }) => listPlaylists({ signal }) });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PlaylistCreateValues>({ resolver: zodResolver(playlistCreateSchema), defaultValues: { url: "" } });

  const create = useMutation<SaveResult<HistoryPlaylist>, ApiError, PlaylistCreateValues>({
    mutationFn: ({ url }) => createPlaylist(url),
    onSuccess: async (result) => {
      reset({ url: "" });
      setLast(toLastResult(result));
      await queryClient.invalidateQueries({ queryKey: queryKeys.history });
    },
  });

  const reorder = useMutation<SaveResult<HistoryPlaylist[]>, ApiError, string[]>({
    mutationFn: (ids) => reorderPlaylists(ids),
    onSuccess: async (result) => {
      setLast(toLastResult(result));
      await queryClient.invalidateQueries({ queryKey: queryKeys.history });
    },
  });

  const playlists = query.data ?? [];
  const ids = playlists.map((playlist) => playlist.id);

  return (
    <>
      <PageHeader
        title="과거 무대 보기"
        description="유튜브 재생목록 링크를 넣으면 그 재생목록의 영상들이 공개 사이트 '과거 무대 보기'에 갤러리로 나옵니다."
      />

      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>재생목록 추가</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <form
              noValidate
              onSubmit={handleSubmit((values) => {
                if (!create.isPending) create.mutate(values);
              })}
              className="grid gap-2"
            >
              <Label htmlFor={urlId}>유튜브 재생목록 링크</Label>
              <div className="flex flex-wrap items-start gap-2">
                <Input
                  id={urlId}
                  className="min-w-64 flex-1"
                  placeholder="https://www.youtube.com/playlist?list=…"
                  {...register("url")}
                  aria-invalid={!!errors.url}
                  disabled={create.isPending}
                />
                <Button type="submit" disabled={create.isPending}>
                  {create.isPending ? "유튜브에서 불러오는 중…" : "재생목록 불러오기"}
                </Button>
              </div>
              {errors.url ? (
                <p role="alert" className="text-small text-destructive">
                  {errors.url.message}
                </p>
              ) : null}
              <p className="text-caption text-muted-foreground">
                공개 또는 일부 공개 재생목록만 읽을 수 있습니다(비공개는 불가). 영상이 많으면 몇 초 걸리고, 새로 추가한 재생목록은 맨 앞에 놓입니다.
              </p>
            </form>
            {create.isError ? (
              <Alert variant="destructive" role="alert">
                <AlertDescription>
                  {create.error.messages.map((message, index) => (
                    <span key={index} className="block">
                      {message}
                    </span>
                  ))}
                </AlertDescription>
              </Alert>
            ) : null}
          </CardContent>
        </Card>

        {last ? (
          <div className="grid gap-2">
            <SaveResultNotice revalidated={last.revalidated} publicPath={PUBLIC_PAGE_PATHS.history} />
            {last.notice ? (
              <Alert role="status">
                <AlertDescription>{last.notice}</AlertDescription>
              </Alert>
            ) : null}
          </div>
        ) : null}
        {reorder.isError ? <ErrorState error={reorder.error} /> : null}

        {query.isPending ? (
          <LoadingState />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : playlists.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
            등록된 재생목록이 없습니다. 위에 유튜브 재생목록 링크를 넣어 추가해 주세요.
          </p>
        ) : (
          <>
            <p className="text-small text-muted-foreground">
              공개 사이트에는 위에서부터 순서대로 보입니다. 화살표로 순서를 바꿉니다.
            </p>
            <ul className="grid gap-4">
              {playlists.map((playlist, index) => (
                <li key={playlist.id}>
                  <PlaylistCard
                    playlist={playlist}
                    index={index}
                    total={playlists.length}
                    busy={reorder.isPending}
                    onMove={(direction) => reorder.mutate(moveId(ids, playlist.id, direction))}
                    onResult={(result) => setLast(toLastResult(result))}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
