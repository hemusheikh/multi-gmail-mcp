import test from 'node:test';
import assert from 'node:assert/strict';
import { SqliteAdapter } from '../src/db/sqlite.js';
import { migrate } from '../src/db/migrations.js';
import { AccountRepository } from '../src/accounts/repository.js';
import { AccountService } from '../src/accounts/service.js';

async function svc() {
  const db = new SqliteAdapter(':memory:');
  await migrate(db);
  const repo = new AccountRepository(db);
  return { db, repo, accounts: new AccountService(repo) };
}
const base = { displayName: 'x', scopes: ['https://www.googleapis.com/auth/gmail.modify'], refreshTokenEnc: 'v1.a.b.c' };

test('re-authorising a connected mailbox keeps its alias instead of silently renaming it', async () => {
  const { db, repo, accounts } = await svc();
  const first = await accounts.createRecord({ ...base, email: 'business-account@example.com', alias: 'finance' });
  assert.equal(first.alias, 'finance');

  // Operator picks the SAME Google account again while asking for a new alias.
  const again = await accounts.createRecord({ ...base, email: 'business-account@example.com', alias: 'legal' });
  assert.equal(again.id, first.id, 'must reuse the existing account, not create a second one');
  assert.equal(again.alias, 'finance', 'existing alias must survive re-authorisation');
  assert.equal((await repo.count()), 1, 'no duplicate account row');
  assert.equal((await repo.getByAlias('legal')), undefined, 'requested alias must not be applied');
  await db.close();
});

test('re-authorisation does not reset an existing permission mode', async () => {
  const { db, repo, accounts } = await svc();
  const a = await accounts.createRecord({ ...base, email: 'business-account@example.com', alias: 'finance' });
  await accounts.setPermissions({ account_alias: 'finance' }, 'read_only', {});
  await accounts.createRecord({ ...base, email: 'business-account@example.com', alias: 'finance' });
  assert.equal((await repo.getPermissions(a.id))?.mode, 'read_only', 're-auth must not escalate permissions');
  await db.close();
});

test('explicit rename is still the supported way to change an alias', async () => {
  const { db, repo, accounts } = await svc();
  await accounts.createRecord({ ...base, email: 'business-account@example.com', alias: 'finance' });
  const renamed = await accounts.rename({ account_alias: 'finance' }, 'business-account');
  assert.equal(renamed.alias, 'business-account');
  assert.equal((await repo.count()), 1);
  await db.close();
});

test('a genuinely new mailbox still gets the requested alias', async () => {
  const { db, repo, accounts } = await svc();
  await accounts.createRecord({ ...base, email: 'one@example.com', alias: 'personal' });
  const second = await accounts.createRecord({ ...base, email: 'two@example.com', alias: 'business' });
  assert.equal(second.alias, 'business');
  assert.equal((await repo.count()), 2);
  await db.close();
});
