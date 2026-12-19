/**
 * Client-safe receipt URL helper.
 *
 * Public pass links must carry a tenant slug so the API can scope the lookup.
 * The slug is remembered at login (`library_last_slug`); when it is present we
 * include it. Signed pass tokens are added by server-side dispatch only.
 */
export function receiptPath(receiptNo: number | string): string {
  const path = `/receipts/${encodeURIComponent(String(receiptNo))}`;
  if (typeof window === "undefined") return path;
  const slug = localStorage.getItem("library_last_slug");
  return slug ? `${path}?slug=${encodeURIComponent(slug)}` : path;
}

export function receiptAbsoluteUrl(receiptNo: number | string): string {
  if (typeof window === "undefined") return receiptPath(receiptNo);
  return `${window.location.origin}${receiptPath(receiptNo)}`;
}
