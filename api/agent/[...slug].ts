/*
  GT-324: the Chatsuki Agent API function.

  One catch-all function serves every /api/agent/* path, so the
  API costs exactly one Vercel function (five total). All logic
  lives in api/_agentCore.ts: Bearer key auth, availability,
  bookings, orders, leads, and the MCP endpoint at /api/agent/mcp.
  See docs/agent-api.md.
*/

import { createAgentHandler } from '../_agentCore.js';

export const maxDuration = 30;

export default createAgentHandler();
