/*
  GT-303: client for POST /api/pilot, the server endpoint that
  records a pilot (or regular) confirmation on the subscriptions
  row. Never throws: every failure shape collapses to
  { ok: false, status }, with status 0 for a network-level throw,
  so the dashboard can fall back to its direct write path.
*/

export type ConfirmPilotResult =
  | { ok: true; subscription: unknown }
  | { ok: false; status: number };

export async function confirmPilotViaApi(
  deps: { fetchFn: typeof fetch; apiBase?: string },
  accessToken: string,
  businessId: string,
  plan: 'pilot' | 'regular',
): Promise<ConfirmPilotResult> {
  let response: Response;
  try {
    response = await deps.fetchFn(`${deps.apiBase ?? ''}/api/pilot`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ businessId, plan }),
    });
  } catch {
    return { ok: false, status: 0 };
  }
  if (response.status !== 200) {
    return { ok: false, status: response.status };
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false, status: response.status };
  }
  if (!body || typeof body !== 'object' || !(body as { ok?: unknown }).ok) {
    return { ok: false, status: response.status };
  }
  return {
    ok: true,
    subscription: (body as { subscription?: unknown }).subscription ?? null,
  };
}
