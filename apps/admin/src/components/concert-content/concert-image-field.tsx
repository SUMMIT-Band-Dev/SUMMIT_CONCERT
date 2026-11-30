"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ErrorState } from "@/components/layout/page-states";
import { ImageUploadControls } from "@/components/common/image-upload-controls";
import { Label } from "@/components/ui/label";
import { CardImageThumb } from "@/components/teams/card-image-thumb";
import { isApiError } from "@/lib/api/errors";
import type { SaveResult } from "@/lib/api/types";
import { CARD_IMAGE_ACCEPT } from "@/lib/teams/card-image";
import { checkConcertImageFile } from "@/lib/concert-content/concert-image";
import { SaveResultNotice } from "./save-result-notice";

/** 이미지 필드와 동영상 필드가 같은 업로드·삭제 흐름을 쓰도록, 달라지는 부분만 갈아 끼운다 */
export interface MediaFieldConfig {
  /** 버튼·안내 문구에 쓰는 이름 ("이미지" | "동영상") */
  noun: string;
  accept: string;
  checkFile: (file: File) => Promise<{ error: string | null }>;
  idleHint: ReactNode;
  renderPreview: (url: string | null, alt: string) => ReactNode;
}

const IMAGE_CONFIG: MediaFieldConfig = {
  noun: "이미지",
  accept: CARD_IMAGE_ACCEPT,
  checkFile: checkConcertImageFile,
  idleHint: "JPEG · PNG · WebP, 2MB 이하. 올리거나 삭제하면 텍스트 저장과 별개로 즉시 반영됩니다.",
  renderPreview: (url, alt) => <CardImageThumb url={url} alt={alt} fit="contain" className="size-36 shrink-0" iconClassName="size-6" />,
};

/** 끝 글자의 받침 유무로 목적격 조사를 고른다 (이미지 → 이미지를, 동영상 → 동영상을) */
function withObjectParticle(word: string): string {
  const last = word.charCodeAt(word.length - 1);
  const hasFinalConsonant = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0;
  return `${word}${hasFinalConsonant ? "을" : "를"}`;
}

interface ConcertImageFieldProps {
  label: string;
  imageUrl: string | null;
  alt: string;
  upload: (file: File) => Promise<SaveResult<unknown>>;
  /** 있으면 올린 파일이 있을 때 '삭제' 버튼이 생긴다 */
  remove?: () => Promise<SaveResult<unknown>>;
  onUploaded: () => void | Promise<unknown>;
  publicPath: string;
  /** 비우면 이미지 필드. 동영상 필드는 PosterVideoField가 넘긴다 */
  media?: MediaFieldConfig;
  /** 삭제 확인 창에 덧붙일 안내(예: 삭제하면 어떻게 보이는지) */
  removeNote?: string;
}

export function ConcertImageField({ label, imageUrl, alt, upload, remove, onUploaded, publicPath, media = IMAGE_CONFIG, removeNote }: ConcertImageFieldProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const selectionVersion = useRef(0);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const mutation = useMutation({
    mutationFn: upload,
    onSuccess: async () => {
      clearSelection();
      await onUploaded();
    },
  });
  const removal = useMutation({
    mutationFn: async () => {
      if (!remove) throw new Error("삭제할 수 없습니다.");
      return remove();
    },
    onSuccess: async () => {
      setConfirmOpen(false);
      await onUploaded();
    },
  });

  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);
  useEffect(
    () => () => {
      selectionVersion.current += 1;
    },
    [],
  );

  function clearSelection() {
    selectionVersion.current += 1;
    setFile(null);
    setPreviewUrl(null);
    setLocalError(null);
    setChecking(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function handleSelect(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    clearSelection();
    mutation.reset();
    removal.reset();
    if (!selected) return;
    const version = selectionVersion.current;
    setChecking(true);
    const { error } = await media.checkFile(selected);
    if (version !== selectionVersion.current) return;
    setChecking(false);
    if (error) {
      setLocalError(error);
      return;
    }
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  }

  const result = mutation.isSuccess ? mutation.data : removal.isSuccess ? removal.data : null;
  const removeErrors = removal.isError ? (isApiError(removal.error) ? removal.error.messages : [removal.error.message]) : undefined;

  return (
    <div className="grid gap-3 rounded-xl border bg-card p-5 shadow-card">
      <Label htmlFor={inputId}>{label}</Label>
      <div className="flex flex-wrap items-start gap-3">
        {media.renderPreview(previewUrl ?? imageUrl, alt)}
        <div className="grid min-w-0 flex-1 content-start gap-2">
          {!imageUrl && !previewUrl ? <p className="text-small text-muted-foreground">등록된 {media.noun} 없음</p> : null}
          <ImageUploadControls
            inputId={inputId}
            inputRef={inputRef}
            accept={media.accept}
            file={file}
            checking={checking}
            uploading={mutation.isPending}
            noun={media.noun}
            hasImage={Boolean(imageUrl)}
            onRemove={remove ? () => setConfirmOpen(true) : undefined}
            removing={removal.isPending}
            idleHint={media.idleHint}
            onSelect={handleSelect}
            onUpload={() => file && mutation.mutate(file)}
            onCancel={clearSelection}
          />
        </div>
      </div>
      {localError ? (
        <p role="alert" className="text-small text-destructive">
          {localError}
        </p>
      ) : null}
      {mutation.isError ? <ErrorState error={mutation.error} /> : null}
      {result ? <SaveResultNotice revalidated={result.revalidated} publicPath={publicPath} /> : null}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open);
          if (!open) removal.reset();
        }}
        title={`${withObjectParticle(media.noun)} 삭제할까요?`}
        description={`'${label}'에 등록된 ${media.noun} 주소를 지웁니다. ${removeNote ?? "공개 사이트에는 바로 반영됩니다."}`}
        confirmLabel="삭제"
        destructive
        pending={removal.isPending}
        errorMessages={removeErrors}
        onConfirm={() => removal.mutate()}
      />
    </div>
  );
}
