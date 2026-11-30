import EmptyFacilityPage from "@/components/common/empty-facility-page";

// 타임 테이블은 내용을 비웠다(헤더·배경·푸터만 유지). 과거 무대 보기(/history)가 이 자리의 메뉴를 대신한다.
export default function TimeTablePage() {
  return <EmptyFacilityPage title="타임 테이블" backgroundAlt="타임 테이블 배경" />;
}
