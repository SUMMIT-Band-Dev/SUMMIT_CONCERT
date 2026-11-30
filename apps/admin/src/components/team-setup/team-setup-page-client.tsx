"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isApiError } from "@/lib/api/errors";
import {
  applyTeamSetup,
  previewTeamSetup,
  type TeamSetupRequest,
  type TeamSetupPreviewResponse,
  type TeamSetupApplyResponse,
} from "@/lib/api/team-setup";
import { queryKeys } from "@/lib/query-keys";
import { parseCueSheet, type ParsedDay, type CueSheetError } from "@/lib/team-setup/cue-sheet";
import { slotBadge, swapSingerTitle, toTeamSetupRequest } from "@/lib/team-setup/draft";
import { applyErrorMessages } from "@/lib/team-setup/apply-error";
import { SINGER_MAX_LENGTH, SONG_TITLE_MAX_LENGTH, SONG_MESSAGES } from "@/lib/songs/song-schema";
import { TEAM_NAME_MAX_LENGTH, TEAM_MESSAGES } from "@/lib/teams/team-schema";

interface SavedPreview {
  body: TeamSetupRequest;
  preview: TeamSetupPreviewResponse;
}

export function TeamSetupPageClient() {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<ParsedDay[]>([]);
  const [parseErrors, setParseErrors] = useState<CueSheetError[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);
  const [saved, setSaved] = useState<SavedPreview | null>(null);
  // 오류로 서버 미리보기를 무효화한 뒤에도 확인했던 내용과 오류는 대화상자에 남긴다.
  const [confirmation, setConfirmation] = useState<SavedPreview | null>(null);
  const [result, setResult] = useState<TeamSetupApplyResponse | null>(null);
  const [applyErrors, setApplyErrors] = useState<string[]>([]);
  const previewMutation = useMutation({
    mutationFn: async (body: TeamSetupRequest) => ({ body, preview: await previewTeamSetup(body) }),
    onSuccess: setSaved,
  });
  const applyMutation = useMutation({
    mutationFn: (snapshot: SavedPreview) =>
      applyTeamSetup({
        ...snapshot.body,
        expectedDeleteTeamIds: snapshot.preview.deleteTeamIds,
        expectedDeleteSongIds: snapshot.preview.deleteSongIds,
      }),
    onSuccess: (response) => {
      setConfirmation(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.teams });
      setSaved(null);
      setResult(response);
      setApplyErrors([]);
    },
    onError: (error) => {
      setApplyErrors(applyErrorMessages(error));
      if (isApiError(error) && (error.status === 409 || error.kind === "timeout" || error.kind === "network")) setSaved(null);
    },
    retry: false,
  });
  const busy = parsing || previewMutation.isPending || applyMutation.isPending;
  const draftErrors = draft.flatMap((day) =>
    day.teams.flatMap((team) => {
      const errors: string[] = [];
      if (team.slotCount < 1) errors.push(`${day.sheetName} · ${team.teamName}: 곡 칸이 하나 이상 있어야 합니다.`);
      if (team.teamName.length > TEAM_NAME_MAX_LENGTH) errors.push(`${day.sheetName} · ${team.cell}: ${TEAM_MESSAGES.teamNameTooLong}`);
      for (const song of team.songs) {
        if (song.singer.length > SINGER_MAX_LENGTH) errors.push(`${day.sheetName} · ${song.cell}: ${SONG_MESSAGES.singerTooLong}`);
        if (song.title.length > SONG_TITLE_MAX_LENGTH) errors.push(`${day.sheetName} · ${song.cell}: ${SONG_MESSAGES.titleTooLong}`);
      }
      return errors;
    }),
  );
  const parsedDraft = draft.length > 0 && parseErrors.length === 0 && !fileError;
  const validDraft = parsedDraft && draftErrors.length === 0;

  async function loadFile(file: File) {
    if (busy) return;
    setDraft([]);
    setSaved(null);
    setConfirmation(null);
    setResult(null);
    setParseErrors([]);
    setFileError(null);
    setApplyErrors([]);
    previewMutation.reset();
    applyMutation.reset();
    setFileName(file.name);
    setParsing(true);
    try {
      const { default: readWorkbook } = await import("read-excel-file/universal");
      const sheets = await readWorkbook(await file.arrayBuffer());
      const parsed = parseCueSheet(sheets);
      setDraft(parsed.days);
      setParseErrors(parsed.errors);
    } catch {
      setFileError("엑셀(.xlsx) 파일을 읽지 못했습니다. 파일을 확인해 주세요.");
    } finally {
      setParsing(false);
    }
  }

  function swap(dayIndex: number, teamIndex: number, songIndex?: number) {
    if (busy || !parsedDraft) return;
    setDraft((days) => swapSingerTitle(days, dayIndex, teamIndex, songIndex));
    setSaved(null);
    setResult(null);
    previewMutation.reset();
  }

  return (
    <div className="grid gap-6">
      <PageHeader title="팀 세팅" description="공연 큐시트(.xlsx)를 올려 팀·곡·순서를 한 번에 반영합니다." />
      <div className="grid gap-2">
        <Label htmlFor="cue-sheet-file">큐시트 파일</Label>
        <Input
          id="cue-sheet-file"
          type="file"
          accept=".xlsx"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void loadFile(file);
          }}
        />
        {fileName ? <p className="text-sm text-muted-foreground">{fileName}</p> : null}
        {parsing ? <p role="status">큐시트를 읽는 중…</p> : null}
      </div>
      {fileError || parseErrors.length || draftErrors.length ? (
        <ul role="alert" className="grid gap-1 text-sm text-destructive">
          {fileError ? <li>{fileError}</li> : null}
          {parseErrors.map((error, index) => (
            <li key={index}>
              {error.sheetName}
              {error.cell ? ` · ${error.cell}` : ""} · {error.message}
            </li>
          ))}
          {draftErrors.map((error, index) => (
            <li key={`draft-${index}`}>{error}</li>
          ))}
        </ul>
      ) : null}
      {draft.map((day, dayIndex) => (
        <section key={dayIndex} className="grid gap-3">
          <h2 className="text-section font-semibold">
            day{dayIndex + 1} · {day.sheetName}
          </h2>
          {day.teams.map((team, teamIndex) => {
            const badge = slotBadge(team);
            return (
              <div key={teamIndex} className="grid gap-2 rounded-md border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-medium">
                    {teamIndex + 1}. {team.teamName}
                  </h3>
                  <StatusBadge tone={badge.warning ? "warning" : "neutral"}>{badge.text}</StatusBadge>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || !parsedDraft || team.songs.length === 0}
                    onClick={() => swap(dayIndex, teamIndex)}
                  >
                    이 팀 가수↔제목 모두 바꾸기
                  </Button>
                </div>
                <ol className="grid gap-1">
                  {team.songs.map((song, songIndex) => (
                    <li key={songIndex} className="flex flex-wrap items-center gap-2">
                      <span>
                        {songIndex + 1}. {song.singer} - {song.title}
                      </span>
                      <Button
                        size="sm"
                        variant="subtle"
                        disabled={busy || !parsedDraft}
                        onClick={() => swap(dayIndex, teamIndex, songIndex)}
                      >
                        가수↔제목
                      </Button>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </section>
      ))}
      <div className="flex gap-2">
        <Button
          disabled={busy || !validDraft}
          onClick={() => {
            setSaved(null);
            setResult(null);
            setApplyErrors([]);
            previewMutation.mutate(toTeamSetupRequest(draft));
          }}
        >
          {previewMutation.isPending ? "변경 확인 중…" : "변경 미리보기"}
        </Button>
        <Button
          disabled={busy || !validDraft || !saved?.preview.hasChanges}
          onClick={() => {
            setApplyErrors([]);
            setConfirmation(saved);
          }}
        >
          반영
        </Button>
      </div>
      {previewMutation.isError ? (
        <ul role="alert" className="text-sm text-destructive">
          {(isApiError(previewMutation.error) ? previewMutation.error.messages : ["변경 미리보기를 불러오지 못했습니다."]).map(
            (message, index) => (
              <li key={index}>{message}</li>
            ),
          )}
        </ul>
      ) : null}
      {saved ? <ServerPreview preview={saved.preview} /> : null}
      {result ? (
        <div role="status" className="grid gap-2 rounded-md border p-4">
          <p>
            {result.revalidated
              ? "반영했습니다. 공개 사이트 셋리스트에 바로 보입니다."
              : "반영했습니다. 예매하기의 출연진 표시는 최대 1시간 늦게 바뀔 수 있습니다."}
          </p>
          <p>
            생성 팀 {result.summary.createdTeams} · 갱신 팀 {result.summary.updatedTeams} · 삭제 팀 {result.summary.deletedTeams}
          </p>
          <p>
            추가 곡 {result.summary.createdSongs} · 유지 곡 {result.summary.keptSongs} · 삭제 곡 {result.summary.deletedSongs}
          </p>
        </div>
      ) : null}
      <ConfirmDialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null);
        }}
        title="팀 세팅 반영"
        description="아래 내용이 실제 팀 관리·곡 관리 데이터에 반영됩니다. 삭제한 팀·곡과 그 유튜브 링크·앨범 커버는 되돌릴 수 없습니다."
        confirmLabel="반영"
        destructive={!!confirmation && (confirmation.preview.deleteTeamIds.length > 0 || confirmation.preview.deleteSongIds.length > 0)}
        pending={applyMutation.isPending}
        errorMessages={applyErrors}
        onConfirm={() => {
          if (!busy && validDraft && saved && saved === confirmation && saved.preview.hasChanges) applyMutation.mutate(saved);
        }}
      >
        <div className="max-h-[50vh] overflow-y-auto">
          {confirmation ? <ConfirmationDetails preview={confirmation.preview} /> : null}
          {!saved ? <p className="mt-3 text-destructive">대화상자를 닫고 변경 미리보기를 다시 실행해 주세요.</p> : null}
        </div>
      </ConfirmDialog>
    </div>
  );
}

function DeletedTeams({ preview }: { preview: TeamSetupPreviewResponse }) {
  return (
    <section className="grid gap-1">
      <h3 className="font-medium">삭제 예정 팀</h3>
      <ul>
        {preview.deleteTeams.map((team) => (
          <li key={team.teamId}>
            {team.teamName} · {team.day ?? "미배정"} · 소속 곡 {team.songCount}곡 함께 삭제
          </li>
        ))}
      </ul>
    </section>
  );
}

function ServerPreview({ preview }: { preview: TeamSetupPreviewResponse }) {
  return (
    <section className="grid gap-4 rounded-md border p-4">
      <h2 className="text-section font-semibold">변경 미리보기</h2>
      {!preview.hasChanges ? <p>변경 사항이 없습니다.</p> : null}
      {preview.days.map((day) => (
        <section key={day.day} className="grid gap-2">
          <h3>{day.day}</h3>
          {day.teams.map((team, index) => (
            <div key={index} className="grid gap-1">
              <p>
                <StatusBadge tone={team.action === "create" ? "info" : "neutral"}>{team.action === "create" ? "생성" : "갱신"}</StatusBadge>{" "}
                {team.performanceOrder}. {team.teamName}
              </p>
              {team.songsUnwritten ? <p>{team.action === "update" ? "곡 미작성 — 기존 곡 유지" : "곡 미작성 — 곡 없이 팀 생성"}</p> : null}
              <ul>
                {team.songs.map((song, index) => (
                  <li key={index}>
                    {song.action === "keep" ? "유지" : "추가"} · {song.singer ?? "—"} - {song.title}
                  </li>
                ))}
              </ul>
              <ul>
                {team.deleteSongs.map((song) => (
                  <li key={song.songId}>
                    삭제 예정 ·{" "}
                    <s>
                      {song.singer ?? "—"} - {song.title}
                    </s>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
      {preview.deleteTeams.length ? <DeletedTeams preview={preview} /> : null}
      {preview.warnings.length ? (
        <section>
          <h3 className="font-medium">경고</h3>
          <ul className="text-sm text-muted-foreground">
            {preview.warnings.map((warning, index) => (
              <li key={index}>{warning.message}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}

function ConfirmationDetails({ preview }: { preview: TeamSetupPreviewResponse }) {
  const teams = preview.days.flatMap((day) => day.teams);
  const songs = teams.flatMap((team) => team.songs);
  return (
    <div className="grid gap-3 text-sm">
      <p>
        생성 팀 {teams.filter((team) => team.action === "create").length} · 갱신 팀{" "}
        {teams.filter((team) => team.action === "update").length}
      </p>
      <p>
        추가 곡 {songs.filter((song) => song.action === "create").length} · 유지 곡 {songs.filter((song) => song.action === "keep").length}{" "}
        · 삭제 곡 총 {preview.deleteSongIds.length}
      </p>
      {preview.deleteTeams.length ? <DeletedTeams preview={preview} /> : null}
      <section>
        <h3 className="font-medium">유지 팀에서 삭제될 곡</h3>
        <ul>
          {teams.flatMap((team) =>
            team.deleteSongs.map((song) => (
              <li key={song.songId}>
                {team.teamName} · {song.singer ?? "—"} - {song.title}
              </li>
            )),
          )}
        </ul>
      </section>
    </div>
  );
}
