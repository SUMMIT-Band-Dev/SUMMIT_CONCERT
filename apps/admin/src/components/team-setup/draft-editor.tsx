"use client";

import { DndContext, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  swapSingerTitle,
  updateSong,
  updateTeamName,
  type Draft,
  type DraftDay,
  type DraftTeam,
  type DraftSong,
  type DraftIssue,
} from "@/lib/team-setup/draft";
import { TEAM_SETUP_LIMITS } from "@/lib/team-setup/limits";

type OnEdit = (edit: (draft: Draft) => Draft) => void;
interface DraftEditorProps {
  draft: Draft;
  issues: DraftIssue[];
  disabled: boolean;
  onEdit: OnEdit;
}

export function DraftEditor({ draft, issues, disabled, onEdit }: DraftEditorProps) {
  return (
    <section className="grid gap-4">
      <p className="text-sm text-muted-foreground">이 화면에서 고친 내용은 저장되지 않습니다. 반영하기 전에 새로고침하면 사라집니다.</p>
      {issues.length ? (
        <ul role="alert" className="grid gap-1 text-sm text-destructive">
          {issues.map((issue, index) => {
            const dayIndex = draft.findIndex((day) => day.key === issue.dayKey);
            const team = draft[dayIndex]?.teams.find((team) => team.key === issue.teamKey);
            return (
              <li key={index}>
                day{dayIndex + 1} · {team?.teamName.trim() || "새 팀"}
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
    <section className="grid gap-3">
      <h2 className="text-section font-semibold">
        day{index + 1} · {day.sheetName}
      </h2>
      <DndContext
        sensors={sensors}
        onDragEnd={({ active, over }) => {
          if (!disabled && over) onEdit((draft) => moveTeam(draft, day.key, String(active.id), String(over.id)));
        }}
      >
        <SortableContext items={day.teams.map((team) => team.key)} strategy={verticalListSortingStrategy}>
          {day.teams.map((team, index) => (
            <DraftTeamCard
              key={team.key}
              team={team}
              index={index}
              dayKey={day.key}
              draft={draft}
              issues={issues}
              disabled={disabled}
              onEdit={onEdit}
            />
          ))}
        </SortableContext>
      </DndContext>
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => onEdit((draft) => addTeam(draft, day.key, `new-team-${crypto.randomUUID()}`))}
      >
        팀 추가
      </Button>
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
  const teamIssues = issues.filter((issue) => issue.teamKey === team.key && issue.songKey === null);
  const nameInvalid = teamIssues.some((issue) => issue.message.startsWith("팀 이름"));
  const slotsInvalid = teamIssues.some((issue) => issue.message.startsWith("곡"));
  const displayName = team.teamName.trim() || "새 팀";
  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`grid gap-3 rounded-md border bg-background p-4 ${isDragging ? "relative z-10 bg-accent" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          aria-label={`${displayName} 순서 옮기기`}
          className="flex size-7 touch-none items-center justify-center rounded text-muted-foreground hover:bg-muted disabled:opacity-50"
          {...attributes}
          {...listeners}
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
        <span className="font-medium">{index + 1}.</span>
        <StatusBadge tone={badge.warning ? "warning" : "neutral"}>{badge.text}</StatusBadge>
      </div>
      <fieldset disabled={disabled} className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1">
            <Label htmlFor={`${team.key}-name`}>팀명</Label>
            <Input
              id={`${team.key}-name`}
              value={team.teamName}
              aria-invalid={nameInvalid || undefined}
              onChange={(event) => onEdit((draft) => updateTeamName(draft, team.key, event.target.value))}
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor={`${team.key}-slots`}>곡 칸 수</Label>
            <Input
              id={`${team.key}-slots`}
              type="number"
              min={1}
              max={TEAM_SETUP_LIMITS.maxSlots}
              value={Number.isFinite(team.slotCount) ? team.slotCount : ""}
              aria-invalid={slotsInvalid || undefined}
              onChange={(event) => {
                const value = event.target.valueAsNumber;
                onEdit((draft) => setSlotCount(draft, team.key, value));
              }}
            />
          </div>
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${team.key}-day`}>일차 이동</Label>
          <select
            id={`${team.key}-day`}
            value=""
            className="h-9 rounded-md border bg-background px-2 text-sm"
            onChange={(event) => {
              const target = event.target.value;
              if (target) onEdit((draft) => moveTeamToDay(draft, team.key, target));
            }}
          >
            <option value="" disabled>
              다른 일차로 이동
            </option>
            {draft.map((day, index) =>
              day.key !== dayKey ? (
                <option key={day.key} value={day.key}>
                  day{index + 1} · {day.sheetName}
                </option>
              ) : null,
            )}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => onEdit((draft) => swapSingerTitle(draft, team.key))}>
            이 팀 가수↔제목 모두 바꾸기
          </Button>
          <Button type="button" size="sm" variant="destructive" onClick={() => onEdit((draft) => removeTeam(draft, team.key))}>
            팀 삭제
          </Button>
        </div>
      </fieldset>
      <DndContext
        sensors={sensors}
        onDragEnd={({ active, over }) => {
          if (!disabled && over) onEdit((draft) => moveSong(draft, team.key, String(active.id), String(over.id)));
        }}
      >
        <SortableContext items={team.songs.map((song) => song.key)} strategy={verticalListSortingStrategy}>
          {team.songs.map((song, index) => (
            <DraftSongRow key={song.key} song={song} teamKey={team.key} index={index} issues={issues} disabled={disabled} onEdit={onEdit} />
          ))}
        </SortableContext>
      </DndContext>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => onEdit((draft) => addSong(draft, team.key, `new-song-${crypto.randomUUID()}`))}
      >
        곡 추가
      </Button>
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
  const songIssues = issues.filter((issue) => issue.songKey === song.key);
  const bothInvalid = songIssues.some((issue) => issue.message.startsWith("엑셀") || issue.message.startsWith("같은 팀"));
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`grid gap-2 rounded-md border bg-background p-3 ${isDragging ? "relative z-10 bg-accent" : ""}`}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          aria-label={`${song.title.trim() || "새 곡"} 순서 옮기기`}
          className="flex size-7 touch-none items-center justify-center rounded text-muted-foreground hover:bg-muted disabled:opacity-50"
          {...attributes}
          {...listeners}
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
        <span>{index + 1}.</span>
      </div>
      <fieldset disabled={disabled} className="grid gap-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="grid gap-1">
            <Label htmlFor={`${song.key}-singer`}>가수</Label>
            <Input
              id={`${song.key}-singer`}
              value={song.singer}
              aria-invalid={bothInvalid || songIssues.some((issue) => issue.message.startsWith("가수")) || undefined}
              onChange={(event) => onEdit((draft) => updateSong(draft, song.key, "singer", event.target.value))}
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor={`${song.key}-title`}>제목</Label>
            <Input
              id={`${song.key}-title`}
              value={song.title}
              aria-invalid={bothInvalid || songIssues.some((issue) => issue.message.startsWith("곡 제목")) || undefined}
              onChange={(event) => onEdit((draft) => updateSong(draft, song.key, "title", event.target.value))}
            />
          </div>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="subtle" size="sm" onClick={() => onEdit((draft) => swapSingerTitle(draft, teamKey, song.key))}>
            가수↔제목
          </Button>
          <Button type="button" variant="destructive" size="sm" onClick={() => onEdit((draft) => removeSong(draft, song.key))}>
            삭제
          </Button>
        </div>
      </fieldset>
      {song.raw ? <p className="text-sm text-muted-foreground">엑셀 원문: {song.raw}</p> : null}
    </div>
  );
}
