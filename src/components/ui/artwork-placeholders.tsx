export function SquareGrayArtwork() {
  return (
    <div className="flex h-full w-full items-center justify-center rounded-[8px] bg-[#d9d9d9]">
      <div className="h-[34%] w-[34%] rounded-full bg-[#bcbcbc]" />
    </div>
  );
}

/**
 * 카드 이미지가 아직 없는 팀의 대체 카드.
 * 팀명과 곡 목록을 넘기면 플레이리스트 카드처럼 보여 주고, 아무것도 넘기지 않으면(모달의 작은 표지) 단순한 표지만 그린다.
 */
export function DummyPosterArtwork({
  title,
  tracks = [],
}: {
  title?: string;
  tracks?: ReadonlyArray<{ title: string; artist: string }>;
}) {
  if (!title) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-[8px] bg-linear-to-br from-[#3b3f9e] via-[#6b3fa0] to-[#d4506f]">
        <div className="h-[24%] w-[24%] rounded-full bg-white/25" />
      </div>
    );
  }
  const shown = tracks.slice(0, 6);
  return (
    <div className="flex h-full w-full flex-col rounded-[8px] bg-linear-to-br from-[#3b3f9e] via-[#6b3fa0] to-[#d4506f] px-4 pb-14 pt-14 text-left">
      <p className="break-words text-[15px] font-semibold leading-snug text-white">Team | {title}</p>
      {shown.length > 0 ? (
        <ol className="mt-4 grid gap-2.5">
          {shown.map((track, index) => (
            <li key={index} className="flex gap-2.5 leading-tight">
              <span className="w-4 shrink-0 text-[13px] text-white/60">{index + 1}</span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium text-white">{track.title}</span>
                <span className="block truncate text-[11px] text-white/65">{track.artist}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-6 text-[12px] text-white/70">등록된 곡이 없습니다.</p>
      )}
    </div>
  );
}
