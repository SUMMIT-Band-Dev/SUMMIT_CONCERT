import type { Metadata } from "next";
import { HistoryPageClient } from "@/components/history/history-page-client";
export const metadata: Metadata = { title: "과거 무대 보기 · SUMMIT 관리자" };
export default function HistoryPage() {
  return <HistoryPageClient />;
}
