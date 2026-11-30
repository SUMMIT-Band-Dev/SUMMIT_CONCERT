import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import FadeInUp from "@/components/common/fade-in-up";
import PosterBackground from "@/components/common/poster-background";
import SiteHeader from "@/components/layout/site-header";
import { getConcert } from "@/lib/concert-content";
import { buildYoutubeWatchUrl, formatDuration } from "@/lib/history-format";
import { getHistoryPlaylist } from "@/lib/history-content";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const playlist = await getHistoryPlaylist(id);
  return { title: playlist ? `${playlist.title} | summit-concert.live` : "과거 무대 보기 | summit-concert.live" };
}

export default async function HistoryPlaylistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [concert, playlist] = await Promise.all([getConcert(), getHistoryPlaylist(id)]);
  if (!playlist) notFound();

  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader />

      <main className="relative isolate min-h-screen overflow-hidden pt-16 md:pt-21 lg:pt-25.5">
        <div className="pointer-events-none absolute inset-0 z-0">
          <PosterBackground imageUrl={concert.posterImageUrl} videoUrl={concert.posterVideoUrl} alt="과거 무대 보기 배경" />
          <div className="absolute inset-0 bg-[#0e132d]/80" />
        </div>

        <section className="relative z-10 mx-auto w-full max-w-250 px-4 pb-20 pt-8 md:px-8 md:pt-12">
          <FadeInUp delay={0.04}>
            <Link href="/history" className="inline-flex items-center gap-1 text-[14px] text-white/70 transition-colors hover:text-white md:text-[15px]">
              <span aria-hidden="true">←</span> 과거 무대 보기
            </Link>
            <h1 className="mt-4 break-keep text-[22px] font-semibold leading-[1.3] md:text-[30px]">{playlist.title}</h1>
            <p className="mt-1 text-[13px] text-white/60 md:text-[15px]">영상 {playlist.videos.length}개</p>
          </FadeInUp>

          {playlist.videos.length === 0 ? (
            <p className="mt-12 text-center text-white/70">이 재생목록에는 볼 수 있는 영상이 없습니다.</p>
          ) : (
            // 유튜브 재생목록처럼 번호 · 썸네일(길이) · 제목 · 채널 순의 세로 목록이다
            <ol className="mt-6 grid gap-1 md:mt-8">
              {playlist.videos.map((video, index) => {
                const duration = formatDuration(video.durationSeconds);
                return (
                  <li key={`${video.youtubeVideoId}-${index}`}>
                    <a
                      href={buildYoutubeWatchUrl(video.youtubeVideoId, playlist.youtubePlaylistId, index + 1)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none md:gap-4"
                    >
                      <span className="w-5 shrink-0 text-center text-[13px] text-white/50 md:w-7 md:text-[15px]">{index + 1}</span>
                      <div className="relative aspect-video w-[9.5rem] shrink-0 overflow-hidden rounded-xl bg-white/10 md:w-60">
                        {video.thumbnailUrl ? (
                          <Image src={video.thumbnailUrl} alt="" fill unoptimized priority={index < 4} sizes="(max-width: 768px) 152px, 240px" className="object-cover" />
                        ) : null}
                        {duration ? (
                          <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/80 px-1.5 py-0.5 text-[11px] font-medium leading-none md:text-[12px]">
                            {duration}
                          </span>
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p className="line-clamp-2 break-keep text-[14px] font-medium leading-snug md:text-[17px]">{video.title}</p>
                        {video.channelTitle ? <p className="mt-1 truncate text-[12px] text-white/60 md:text-[14px]">{video.channelTitle}</p> : null}
                      </div>
                    </a>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </main>
    </div>
  );
}
