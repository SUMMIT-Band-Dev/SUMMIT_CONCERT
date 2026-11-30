import SiteHeader from "@/components/layout/site-header";
import SummitFooterSection from "@/components/layout/site-footer";

// 티켓 안내는 내용을 비워 두었다. 헤더·푸터만 유지하고, 다시 채울 때 이 페이지에 내용을 넣는다.
// (어드민의 티켓 안내 메뉴도 함께 제거됐다. DB의 Ticket 데이터와 조회 함수(getTicket)는 그대로 남아 있다)
export default function TicketInfoPage() {
  return (
    <div className="flex min-h-screen flex-col bg-black text-white">
      <SiteHeader />

      <main className="flex-1 pt-16 md:pt-21 lg:pt-25.5">
        <h1 className="sr-only">티켓 안내</h1>
      </main>

      <div className="px-5 pb-16 pt-12 md:px-8 md:pb-20 md:pt-16 lg:px-12 lg:pb-24">
        <SummitFooterSection />
      </div>
    </div>
  );
}
