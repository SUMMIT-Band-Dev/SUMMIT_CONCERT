import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// 상태 뱃지(표의 "상태" 열 등). 색은 globals.css 의 --badge-* 토큰만 참조한다.
// 색만으로 의미를 전하지 않도록 글자(상태 이름)를 반드시 함께 쓴다.
// 2026-12: 각진 테두리 칩에서 부드러운 알약형(옅은 면 + 같은 계열의 안쪽 링)으로 개편. 글자·배경 색 조합은 그대로라 대비가 유지된다.
const badgeVariants = cva(
  "inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-caption font-semibold whitespace-nowrap ring-1 ring-inset",
  {
    variants: {
      tone: {
        neutral: "bg-badge-neutral-bg text-badge-neutral-fg ring-badge-neutral-fg/15",
        success: "bg-badge-success-bg text-badge-success-fg ring-badge-success-fg/20",
        warning: "bg-badge-warning-bg text-badge-warning-fg ring-badge-warning-fg/25",
        danger: "bg-badge-danger-bg text-badge-danger-fg ring-badge-danger-fg/20",
        info: "bg-badge-info-bg text-badge-info-fg ring-badge-info-fg/20",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export type StatusTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export function StatusBadge({ tone, className, ...props }: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="status-badge" className={cn(badgeVariants({ tone }), className)} {...props} />;
}
