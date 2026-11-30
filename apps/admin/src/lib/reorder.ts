/** 대상 id를 놓은 위치로 옮긴 새 배열. 이동할 수 없으면 null을 돌려준다. */
export function moveId(ids: readonly string[], activeId: string, overId: string): string[] | null {
  if (activeId === overId) return null;
  const fromIndex = ids.indexOf(activeId);
  const toIndex = ids.indexOf(overId);
  if (fromIndex === -1 || toIndex === -1) return null;
  const nextIds = [...ids];
  nextIds.splice(fromIndex, 1);
  nextIds.splice(toIndex, 0, activeId);
  return nextIds;
}
