import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLeadRow,
  deliverLead,
  type LeadInsertClient,
  type LeadRow,
} from './leadDelivery';
import type { LeadData } from '../utils/siteBot';

const LEAD: LeadData = {
  name: 'Marco Santos',
  mobile: '09175550148',
  businessType: 'cafe',
  schedule: 'Saturday 3 PM',
};

function fakeClient(error: unknown): { client: LeadInsertClient; calls: Array<{ table: string; row: LeadRow }> } {
  const calls: Array<{ table: string; row: LeadRow }> = [];
  const client: LeadInsertClient = {
    from: (table: string) => ({
      insert: async (row: LeadRow) => {
        calls.push({ table, row });
        return { error };
      },
    }),
  };
  return { client, calls };
}

test('buildLeadRow maps the lead onto the leads table columns', () => {
  assert.deepEqual(buildLeadRow(LEAD, 'en'), {
    name: 'Marco Santos',
    mobile: '09175550148',
    business_type: 'cafe',
    schedule: 'Saturday 3 PM',
    language: 'en',
    source: 'site-widget',
  });
  assert.deepEqual(buildLeadRow({}, 'tl'), {
    name: null,
    mobile: null,
    business_type: null,
    schedule: null,
    language: 'tl',
    source: 'site-widget',
  });
});

test('deliverLead reports sent when the insert succeeds, with the full row', async () => {
  const { client, calls } = fakeClient(null);
  const outcome = await deliverLead(LEAD, 'tl', client);
  assert.equal(outcome, 'sent');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.table, 'leads');
  assert.deepEqual(calls[0]?.row, buildLeadRow(LEAD, 'tl'));
});

test('deliverLead reports not-sent when the insert returns an error', async () => {
  const { client } = fakeClient({ code: '42501', message: 'permission denied' });
  assert.equal(await deliverLead(LEAD, 'en', client), 'not-sent');
});

test('deliverLead reports not-sent when the request itself throws', async () => {
  const client: LeadInsertClient = {
    from: () => ({
      insert: async () => {
        throw new Error('network down');
      },
    }),
  };
  assert.equal(await deliverLead(LEAD, 'en', client), 'not-sent');
});

test('deliverLead reports not-sent when Supabase is unconfigured (null client)', async () => {
  assert.equal(await deliverLead(LEAD, 'en', null), 'not-sent');
});
