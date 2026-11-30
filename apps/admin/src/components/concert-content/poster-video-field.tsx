"use client";

import { useQueryClient } from "@tanstack/react-query";
import { deletePosterVideo, uploadPosterVideo } from "@/lib/api/concert-content";
import { checkPosterVideoFile, POSTER_VIDEO_ACCEPT } from "@/lib/concert-content/concert-video";
import { PUBLIC_PAGE_PATHS } from "@/lib/concert-content/public-page-url";
import { queryKeys } from "@/lib/query-keys";
import { ConcertImageField, type MediaFieldConfig } from "./concert-image-field";

const VIDEO_CONFIG: MediaFieldConfig = {
  noun: "동영상",
  accept: POSTER_VIDEO_ACCEPT,
  checkFile: checkPosterVideoFile,
  idleHint: "MP4(H.264) 또는 WebM, 10MB 이하. 올리거나 삭제하면 텍스트 저장과 별개로 즉시 반영됩니다.",
  renderPreview: (url, alt) =>
    url ? (
      // 미리보기는 컨트롤로만 재생한다(자동 재생하지 않는다)
      <video src={url} aria-label={alt} controls muted playsInline preload="metadata" className="h-36 w-28 shrink-0 rounded-md border bg-muted object-contain" />
    ) : (
      <div aria-hidden="true" className="flex h-36 w-28 shrink-0 items-center justify-center rounded-md border bg-muted text-caption text-muted-foreground">
        동영상 없음
      </div>
    ),
};

/**
 * 홈 메인 배경 동영상. 이미지 포스터와 별개로 올리고, 홈에서는 동영상을 자동 재생한다.
 * 동영상이 없거나 재생되지 않으면 '포스터(메인 배경 이미지)'가 대신 보인다.
 */
export function PosterVideoField({ posterVideoUrl }: { posterVideoUrl: string | null }) {
  const queryClient = useQueryClient();
  return (
    <ConcertImageField
      label="포스터 동영상(메인 배경)"
      imageUrl={posterVideoUrl}
      alt="포스터 동영상 미리보기"
      media={VIDEO_CONFIG}
      upload={uploadPosterVideo}
      remove={deletePosterVideo}
      removeNote="홈에는 포스터 이미지가 대신 보입니다."
      onUploaded={() => queryClient.invalidateQueries({ queryKey: queryKeys.concert })}
      publicPath={PUBLIC_PAGE_PATHS.concert}
    />
  );
}
