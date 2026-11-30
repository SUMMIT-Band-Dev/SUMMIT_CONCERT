"use client";

import { useState } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

interface CardImageThumbProps {
  /** 이미 절대 URL로 바꾼 값(`toDisplayUrl`). null이면 플레이스홀더를 그린다 */
  url: string | null;
  alt: string;
  /** 크기 클래스(예: "size-8"). 목록의 썸네일과 수정 화면의 미리보기가 크기만 다르다 */
  className?: string;
  iconClassName?: string;
  /** cover: 칸을 채우며 잘라 낸다(카드 썸네일). contain: 잘리지 않게 전체를 보여 준다(포스터 미리보기) */
  fit?: "cover" | "contain";
}

/**
 * 팀 카드 이미지 썸네일. 값이 없거나 미리보기를 만들 수 없으면 플레이스홀더를 그린다.
 *
 * 주소는 있는데 브라우저가 이미지를 불러오지 못하면(보안 정책 차단, 삭제된 파일 등) 깨진 이미지와
 * 대체 글자 대신 같은 플레이스홀더를 보여 준다.
 *
 * `next/image`를 쓰지 않는다 — next.config.ts에서 이미지 최적화를 꺼 두었고(`unoptimized`),
 * 여기서 보여 주는 것은 외부 공개 URL과 blob: 미리보기뿐이다.
 */
export function CardImageThumb({ url, alt, className, iconClassName, fit = "cover" }: CardImageThumbProps) {
  // 불러오기에 실패한 주소를 기억한다. 주소가 바뀌면(새 파일 선택·업로드 완료) 다시 시도한다
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = url !== null && failedUrl === url;
  return (
    <div
      className={cn("flex items-center justify-center overflow-hidden rounded-md border bg-muted", className)}
      title={failed ? "이미지를 불러오지 못했습니다" : undefined}
    >
      {url && !failed ? (
        <img
          src={url}
          alt={alt}
          onError={() => setFailedUrl(url)}
          className={cn("size-full", fit === "contain" ? "object-contain" : "object-cover")}
        />
      ) : (
        <ImageOff aria-hidden="true" className={cn("text-muted-foreground", iconClassName)} />
      )}
    </div>
  );
}
