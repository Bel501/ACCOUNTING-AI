import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatGeminiError,
  isDailyQuotaExhausted,
  isTransientGeminiError,
} from './geminiErrors';

test('isDailyQuotaExhausted detects Free Tier PerDay exhaustion and disables retries', () => {
  const dailyErr =
    'ApiError: {"error":{"code":429,"message":"Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20, description: Generate content requests per day limit exceeded on Free Tier.","status":"RESOURCE_EXHAUSTED","details":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"},{"retryDelay":"80421s"}]}}';

  assert.equal(isDailyQuotaExhausted(dailyErr), true);
  assert.equal(isTransientGeminiError(dailyErr), false);

  const formatted = formatGeminiError(new Error(dailyErr));
  assert.equal(formatted.status, 429);
  assert.ok(formatted.message.includes('Settings > Secrets'));
  assert.ok(formatted.message.includes('journalier'));
});

test('isTransientGeminiError still retries short 503 and per-minute 429 bursts', () => {
  assert.equal(isTransientGeminiError('503 UNAVAILABLE high demand'), true);
  assert.equal(isTransientGeminiError('429 RESOURCE_EXHAUSTED retryDelay: 5s'), true);

  const formatted = formatGeminiError(new Error('503 UNAVAILABLE'));
  assert.equal(formatted.status, 503);
});

test('isTransientGeminiError detects AbortError and 504 DEADLINE_EXCEEDED and formats them in French', () => {
  assert.equal(isTransientGeminiError('This operation was aborted'), true);
  const abortFormatted = formatGeminiError(new Error('This operation was aborted'));
  assert.equal(abortFormatted.status, 500);
  assert.ok(abortFormatted.message.includes('expiré'));

  const deadlineErr =
    '{"error":{"code":504,"message":"Deadline expired before operation could complete.","status":"DEADLINE_EXCEEDED"}}';
  assert.equal(isTransientGeminiError(deadlineErr), true);
  const deadlineFormatted = formatGeminiError(new Error(deadlineErr));
  assert.equal(deadlineFormatted.status, 500);
  assert.ok(deadlineFormatted.message.includes('expiré'));
});
