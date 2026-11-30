import type { Metadata } from "next";
import { TeamSetupPageClient } from "@/components/team-setup/team-setup-page-client";

export const metadata: Metadata = { title: "팀 세팅 · SUMMIT 관리자" };

export default function TeamSetupPage() {
  return <TeamSetupPageClient />;
}
