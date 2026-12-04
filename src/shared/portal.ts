export const AVIS_ORIGIN = "https://avis2.taxes.gov.az";

export function isAvisUrl(value: string): boolean {
  try {
    return new URL(value).origin === AVIS_ORIGIN;
  } catch {
    return false;
  }
}

export function isTasksUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.origin === AVIS_ORIGIN &&
      (url.pathname === "/member/tasks" ||
        url.pathname.startsWith("/member/tasks/"))
    );
  } catch {
    return false;
  }
}
