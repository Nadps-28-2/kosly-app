export const VERCEL_CHECKPOINT_MESSAGE =
  "Akses diblokir oleh Vercel Security Checkpoint (403). Muat ulang halaman atau coba lagi dari jaringan lain / mode Incognito.";

export function isVercelCheckpointResponse(
  response: Response,
  bodyText: string
): boolean {
  if (response.status !== 403) return false;
  const mitigated = response.headers
    .get("x-vercel-mitigated")
    ?.toLowerCase();
  if (mitigated === "challenge") return true;
  return /security checkpoint|vercel security checkpoint|request blocked|just a moment/i.test(
    bodyText
  );
}
