import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLeadRow,
  canOfferOrder,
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

test('GT-291: a typical legitimate lead produces the exact row the builder has always produced', () => {
  assert.deepEqual(buildLeadRow(LEAD, 'en'), {
    name: 'Marco Santos',
    mobile: '09175550148',
    business_type: 'cafe',
    schedule: 'Saturday 3 PM',
    language: 'en',
    source: 'site-widget',
  });
});

test('GT-291: overlong name, business_type, and schedule are truncated to the policy caps', () => {
  const row = buildLeadRow(
    {
      name: 'N'.repeat(150),
      mobile: '09175550148',
      businessType: 'B'.repeat(200),
      schedule: 'S'.repeat(300),
    },
    'en',
  );
  assert.equal(row.name, 'N'.repeat(120));
  assert.equal(row.business_type, 'B'.repeat(120));
  assert.equal(row.schedule, 'S'.repeat(160));
  assert.equal(row.name?.length, 120);
  assert.equal(row.business_type?.length, 120);
  assert.equal(row.schedule?.length, 160);
});

test('GT-291: a mobile with letters and junk characters is cleaned to the allowed set', () => {
  assert.equal(buildLeadRow({ mobile: '09#17@555$0148' }, 'en').mobile, '09175550148');
  assert.equal(
    buildLeadRow({ mobile: 'call +63 (917) 555-0148 now' }, 'en').mobile,
    ' +63 (917) 555-0148 ',
  );
  assert.equal(
    buildLeadRow({ mobile: '0917555014809175550148091755501480917' }, 'en').mobile,
    '09175550148091755501480917555014',
  );
});

test('GT-291: a mobile that cleans to fewer than 7 characters becomes null', () => {
  assert.equal(buildLeadRow({ mobile: 'ab12' }, 'en').mobile, null);
  assert.equal(buildLeadRow({ mobile: 'call me' }, 'en').mobile, null);
  assert.equal(buildLeadRow({ mobile: '123 456' }, 'en').mobile, '123 456');
});

test('GT-291: deliverLead still returns sent, with the fake client receiving the capped row', async () => {
  const { client, calls } = fakeClient(null);
  const outcome = await deliverLead(
    {
      name: 'N'.repeat(150),
      mobile: '09#17@555$0148',
      businessType: 'B'.repeat(200),
      schedule: 'S'.repeat(300),
    },
    'tl',
    client,
  );
  assert.equal(outcome, 'sent');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.table, 'leads');
  assert.deepEqual(calls[0]?.row, {
    name: 'N'.repeat(120),
    mobile: '09175550148',
    business_type: 'B'.repeat(120),
    schedule: 'S'.repeat(160),
    language: 'tl',
    source: 'site-widget',
  });
});

test('GT-302: canOfferOrder gates the setup order offer on delivery success', () => {
  assert.equal(canOfferOrder('sent'), true);
  assert.equal(canOfferOrder('not-sent'), false);
});
