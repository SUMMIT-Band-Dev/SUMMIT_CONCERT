"use client";

import type { ChangeEvent, ReactNode, RefObject } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ImageUploadControlsProps {
  /** 숨은 파일 입력의 id. 필드 제목(Label)의 htmlFor와 맞춘다 */
  inputId: string;
  inputRef: RefObject<HTMLInputElement | null>;
  accept: string;
  /** 검사를 통과해 업로드를 기다리는 파일. 없으면 "이미지 업로드" 버튼 하나만 보인다 */
  file: File | null;
  /** 고른 파일을 확인하는 중 */
  checking?: boolean;
  /** 업로드 요청 중 */
  uploading: boolean;
  /** 선택한 파일 이름 옆에 붙일 설명(예: 파일 크기) */
  fileDetail?: string;
  /** 파일을 고르기 전 안내(형식·크기 제한 등) */
  idleHint: ReactNode;
  size?: "default" | "sm";
  onSelect: (event: ChangeEvent<HTMLInputElement>) => void;
  onUpload: () => void;
  onCancel: () => void;
}

/**
 * 이미지 업로드 컨트롤. 단계마다 눌러야 하는 버튼이 **하나**만 보인다.
 *
 * 1. 파일을 고르기 전: "이미지 업로드" 버튼 하나(누르면 파일 선택 창이 열린다)
 * 2. 파일을 고른 뒤: 미리보기와 함께 "업로드"·"취소" (올리기 전에는 서버·공개 사이트에 아무것도 쓰지 않는다)
 *
 * 예전에는 "파일 선택" 입력과 꺼진 "이미지 업로드" 버튼이 동시에 보여 둘이 같은 기능처럼 보였다.
 * 업로드는 저장소에 쓰는 동작이라 파일을 고르자마자 올리지는 않는다(실수로 공개 이미지를 바꾸지 않도록).
 */
export function ImageUploadControls({
  inputId,
  inputRef,
  accept,
  file,
  checking = false,
  uploading,
  fileDetail,
  idleHint,
  size = "default",
  onSelect,
  onUpload,
  onCancel,
}: ImageUploadControlsProps) {
  return (
    <div className="grid gap-2">
      {/* 파일 선택 창을 여는 입력. 눈에 보이는 버튼이 대신 연다 */}
      <input ref={inputRef} id={inputId} type="file" accept={accept} className="hidden" disabled={uploading} onChange={onSelect} />
      {file ? (
        <>
          <p className="break-all text-small">
            <span className="text-muted-foreground">선택한 파일</span> {file.name}
            {fileDetail ? <span className="text-muted-foreground"> ({fileDetail})</span> : null}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size={size} disabled={uploading} onClick={onUpload}>
              <Upload aria-hidden="true" />
              {uploading ? "업로드 중…" : "업로드"}
            </Button>
            <Button type="button" size={size} variant="ghost" disabled={uploading} onClick={onCancel}>
              취소
            </Button>
          </div>
          <p className="text-caption text-muted-foreground">미리보기입니다. &lsquo;업로드&rsquo;를 눌러야 실제로 반영됩니다.</p>
        </>
      ) : (
        <>
          <div>
            <Button type="button" size={size} disabled={uploading || checking} onClick={() => inputRef.current?.click()}>
              <Upload aria-hidden="true" />
              {checking ? "파일 확인 중…" : "이미지 업로드"}
            </Button>
          </div>
          <p className="text-caption text-muted-foreground">{idleHint}</p>
        </>
      )}
    </div>
  );
}
