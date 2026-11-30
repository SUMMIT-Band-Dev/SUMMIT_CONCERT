import * as React from "react"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-(--control-height) w-full min-w-0 rounded-lg border border-input bg-card px-3 py-1 text-base shadow-control transition-[border-color,box-shadow] outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        // 파일 입력: 안쪽 "파일 선택" 버튼을 눌러야 하는 버튼으로 보이게 채우고, 입력란 전체에서 클릭 커서를 보여 준다
        type === "file" &&
          "cursor-pointer py-1 pl-1.5 file:mr-3 file:h-7 file:cursor-pointer file:rounded-md file:bg-primary file:px-3 file:text-sm file:font-medium file:text-primary-foreground hover:bg-muted/50 hover:file:bg-primary-hover",
        className
      )}
      {...props}
    />
  )
}

export { Input }
