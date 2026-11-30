import type { Metadata } from "next";
import { PromoVideosPageClient } from "@/components/promo/promo-videos-page-client";
export const metadata: Metadata = { title: "홍보 영상 · SUMMIT 관리자" };
export default function PromoVideosPage() {
  return <PromoVideosPageClient />;
}
