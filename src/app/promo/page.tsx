import type { Metadata } from "next";
import Image from "next/image";
import FadeInUp from "@/components/common/fade-in-up";
import PosterBackground from "@/components/common/poster-background";
import SiteHeader from "@/components/layout/site-header";
import { getConcert, getPromoVideoUrls } from "@/lib/concert-content";
import { getYoutubeThumbnailUrl } from "@/lib/promo-video";

export const metadata: Metadata = { title: "홍보 영상 | summit-concert.live" };

/** 영상이 아직 없는 칸: 가운데 Coming Soon! 만 있는 빈 카드 */
function EmptyPromoCard({ number }: { number: number }) {
  return (
    <div
      role="img"
      aria-label={`홍보 영상 ${number} 준비 중`}
      className="flex aspect-video items-center justify-center rounded-[18px] border border-dashed border-white/35 bg-white/8 shadow-[0_14px_32px_rgba(0,0,0,0.3)] backdrop-blur-[3px]"
    >
      <span className="text-[22px] font-semibold tracking-tight text-white/80 md:text-[28px]">Coming Soon!</span>
    </div>
  );
}

/** 등록된 영상: 썸네일(유튜브 링크일 때) 위에 재생 버튼을 얹은 카드. 누르면 등록한 링크로 새 탭에서 이동한다 */
function PromoVideoCard({ url, number }: { url: string; number: number }) {
  const thumbnail = getYoutubeThumbnailUrl(url);
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`홍보 영상 ${number} 보러 가기`}
      className="group relative block aspect-video overflow-hidden rounded-[18px] border border-white/25 bg-linear-to-br from-[#1b2a6b] to-[#0b1022] shadow-[0_14px_32px_rgba(0,0,0,0.35)] transition-all duration-300 hover:-translate-y-1 hover:border-white/70 focus-visible:border-white focus-visible:outline-none"
    >
      {thumbnail ? (
        <Image
          src={thumbnail}
          alt=""
          fill
          unoptimized
          sizes="(max-width: 768px) 100vw, 480px"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : null}
      <span className="absolute inset-0 bg-black/20 transition-colors duration-300 group-hover:bg-black/10" aria-hidden="true" />
      <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
        <span className="flex size-16 items-center justify-center rounded-full bg-black/55 ring-1 ring-white/50 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110 md:size-20">
          <svg viewBox="0 0 24 24" className="ml-1 size-7 text-white md:size-9" fill="currentColor">
            <path d="M8 5.6v12.8a1 1 0 0 0 1.5.9l10.4-6.4a1 1 0 0 0 0-1.8L9.5 4.7A1 1 0 0 0 8 5.6Z" />
          </svg>
        </span>
      </span>
    </a>
  );
}

export default async function PromoPage() {
  const [concert, promoUrls] = await Promise.all([getConcert(), getPromoVideoUrls()]);

  return (
    <div className="min-h-screen bg-black text-white">
      <SiteHeader />

      <main className="relative isolate min-h-screen overflow-hidden pt-16 md:pt-21 lg:pt-25.5">
        <div className="pointer-events-none absolute inset-0 z-0">
          <PosterBackground imageUrl={concert.posterImageUrl} videoUrl={concert.posterVideoUrl} alt="홍보 영상 배경" />
          <div className="absolute inset-0 bg-[#0e132d]/72" />
        </div>

        <section className="relative z-10 mx-auto w-full max-w-250 px-5 pb-20 pt-12 md:px-8 lg:px-12">
          <FadeInUp delay={0.04}>
            <h1 className="text-center text-[24px] font-semibold leading-[1.24] md:text-[34px] lg:text-[40px]">홍보 영상</h1>
            <p className="mt-3 text-center text-[14px] text-white/70 md:text-[16px]">SUMMIT의 홍보 영상을 만나보세요.</p>
          </FadeInUp>

          <ul className="mt-10 grid grid-cols-1 gap-x-6 gap-y-8 md:grid-cols-2">
            {promoUrls.map((url, index) => (
              <li key={index}>
                <FadeInUp delay={0.1 + index * 0.08}>
                  {url ? <PromoVideoCard url={url} number={index + 1} /> : <EmptyPromoCard number={index + 1} />}
                  <p className="mt-3 text-center text-[15px] font-medium text-white/85 md:text-[17px]">홍보 영상 {index + 1}</p>
                </FadeInUp>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
