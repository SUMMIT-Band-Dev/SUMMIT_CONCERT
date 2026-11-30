import { getConcert } from "@/lib/concert-content";
import { fetchLineUpRows, fetchSetlistRows } from "@/lib/fetch-line-up-and-setlist";
import { buildLineUpCards, buildTracksByTeamId } from "@/lib/line-up";
import FadeInUp from "@/components/common/fade-in-up";
import SetlistView from "@/components/sections/setlist-view";
import type { SetlistCard, TrackItem } from "@/types/setlist";

async function buildSetlistData(): Promise<{
  cardsData: SetlistCard[];
  trackItemsByTeamId: Record<number, TrackItem[]>;
}> {
  const [lineUpRows, setlistRows] = await Promise.all([
    fetchLineUpRows(),
    fetchSetlistRows(),
  ]);

  // 1) 카드/팀명/포스터는 Line Up 기준. 일차와 팀명이 있는 팀을 모두 노출하고, 이미지가 없으면 대체 카드로 그린다.
  const cardsData = buildLineUpCards(lineUpRows);

  // 2) 곡 목록은 Setlist(title/singer/teamId) 기준, Line Up.id 로 매칭
  const trackItemsByTeamId = buildTracksByTeamId(setlistRows, lineUpRows);

  return { cardsData, trackItemsByTeamId };
}

export default async function SetlistPage() {
  const [{ cardsData, trackItemsByTeamId }, concert] = await Promise.all([buildSetlistData(), getConcert()]);

  return (
    <main className="relative min-h-screen overflow-hidden pt-16 md:pt-21 lg:pt-25.5">
      <section className="relative z-10 mx-auto w-full max-w-360 px-5 pb-20 pt-10 md:px-8 md:pb-24 md:pt-16 lg:px-18 lg:pt-24">
        <FadeInUp delay={0.04}>
          <h1 className="text-[28px] font-semibold leading-[33.4px] md:text-[32px] md:leading-9.5 lg:text-[36px] lg:leading-[42.96px]">
            Setlist
          </h1>
        </FadeInUp>

        <SetlistView cardsData={cardsData} trackItemsByTeamId={trackItemsByTeamId} posterImageUrl={concert.posterImageUrl} />
      </section>
    </main>
  );
}
