import PosterBackground from "@/components/common/poster-background";
import SiteHeader from "@/components/layout/site-header";
import SummitFooterSection from "@/components/layout/site-footer";
import { getConcert } from "@/lib/concert-content";

/**
 * 내용을 비워 둔 시설 및 서비스 페이지(헤더·배경·푸터만 유지).
 * 나중에 내용을 채울 때는 이 컴포넌트를 쓰는 페이지에서 본문만 넣으면 된다.
 */
export default async function EmptyFacilityPage({ title, backgroundAlt }: { title: string; backgroundAlt: string }) {
  const concert = await getConcert();
  return (
    <div className="flex min-h-screen flex-col bg-black text-white">
      <SiteHeader />

      <main className="relative isolate flex-1 overflow-hidden pt-16 md:pt-21 lg:pt-25.5">
        <div className="pointer-events-none absolute inset-0 z-0">
          <PosterBackground imageUrl={concert.posterImageUrl} videoUrl={concert.posterVideoUrl} alt={backgroundAlt} />
          <div className="absolute inset-0 bg-[#0a0d1f]/74" />
        </div>
        <h1 className="sr-only">{title}</h1>
      </main>

      <div className="relative z-10 px-5 pb-16 pt-12 md:px-8 md:pb-20 md:pt-16 lg:px-12 lg:pb-24">
        <SummitFooterSection />
      </div>
    </div>
  );
}
