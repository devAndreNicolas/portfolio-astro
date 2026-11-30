import assert from 'node:assert/strict';

assert.equal(process.env.SALES_TELEGRAM_TOKEN, undefined);
assert.equal(process.env.SALES_TEST_DATABASE_URL, undefined);
assert.ok(process.argv.includes('--json'));
console.log(JSON.stringify({ status: 'ok', result: { payloads: [{ text: '{"candidates":[]}' }] } }));
