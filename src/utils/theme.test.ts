import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveInitialTheme, toggleThemeMode } from './theme';

test('resolveInitialTheme defaults to dark and respects stored light mode', () => {
  assert.equal(resolveInitialTheme(null), 'dark');
  assert.equal(resolveInitialTheme(undefined), 'dark');
  assert.equal(resolveInitialTheme('dark'), 'dark');
  assert.equal(resolveInitialTheme('unexpected'), 'dark');
  assert.equal(resolveInitialTheme('light'), 'light');
});

test('toggleThemeMode switches cleanly between dark and light', () => {
  assert.equal(toggleThemeMode('dark'), 'light');
  assert.equal(toggleThemeMode('light'), 'dark');
});
