import test from 'node:test';
import assert from 'node:assert/strict';
import { safeParseJsonResponse } from './aiClient.ts';

test('safeParseJsonResponse detects HTML <!doctype responses without throwing SyntaxError', async () => {
  const htmlRes = new Response('<!doctype html><html><body>SPA</body></html>', {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });

  await assert.rejects(
    () => safeParseJsonResponse(htmlRes, '/api/ai/reconcile'),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.ok(!err.message.includes("Unexpected token '<'"));
      assert.ok(err.message.includes('HTML'));
      return true;
    }
  );
});

test('safeParseJsonResponse parses valid JSON payloads cleanly', async () => {
  const jsonRes = new Response(JSON.stringify({ ok: true, toolsCount: 8 }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

  const data = await safeParseJsonResponse<{ ok: boolean; toolsCount: number }>(
    jsonRes,
    '/api/ai/reconcile'
  );
  assert.equal(data.ok, true);
  assert.equal(data.toolsCount, 8);
});
