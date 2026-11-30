import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import FadeInUp from "@/components/common/fade-in-up";
import PosterBackground from "@/components/common/poster-background";
import SiteHeader from "@/components/layout/site-header";
import { getConcert } from "@/lib/concert-content";
import { getHistoryPlaylists } from "@/lib/history-content";

export const metadata: Metadata = { title: "과거 무대 보기 | summit-concert.live" };

// 재생목록은 어드민에서 바뀌므로 요청마다 그린다. 데이터 조회는 태그 캐시를 쓰므로 느려지지 않는다.
// (정적으로 만들면 빌드 시점에 DB가 필요해, 테이블이 아직 없는 배포 순서에서 빌드가 깨진다)
export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const [concert, playlists] = await Promise.all([getConcert(), getHistoryPlaylists()]);

  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader />

      <main className="relative isolate min-h-screen overflow-hidden pt-16 md:pt-21 lg:pt-25.5">
        <div className="pointer-events-none absolute inset-0 z-0">
          <PosterBackground imageUrl={concert.posterImageUrl} videoUrl={concert.posterVideoUrl} alt="과거 무대 보기 배경" />
          <div className="absolute inset-0 bg-[#0e132d]/72" />
        </div>

        <section className="relative z-10 mx-auto w-full max-w-305 px-5 pb-20 pt-12 md:px-8 lg:px-12">
          <FadeInUp delay={0.04}>
            <h1 className="text-center text-[24px] font-semibold leading-[1.24] md:text-[34px] lg:text-[40px]">과거 무대 보기</h1>
            <p className="mt-3 text-center text-[14px] text-white/70 md:text-[16px]">역대 정기공연의 무대 영상을 모아 볼 수 있어요.</p>
          </FadeInUp>

          {playlists.length === 0 ? (
            <p className="mt-16 text-center text-white/70">아직 등록된 재생목록이 없습니다.</p>
          ) : (
            <ul className="mt-10 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {playlists.map((playlist, index) => (
                <li key={playlist.id}>
                  <FadeInUp delay={Math.min(0.08 + index * 0.05, 0.4)}>
                    <Link href={`/history/${playlist.id}`} className="group block focus-visible:outline-none">
                      <div className="relative aspect-video overflow-hidden rounded-[18px] border border-white/20 bg-white/10 shadow-[0_14px_32px_rgba(0,0,0,0.35)] transition-all duration-300 group-hover:-translate-y-1 group-hover:border-white/60 group-focus-visible:border-white">
                        {playlist.thumbnailUrl ? (
                          <Image
                            src={playlist.thumbnailUrl}
                            alt=""
                            fill
                            unoptimized
                            priority={index < 3}
                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                            className="object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        ) : null}
                      </div>
                      <h2 className="mt-3 line-clamp-2 break-keep text-[17px] font-semibold leading-snug md:text-[19px]">{playlist.title}</h2>
                      <p className="mt-1 text-[13px] text-white/60 md:text-[14px]">영상 {playlist.videoCount}개</p>
                    </Link>
                  </FadeInUp>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
