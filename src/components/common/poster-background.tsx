import Image from "next/image";
import HeroPosterVideo, { type PosterVideoPosition } from "@/components/common/hero-poster-video";

const IMAGE_POSITION_CLASS: Record<PosterVideoPosition, string> = {
  top: "object-top",
  center: "object-center",
  bottom: "object-bottom",
};

interface PosterBackgroundProps {
  imageUrl: string | null;
  videoUrl: string | null;
  alt: string;
  /** 포스터를 어느 쪽 기준으로 자를지. 페이지마다 보여 주고 싶은 부분이 달라 고른다 */
  position?: PosterVideoPosition;
  /** 이미지·동영상의 투명도(0~1) */
  opacity?: number;
}

/**
 * 시설 및 서비스 페이지의 배경: 포스터 이미지 + (있으면) 그 위에서 자동 재생되는 동영상. 홈과 같은 소스를 쓴다.
 *
 * **부모가 `relative`/`fixed` 등 위치 기준이고 크기를 가진 상자여야 한다.** 가득 채워 그린다.
 * 동영상은 이미지와 같은 정렬·투명도를 쓰고, 재생이 안 되면 이미지가 그대로 보인다(`HeroPosterVideo` 참조).
 */
export default function PosterBackground({ imageUrl, videoUrl, alt, position = "center", opacity = 1 }: PosterBackgroundProps) {
  return (
    <>
      {imageUrl ? (
        <Image
          src={imageUrl}
          alt={alt}
          fill
          priority
          sizes="100vw"
          style={{ opacity }}
          className={`object-cover ${IMAGE_POSITION_CLASS[position]}`}
        />
      ) : null}
      {videoUrl ? <HeroPosterVideo src={videoUrl} layout="fill" position={position} opacity={opacity} /> : null}
    </>
  );
}
