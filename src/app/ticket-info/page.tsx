import EmptyFacilityPage from "@/components/common/empty-facility-page";

// 티켓 안내는 내용을 비워 두었다(헤더·배경·푸터만 유지). 다시 채울 때 이 페이지에 내용을 넣는다.
// (어드민의 티켓 안내 메뉴도 함께 제거됐다. DB의 Ticket 데이터와 조회 함수(getTicket)는 그대로 남아 있다)
export default function TicketInfoPage() {
  return <EmptyFacilityPage title="티켓 안내" backgroundAlt="티켓 안내 배경" />;
}
