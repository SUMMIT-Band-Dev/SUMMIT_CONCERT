"use client";

import { DndContext, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowLeftRight, GripVertical, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import {
  addSong,
  addTeam,
  moveSong,
  moveTeam,
  moveTeamToDay,
  removeSong,
  removeTeam,
  setSlotCount,
  slotBadge,
  swapAllSingerTitle,
  swapSingerTitle,
  updateSong,
  updateTeamName,
  type Draft,
  type DraftDay,
  type DraftIssue,
  type DraftSong,
  type DraftTeam,
} from "@/lib/team-setup/draft";
import { TEAM_SETUP_LIMITS } from "@/lib/team-setup/limits";
import { cn } from "@/lib/utils";

type OnEdit = (edit: (draft: Draft) => Draft) => void;
interface DraftEditorProps {
  draft: Draft;
  issues: DraftIssue[];
  disabled: boolean;
  onEdit: OnEdit;
}

// 곡 한 줄: 손잡이 · 번호 · 가수 · 제목 · 동작(바꾸기·삭제). 열 이름 줄과 같은 칸 구성을 써서 세로로 맞춘다.
const SONG_GRID = "grid grid-cols-[1.5rem_1.5rem_minmax(0,1fr)_minmax(0,1.5fr)_4rem] items-center gap-x-2";
const HANDLE_CLASS =
  "flex size-6 cursor-grab touch-none items-center justify-center rounded text-muted-foreground hover:bg-muted active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50";
const COMPACT_INPUT_CLASS = "h-8 px-2 text-sm md:text-sm";

export function DraftEditor({ draft, issues, disabled, onEdit }: DraftEditorProps) {
  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">이 화면에서 고친 내용은 저장되지 않습니다. 반영하기 전에 새로고침하면 사라집니다.</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          title="모든 팀의 모든 곡에서 가수와 제목을 서로 바꿉니다. 한 번 더 누르면 원래대로 돌아옵니다."
          onClick={() => onEdit((current) => swapAllSingerTitle(current))}
        >
          <ArrowLeftRight aria-hidden="true" />
          전체 곡 가수↔제목 바꾸기
        </Button>
      </div>
      {issues.length ? (
        <ul role="alert" className="grid gap-0.5 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {issues.map((issue, index) => {
            const dayIndex = draft.findIndex((day) => day.key === issue.dayKey);
            const team = issue.teamKey === null ? undefined : draft[dayIndex]?.teams.find((item) => item.key === issue.teamKey);
            return (
              <li key={index}>
                day{dayIndex + 1}
                {issue.teamKey === null ? "" : ` · ${team?.teamName.trim() || "새 팀"}`}
                {issue.cell ? ` · ${issue.cell}` : ""} · {issue.message}
              </li>
            );
          })}
        </ul>
      ) : null}
      {draft.map((day, index) => (
        <DraftDayEditor key={day.key} day={day} index={index} draft={draft} issues={issues} disabled={disabled} onEdit={onEdit} />
      ))}
    </section>
  );
}

interface DayEditorProps extends DraftEditorProps {
  day: DraftDay;
  index: number;
}
function DraftDayEditor({ day, index, draft, issues, disabled, onEdit }: DayEditorProps) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  return (
    <section className="grid gap-2">
      <h2 className="text-section font-semibold">
        day{index + 1} · {day.sheetName} <span className="text-sm font-normal text-muted-foreground">팀 {day.teams.length}개</span>
      </h2>
      <DndContext
        sensors={sensors}
        onDragEnd={({ active, over }) => {
          if (!disabled && over) onEdit((current) => moveTeam(current, day.key, String(active.id), String(over.id)));
        }}
      >
        <SortableContext items={day.teams.map((team) => team.key)} strategy={verticalListSortingStrategy}>
          <div className="grid gap-2">
            {day.teams.map((team, teamIndex) => (
              <DraftTeamCard
                key={team.key}
                team={team}
                index={teamIndex}
                dayKey={day.key}
                draft={draft}
                issues={issues}
                disabled={disabled}
                onEdit={onEdit}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => onEdit((current) => addTeam(current, day.key, `new-team-${crypto.randomUUID()}`))}
        >
          <Plus aria-hidden="true" />팀 추가
        </Button>
      </div>
    </section>
  );
}

interface TeamCardProps extends DraftEditorProps {
  team: DraftTeam;
  index: number;
  dayKey: string;
}
function DraftTeamCard({ team, index, dayKey, draft, issues, disabled, onEdit }: TeamCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: team.key, disabled });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const badge = slotBadge(team);
  const teamFields = new Set(issues.filter((issue) => issue.teamKey === team.key && issue.songKey === null).map((issue) => issue.field));
  const displayName = team.teamName.trim() || "새 팀";
  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("rounded-lg border bg-card p-3", isDragging && "relative z-10 bg-accent")}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          aria-label={`${displayName} 순서 옮기기`}
          className={HANDLE_CLASS}
          {...attributes}
          {...listeners}
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
        <span className="tabular text-sm font-medium">{index + 1}.</span>
        <Input
          aria-label="팀명"
          placeholder="팀명"
          value={team.teamName}
          disabled={disabled}
          aria-invalid={teamFields.has("teamName") || undefined}
          className={cn(COMPACT_INPUT_CLASS, "min-w-40 flex-1 basis-48 font-medium")}
          onChange={(event) => onEdit((current) => updateTeamName(current, team.key, event.target.value))}
        />
        <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
          곡 개수
          <Input
            type="number"
            min={1}
            max={TEAM_SETUP_LIMITS.maxSlots}
            value={Number.isFinite(team.slotCount) ? team.slotCount : ""}
            disabled={disabled}
            aria-invalid={teamFields.has("slotCount") || undefined}
            className={cn(COMPACT_INPUT_CLASS, "w-16")}
            onChange={(event) => {
              const value = event.target.valueAsNumber;
              onEdit((current) => setSlotCount(current, team.key, value));
            }}
          />
        </label>
        <StatusBadge tone={badge.warning ? "warning" : "neutral"}>{badge.text}</StatusBadge>
        {draft.length > 1 ? (
          <select
            aria-label={`${displayName} 일차 이동`}
            value=""
            disabled={disabled}
            className="h-8 cursor-pointer rounded-lg border border-input bg-background px-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            onChange={(event) => {
              const target = event.target.value;
              if (target) onEdit((current) => moveTeamToDay(current, team.key, target));
            }}
          >
            <option value="" disabled>
              일차 이동
            </option>
            {draft.map((day, dayIndex) =>
              day.key !== dayKey ? (
                <option key={day.key} value={day.key}>
                  day{dayIndex + 1} · {day.sheetName}
                </option>
              ) : null,
            )}
          </select>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || team.songs.length === 0}
          title="이 팀의 모든 곡에서 가수와 제목을 서로 바꿉니다"
          onClick={() => onEdit((current) => swapSingerTitle(current, team.key))}
        >
          <ArrowLeftRight aria-hidden="true" />
          가수↔제목
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="destructive"
          disabled={disabled}
          aria-label={`${displayName} 팀 삭제`}
          title="팀 삭제"
          onClick={() => onEdit((current) => removeTeam(current, team.key))}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>

      <div className="mt-2 grid gap-1">
        {team.songs.length > 0 ? (
          <div aria-hidden="true" className={cn(SONG_GRID, "text-caption text-muted-foreground")}>
            <span />
            <span className="text-center">#</span>
            <span>가수</span>
            <span>제목</span>
            <span />
          </div>
        ) : null}
        <DndContext
          sensors={sensors}
          onDragEnd={({ active, over }) => {
            if (!disabled && over) onEdit((current) => moveSong(current, team.key, String(active.id), String(over.id)));
          }}
        >
          <SortableContext items={team.songs.map((song) => song.key)} strategy={verticalListSortingStrategy}>
            {team.songs.map((song, songIndex) => (
              <DraftSongRow key={song.key} song={song} teamKey={team.key} index={songIndex} issues={issues} disabled={disabled} onEdit={onEdit} />
            ))}
          </SortableContext>
        </DndContext>
        <div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => onEdit((current) => addSong(current, team.key, `new-song-${crypto.randomUUID()}`))}
          >
            <Plus aria-hidden="true" />곡 추가
          </Button>
        </div>
      </div>
    </section>
  );
}

interface SongRowProps {
  song: DraftSong;
  teamKey: string;
  index: number;
  issues: DraftIssue[];
  disabled: boolean;
  onEdit: OnEdit;
}
function DraftSongRow({ song, teamKey, index, issues, disabled, onEdit }: SongRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: song.key, disabled });
  const fields = new Set(issues.filter((issue) => issue.songKey === song.key).map((issue) => issue.field));
  const number = index + 1;
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(SONG_GRID, "gap-y-0.5 rounded-md", isDragging && "relative z-10 bg-accent")}
    >
      <button
        type="button"
        disabled={disabled}
        aria-label={`${song.title.trim() || "새 곡"} 순서 옮기기`}
        className={HANDLE_CLASS}
        {...attributes}
        {...listeners}
      >
        <GripVertical aria-hidden="true" className="size-4" />
      </button>
      <span className="tabular text-center text-sm text-muted-foreground">{number}</span>
      <Input
        aria-label={`${number}번 곡 가수`}
        placeholder="가수"
        value={song.singer}
        disabled={disabled}
        aria-invalid={fields.has("singer") || fields.has("song") || undefined}
        className={COMPACT_INPUT_CLASS}
        onChange={(event) => onEdit((current) => updateSong(current, song.key, "singer", event.target.value))}
      />
      <Input
        aria-label={`${number}번 곡 제목`}
        placeholder="제목"
        value={song.title}
        disabled={disabled}
        aria-invalid={fields.has("title") || fields.has("song") || undefined}
        className={COMPACT_INPUT_CLASS}
        onChange={(event) => onEdit((current) => updateSong(current, song.key, "title", event.target.value))}
      />
      <div className="flex gap-1">
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          disabled={disabled}
          aria-label={`${number}번 곡 가수와 제목 바꾸기`}
          title="가수↔제목 바꾸기"
          onClick={() => onEdit((current) => swapSingerTitle(current, teamKey, song.key))}
        >
          <ArrowLeftRight aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          disabled={disabled}
          aria-label={`${number}번 곡 삭제`}
          title="곡 삭제"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => onEdit((current) => removeSong(current, song.key))}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
      {song.raw ? <p className="col-start-3 col-end-6 truncate text-caption text-muted-foreground">엑셀 원문: {song.raw}</p> : null}
    </div>
  );
}
