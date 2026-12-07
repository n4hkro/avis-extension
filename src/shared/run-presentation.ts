export function runOutcome(
  summary: Record<string, unknown> | null,
): "success" | "error" | "stopped" | null {
  if (!summary) return null;
  if (summary.outcome === "stopped") return "stopped";
  if (
    summary.outcome === "error" ||
    summary.haltedOnTask ||
    Number(summary.taskErrors ?? 0) > 0 ||
    Number(summary.fileErrors ?? 0) > 0
  )
    return "error";
  return "success";
}

export function summaryText(summary: Record<string, unknown>): string {
  const outcome = runOutcome(summary);
  const prefix =
    outcome === "stopped"
      ? "Emal dayandırıldı"
      : outcome === "error"
        ? summary.completedWithErrors === true
          ? "Emal xətalarla tamamlandı"
          : "Emal xəta ilə dayandı"
        : "Emal tamamlandı";
  const skipped = Number(summary.skippedInProgress ?? 0);
  return `${prefix}: ${Number(summary.processedTasks ?? 0)} bildiriş, ${Number(summary.filesDownloadedCompleted ?? summary.filesDownloadedTriggered ?? 0)} fayl, ${Number(summary.taskErrors ?? 0)} tapşırıq xətası, ${Number(summary.fileErrors ?? 0)} fayl xətası.${skipped > 0 ? ` ${skipped} bildiriş serverdə emal olunduğu üçün ötürüldü.` : ""}`;
}
