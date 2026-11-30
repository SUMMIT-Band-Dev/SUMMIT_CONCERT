import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// 데이터 표. 행 높이 44px(--row-height). 데이터가 작아(팀 15, 곡 64) 페이징은 두지 않는다.
// 행 끝의 상세/동작 버튼은 마지막 칸(TableCell 안 Button, variant="subtle")에 둔다.
// 2026-12 개편: 컨테이너를 카드처럼(둥근 모서리 + 그림자), 머리글을 옅은 면 + 보조색 글자로 바꿨다. 상단 "전체 N건" 표시는 유지한다.
// 번호·상태·일자처럼 숫자/짧은 값 열은 호출부에서 TableHead/TableCell 에 className="text-center" 를 얹어 가운데 정렬한다(이름 열은 기본값인 왼쪽 정렬 유지).

interface TableProps extends ComponentProps<"table"> {
  /** "전체 N건" 표시. 화면에 실제 데이터가 있을 때만 넘긴다 */
  totalCount?: number;
}

export function Table({ className, totalCount, ...props }: TableProps) {
  return (
    <div className="w-full overflow-hidden rounded-xl border bg-card shadow-card">
      {typeof totalCount === "number" ? (
        <div className="flex items-center justify-between border-b px-4 py-2.5 text-small font-medium text-muted-foreground">
          <span>전체 {totalCount}건</span>
        </div>
      ) : null}
      <div className="soft-scroll overflow-x-auto">
        <table data-slot="table" className={cn("w-full caption-bottom text-body", className)} {...props} />
      </div>
    </div>
  );
}

export function TableHeader({ className, ...props }: ComponentProps<"thead">) {
  return <thead className={cn("bg-muted/60 [&_tr]:h-11 [&_tr]:border-b", className)} {...props} />;
}

export function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={cn("h-(--row-height) border-b border-border/70 transition-colors hover:bg-accent/60", className)} {...props} />;
}

export function TableHead({ className, ...props }: ComponentProps<"th">) {
  return <th className={cn("px-4 text-left text-small font-semibold whitespace-nowrap text-muted-foreground", className)} {...props} />;
}

export function TableCell({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("px-4 align-middle", className)} {...props} />;
}
