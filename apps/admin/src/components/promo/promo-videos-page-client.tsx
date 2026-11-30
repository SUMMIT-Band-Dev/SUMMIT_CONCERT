"use client";

import { useId } from "react";
import { useForm, useWatch, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play } from "lucide-react";
import { SaveResultNotice } from "@/components/concert-content/save-result-notice";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorState, LoadingState } from "@/components/layout/page-states";
import { CardImageThumb } from "@/components/teams/card-image-thumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getConcert, updatePromoVideos } from "@/lib/api/concert-content";
import type { Concert } from "@/lib/api/types";
import { PUBLIC_PAGE_PATHS } from "@/lib/concert-content/public-page-url";
import {
  getYoutubeThumbnailUrl,
  promoVideosSchema,
  toPromoFormValues,
  toPromoPayload,
  type PromoVideosFormValues,
} from "@/lib/promo/promo-video";
import { queryKeys } from "@/lib/query-keys";

const SLOTS = [
  { name: "promoVideo1Url", label: "홍보 영상 1 링크", title: "홍보 영상 1" },
  { name: "promoVideo2Url", label: "홍보 영상 2 링크", title: "홍보 영상 2" },
] as const;

/** 입력한 링크가 공개 사이트에서 어떻게 보일지 미리 보여 준다: 비어 있으면 Coming Soon!, 유튜브면 썸네일, 그 밖의 링크는 재생 아이콘 */
function PromoPreview({ control, name, title }: { control: Control<PromoVideosFormValues>; name: (typeof SLOTS)[number]["name"]; title: string }) {
  const value = (useWatch({ control, name }) ?? "").trim();
  const thumbnail = value ? getYoutubeThumbnailUrl(value) : null;

  return (
    <div
      role="img"
      aria-label={`${title} 공개 화면 미리보기${value ? "" : " (비어 있음: Coming Soon!)"}`}
      className="relative aspect-video w-full max-w-xs overflow-hidden rounded-xl border bg-muted"
    >
      {!value ? (
        <div className="flex size-full items-center justify-center text-section font-semibold tracking-tight text-muted-foreground">Coming Soon!</div>
      ) : thumbnail ? (
        <>
          <CardImageThumb url={thumbnail} alt="" className="size-full rounded-none border-0" iconClassName="size-6" />
          <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
            <Play className="size-9 rounded-full bg-foreground/60 p-2 text-background" />
          </span>
        </>
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-1 text-small text-muted-foreground">
          <Play aria-hidden="true" className="size-8" />
          <span>링크로 이동합니다</span>
        </div>
      )}
    </div>
  );
}

function PromoVideosForm({ concert }: { concert: Concert }) {
  const queryClient = useQueryClient();
  const ids = { 0: useId(), 1: useId() };
  const form = useForm<PromoVideosFormValues>({
    resolver: zodResolver(promoVideosSchema),
    defaultValues: toPromoFormValues(concert),
  });
  const mutation = useMutation({
    mutationFn: (values: PromoVideosFormValues) => updatePromoVideos(toPromoPayload(values)),
    onSuccess: async ({ data }) => {
      form.reset(toPromoFormValues(data));
      await queryClient.invalidateQueries({ queryKey: queryKeys.concert });
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>홍보 영상 등록</CardTitle>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={form.handleSubmit((values) => mutation.mutate(values))} className="grid gap-6">
          <fieldset disabled={mutation.isPending} className="grid gap-6 md:grid-cols-2">
            {SLOTS.map((slot, index) => {
              const error = form.formState.errors[slot.name];
              const id = ids[index as 0 | 1];
              return (
                <div key={slot.name} className="grid content-start gap-3">
                  <Label htmlFor={id}>{slot.label}</Label>
                  <Input
                    id={id}
                    placeholder="https://www.youtube.com/watch?v=…"
                    {...form.register(slot.name)}
                    aria-invalid={!!error}
                    aria-describedby={error ? `${id}-error` : undefined}
                  />
                  {error ? (
                    <p id={`${id}-error`} role="alert" className="text-small text-destructive">
                      {error.message}
                    </p>
                  ) : null}
                  <PromoPreview control={form.control} name={slot.name} title={slot.title} />
                </div>
              );
            })}
          </fieldset>
          <p className="text-caption text-muted-foreground">
            https 링크만 넣을 수 있습니다. 유튜브 영상 링크면 공개 사이트에 썸네일이 보이고, 누르면 그 링크로 이동합니다. 칸을 비우고 저장하면 &lsquo;Coming Soon!&rsquo;
            빈 칸으로 돌아갑니다.
          </p>
          {mutation.isError ? <ErrorState error={mutation.error} /> : null}
          {mutation.isSuccess ? <SaveResultNotice revalidated={mutation.data.revalidated} publicPath={PUBLIC_PAGE_PATHS.promo} /> : null}
          <Button type="submit" disabled={mutation.isPending} className="justify-self-start">
            {mutation.isPending ? "저장 중…" : "저장"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function PromoVideosPageClient() {
  // 공연 기본 정보와 같은 쿼리(GET /concert)를 쓴다 — 홍보 영상 링크도 그 응답에 들어 있다
  const query = useQuery({ queryKey: queryKeys.concert, queryFn: ({ signal }) => getConcert({ signal }) });
  return (
    <>
      <PageHeader title="홍보 영상" description="공개 사이트 '홍보 영상' 페이지에 보일 영상 링크를 최대 2개까지 등록합니다." />
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <PromoVideosForm concert={query.data} />
      )}
    </>
  );
}
