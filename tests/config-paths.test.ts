import test from 'node:test';
import assert from 'node:assert/strict';
import { isAbsolute, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../src/config/index.js';

// An MCP client spawns the server from its own working directory, usually "/".
// A cwd-relative sqlite path resolved to "/data/gmail-mcp.db" and every initialize
// failed with an opaque -32603, so the client silently fell back to another provider.
const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('sqlite path is absolute and anchored to the installation, not to cwd', () => {
  assert.equal(isAbsolute(config.sqlitePath), true);
  assert.equal(config.sqlitePath.startsWith(packageRoot), true, `${config.sqlitePath} must live under ${packageRoot}`);
  assert.equal(config.sqlitePath.startsWith('/data/'), false, 'must never resolve against the filesystem root');
});

test('the resolved database path survives a cwd change', () => {
  const before = config.sqlitePath;
  const cwd = process.cwd();
  try {
    process.chdir('/');
    assert.equal(config.sqlitePath, before);
  } finally {
    process.chdir(cwd);
  }
});

test('packageRoot points at the project, not at dist', () => {
  assert.equal(config.packageRoot.endsWith('/dist'), false);
  assert.equal(isAbsolute(config.packageRoot), true);
});
