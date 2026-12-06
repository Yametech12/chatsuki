import type { SupabaseClient } from '@supabase/supabase-js';

/*
  GT-331: dashboard-side administration of Agent API keys
  (database/021 creates the table, database/022 scopes it to the
  owning business). A key belongs to exactly one business; the
  signed-in owner creates and revokes keys for their own business
  from the dashboard's AI Agent Access section.

  Key safety contract, mirrored by 022:
  - Keys are generated here, in the browser, from crypto randomness.
    A key is never typed by the user or derived from anything.
  - Only the SHA-256 hash of the raw key is ever sent to or stored
    in the database (key_hash). The raw key is returned to the
    caller exactly once, at creation, and the list query below
    never selects key_hash.
  - Revocation is an update that stamps revoked_at; rows are never
    deleted, so a revoked key's audit history survives.
  - The Agent API (api/_agentCore.ts) authenticates with the
    service role by the same SHA-256 hex, so the hash produced here
    must match Node's createHash('sha256') hex exactly. The test
    vector in agentKeys.test.ts pins that equivalence.
*/

export interface AgentApiKeyRow {
  id: string;
  label: string | null;
  created_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
}

/* The only columns the dashboard ever reads. key_hash is excluded
   on purpose: nothing in the UI needs it, so it never leaves the
   database after the insert that stores it. */
export const AGENT_KEY_PUBLIC_COLUMNS =
  'id, label, created_at, revoked_at, last_used_at';

const KEY_PREFIX = 'ck_';
const KEY_BODY_LENGTH = 48;
const KEY_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
/*
  Rejection sampling bound: 62 * 4 = 248, so bytes 0 to 247 map onto
  the 62-character alphabet with every character equally likely;
  bytes 248 to 255 are drawn again instead of skewing the modulo.
*/
const KEY_REJECTION_LIMIT = 248;

export function generateAgentKey(): string {
  let body = '';
  while (body.length < KEY_BODY_LENGTH) {
    const bytes = new Uint8Array(KEY_BODY_LENGTH);
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (body.length >= KEY_BODY_LENGTH) break;
      if (byte >= KEY_REJECTION_LIMIT) continue;
      body += KEY_ALPHABET[byte % KEY_ALPHABET.length];
    }
  }
  return `${KEY_PREFIX}${body}`;
}

export async function hashAgentKey(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(raw),
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function throwIfError(error: unknown): void {
  if (error) throw error;
}

export async function listAgentKeys(
  client: SupabaseClient,
  businessId: string,
): Promise<AgentApiKeyRow[]> {
  const { data, error } = await client
    .from('agent_api_keys')
    .select(AGENT_KEY_PUBLIC_COLUMNS)
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });
  throwIfError(error);
  return (data ?? []) as AgentApiKeyRow[];
}

export interface CreatedAgentKey {
  key: AgentApiKeyRow;
  /* The raw key, shown to the owner once. Never stored anywhere. */
  rawKey: string;
}

export async function createAgentKey(
  client: SupabaseClient,
  businessId: string,
  label?: string | null,
): Promise<CreatedAgentKey> {
  const rawKey = generateAgentKey();
  const keyHash = await hashAgentKey(rawKey);
  const trimmed = label?.trim();
  const { data, error } = await client
    .from('agent_api_keys')
    .insert({
      business_id: businessId,
      key_hash: keyHash,
      label: trimmed ? trimmed : null,
    })
    .select(AGENT_KEY_PUBLIC_COLUMNS)
    .single();
  throwIfError(error);
  return { key: data as AgentApiKeyRow, rawKey };
}

export async function revokeAgentKey(
  client: SupabaseClient,
  id: string,
): Promise<AgentApiKeyRow> {
  const { data, error } = await client
    .from('agent_api_keys')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', id)
    .select(AGENT_KEY_PUBLIC_COLUMNS)
    .single();
  throwIfError(error);
  return data as AgentApiKeyRow;
}
