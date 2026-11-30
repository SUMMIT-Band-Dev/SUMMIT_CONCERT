"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const media = window.matchMedia(REDUCED_MOTION_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
const getReducedMotion = () => window.matchMedia(REDUCED_MOTION_QUERY).matches;
// 서버 렌더링에서는 동영상을 그리지 않고 이미지만 보낸다(첫 화면은 이미지가 먼저 보인다)
const getServerReducedMotion = () => true;

export type PosterVideoPosition = "top" | "center" | "bottom";

const POSITION_CLASS: Record<PosterVideoPosition, string> = {
  top: "object-top",
  center: "object-center",
  bottom: "object-bottom",
};

interface HeroPosterVideoProps {
  src: string;
  /**
   * - `hero`: 홈 히어로. 포스터 이미지와 같은 크기·정렬(모바일 cover, md 이상 contain)로 겹친다
   * - `fill`: 다른 페이지의 배경. 부모 상자를 cover로 가득 채운다(이미지와 같은 정렬·투명도를 넘겨 맞춘다)
   */
  layout?: "hero" | "fill";
  /** `hero`에서 포스터 이미지가 없을 때만 true. 동영상이 이미지 대신 자리를 차지한다 */
  inFlow?: boolean;
  /** `fill`의 정렬. 같은 페이지의 포스터 이미지와 같은 값을 쓴다 */
  position?: PosterVideoPosition;
  /** 재생 중 투명도. 같은 페이지의 포스터 이미지와 같은 값을 쓴다 */
  opacity?: number;
}

/**
 * 포스터 배경 동영상 (소리 없이 자동 재생, 반복).
 *
 * 이미지 포스터 **위에** 겹쳐 그린다. 동영상이 실제로 재생되기 시작할 때까지는 투명하게 두고,
 * 재생이 시작되면 부드럽게 나타난다. 그래서
 *  - 느린 회선·로딩 중: 이미지가 먼저 보인다 (LCP는 이미지가 맡는다)
 *  - 파일 오류·자동 재생 차단(저전력 모드 등)·'동작 줄이기' 설정: 동영상을 치우고 이미지만 보인다
 * 크기·정렬은 이미지와 같게 맞춰 서로 어긋나지 않는다.
 */
export default function HeroPosterVideo({ src, layout = "hero", inFlow = false, position = "center", opacity = 1 }: HeroPosterVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, getServerReducedMotion);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    // autoplay 속성만으로 시작되지 않는 환경에서 한 번 더 시도하고, 거부되면 이미지로 대체한다
    video.play().catch(() => setFailed(true));
  }, [reducedMotion]);

  if (reducedMotion || failed) return null;

  const placement =
    layout === "fill"
      ? `absolute inset-0 h-full w-full object-cover ${POSITION_CLASS[position]}`
      : inFlow
        ? "h-[100svh] w-full object-cover object-top md:h-auto md:object-contain"
        : "absolute inset-0 h-full w-full object-cover object-top md:object-contain";

  return (
    <video
      ref={videoRef}
      src={src}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      aria-hidden="true"
      onPlaying={() => setPlaying(true)}
      onError={() => setFailed(true)}
      style={{ opacity: playing ? opacity : 0 }}
      className={`${placement} transition-opacity duration-700`}
    />
  );
}
