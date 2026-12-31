import { isVercelCheckpointResponse } from "@/lib/vercel-checkpoint";

export type SessionRoleFetchResult = {
  ok: boolean;
  status: number;
  checkpoint: boolean;
  json: {
    success?: boolean;
    error?: string;
    code?: string;
    user?: {
      id?: string;
      name?: string;
      email?: string;
      role?: string;
      isAdmin?: boolean;
    };
  };
};

let inFlight: Promise<SessionRoleFetchResult> | null = null;

export function fetchSessionRole(force = false): Promise<SessionRoleFetchResult> {
  if (!force && inFlight) return inFlight;

  const request = fetch("/api/auth/session-role")
    .then(async (response) => {
      const bodyText = await response.text().catch(() => "");
      const checkpoint = isVercelCheckpointResponse(response, bodyText);
      let json: SessionRoleFetchResult["json"] = {};
      try {
        json = bodyText ? JSON.parse(bodyText) : {};
      } catch {
        json = {
          success: false,
          error: "Respons peran sesi tidak valid.",
          code: "INVALID_SESSION_ROLE_RESPONSE",
        };
      }
      return {
        ok: response.ok,
        status: response.status,
        checkpoint,
        json,
      };
    })
    .catch(() => ({
      ok: false,
      status: 0,
      checkpoint: false,
      json: {
        success: false,
        error: "Permintaan peran sesi gagal diproses.",
        code: "SESSION_ROLE_NETWORK_ERROR",
      },
    }));

  inFlight = request;
  void request.finally(() => {
    if (inFlight === request) inFlight = null;
  });
  return request;
}
