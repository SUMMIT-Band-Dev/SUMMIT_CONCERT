import { getConcert, getVenue } from "@/lib/concert-content";
import { formatHomeDateRange } from "@/lib/concert-content-format";
import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import FadeInUp from "@/components/common/fade-in-up";
import FacilityServiceSection from "@/components/sections/facility-service-section";
import OfficialChannelSection from "@/components/sections/official-channel-section";
import SiteHeader from "@/components/layout/site-header";
import SummitFooterSection from "@/components/layout/site-footer";

const CardCarousel = dynamic(
  () => import("@/components/ui/card-carousel"),
  {
    loading: () => (
      <section className="px-5 pb-16 pt-10 text-white/60 md:px-8 lg:px-12">
        셋리스트를 불러오는 중입니다...
      </section>
    ),
  },
);

export default async function Home() {
  const [concert, venue] = await Promise.all([getConcert(), getVenue()]);
  return (
    <div className="flex min-h-screen w-full items-start overflow-hidden bg-black text-white">
      <main className="relative isolate w-full overflow-hidden bg-black/78">
        <div className="relative z-10">
          <SiteHeader />
          <div>
            <section className="relative h-[100svh] min-h-182 overflow-visible bg-black md:min-h-190 lg:min-h-205">
              <div className="hero-poster-media pointer-events-none absolute inset-x-0 top-0 z-0 w-full">
                {concert.posterImageUrl ? (
                  <Image
                    src={concert.posterImageUrl}
                    alt="여름 공연 포스터 배경"
                    width={835}
                    height={1024}
                    priority
                    sizes="100vw"
                    className="h-[100svh] w-full object-cover object-top md:h-auto md:object-contain"
                  />
                ) : null}
                {/* 모바일: 포스터 상자가 히어로 높이와 같아 아래쪽 그라데이션이 글자 뒤에 온다 */}
                <div className="absolute inset-x-0 bottom-0 h-[56svh] bg-linear-to-b from-transparent via-black/70 to-black md:hidden" />
                {/* 데스크톱: 포스터가 히어로보다 길다. 글자가 놓이는 히어로 구간은 어둡게 하고, 그 아래로 이어지는 포스터 아랫부분은 옅게 보이게 한다 */}
                <div className="hero-poster-shade absolute inset-0 hidden md:block" />
              </div>
              <div className="pointer-events-none absolute inset-x-0 top-[31svh] z-20 flex flex-col items-center justify-center gap-3 md:top-[15svh] md:gap-4 lg:top-[24svh] lg:gap-8">
                {concert.titleImageUrl ? (
                  <FadeInUp delay={0.06}>
                    <Image
                      src={concert.titleImageUrl}
                      alt={concert.titleKo}
                      width={512}
                      height={200}
                      className="h-auto w-55 md:w-75 lg:w-100"
                    />
                  </FadeInUp>
                ) : null}
                {concert.subtitleImageUrl ? (
                  <FadeInUp delay={0.12}>
                    <Image
                      src={concert.subtitleImageUrl}
                      alt={concert.subtitle ?? ""}
                      width={434}
                      height={45}
                      className="h-auto w-52.5 md:w-72.5 lg:w-90"
                    />
                  </FadeInUp>
                ) : null}
              </div>

              <div className="absolute z-20 inset-x-0 bottom-[10svh] w-full px-5 pb-8 text-white md:bottom-0 md:px-8 md:pb-10 lg:px-12 lg:pb-30">
                <article className="mx-auto flex w-full max-w-176.25 flex-col items-center text-center">
                  <FadeInUp delay={0.18}>
                    <h1
                      className="whitespace-nowrap text-center text-[24px] font-semibold leading-[28.64px] md:text-[30px] md:leading-8.75 lg:text-[36px] lg:leading-[42.96px]"
                      style={{
                        fontFamily: "Pretendard, system-ui, sans-serif",
                      }}
                    >
                      {concert.titleKo}
                    </h1>
                  </FadeInUp>

                  <FadeInUp delay={0.24}>
                    <div
                      className="mt-2 w-full text-[14px] font-normal leading-[16.71px] md:mt-3 md:text-[18px] md:leading-5.5 lg:text-[24px] lg:leading-[28.64px]"
                      style={{
                        fontFamily: "Pretendard, system-ui, sans-serif",
                      }}
                    >
                      <p className="mx-auto max-w-140 text-center">
                        {`${venue.name} (${venue.address})`}
                      </p>
                      <p className="mt-1 whitespace-nowrap text-center md:mt-2">
                        {formatHomeDateRange(concert.startDate, concert.endDate)}
                      </p>
                    </div>
                  </FadeInUp>

                  <FadeInUp delay={0.3}>
                    <Link
                      href="/book"
                      className="mt-5 inline-flex h-12 w-50 items-center justify-center rounded-[12px] border border-white/20 bg-black/25 text-[20px] font-medium leading-none text-white backdrop-blur-[1px] transition-all duration-300 hover:-translate-y-1 hover:border-white hover:shadow-[0_14px_28px_rgba(0,0,0,0.38)] md:mt-6 md:h-12 md:w-38 md:rounded-[14px] md:text-[22px] lg:h-16 lg:w-45 lg:rounded-[16px] lg:text-[28px]"
                      style={{
                        fontFamily: "Pretendard, system-ui, sans-serif",
                      }}
                    >
                      예매하기
                    </Link>
                  </FadeInUp>
                </article>
              </div>
            </section>

            <div className="relative md:mt-14 lg:mt-24">
              <div className="pointer-events-none absolute inset-0 z-10 md:hidden overflow-hidden">
                <div className="blue-flow-gradient" />
                <div className="blue-flow-gradient blue-flow-gradient-secondary" />
                <div className="absolute inset-x-0 bottom-0 h-[36svh] bg-linear-to-b from-transparent via-black/60 to-black" />
              </div>
              <div className="relative z-20">
                <CardCarousel />
              </div>
              <div className="relative overflow-hidden">
                <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                  <div className="shared-flow-background" />
                </div>
                <div className="relative z-20 md:mt-12 lg:mt-20">
                  <FacilityServiceSection stageInfoUrl={venue.websiteUrl} />
                </div>
                <div className="relative z-20">
                  <section className="px-5 pb-16 pt-12 md:px-8 md:pb-20 md:pt-16 lg:px-12 lg:pb-24 lg:pt-20">
                    <div className="w-full">
                      <OfficialChannelSection />
                      <div className="mt-10 md:mt-14">
                        <SummitFooterSection />
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
