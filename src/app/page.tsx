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
            <section className="relative bg-black">
              {/*
                포스터는 글자까지 들어 있는 완성된 한 장이라 자르거나 키우지 않고 전체가 화면 안에 들어오게 둔다.
                모바일은 가로 폭에, 넓은 화면은 화면 높이에 맞추고(가로세로 비율 유지) 남는 양옆은 같은 포스터를 흐리게 깐 배경으로 채운다.
                제목·장소·날짜·예매 버튼은 포스터를 가리지 않도록 아래에 둔다.
              */}
              <div className="hero-poster-media pointer-events-none relative z-0 overflow-hidden pt-16 md:pt-21 lg:pt-25.5">
                {concert.posterImageUrl ? (
                  <>
                    {/* 장식용 배경이라 아주 작은 크기로만 받는다 */}
                    <Image
                      src={concert.posterImageUrl}
                      alt=""
                      aria-hidden="true"
                      width={64}
                      height={80}
                      sizes="64px"
                      loading="eager"
                      fetchPriority="low"
                      className="absolute inset-0 size-full scale-125 object-cover opacity-90 blur-2xl"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-24 bg-linear-to-b from-transparent to-black" />
                    <Image
                      src={concert.posterImageUrl}
                      alt={`${concert.titleKo} 포스터`}
                      width={1080}
                      height={1350}
                      priority
                      sizes="(min-width: 768px) 50vw, 100vw"
                      className="relative mx-auto block h-auto w-full object-contain md:h-[max(24rem,calc(100svh-22rem))] md:w-auto md:max-w-full"
                    />
                  </>
                ) : null}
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

              <div className="relative z-20 w-full px-5 pb-10 pt-8 text-white md:px-8 md:pb-12 md:pt-10 lg:px-12 lg:pb-14 lg:pt-8">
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
