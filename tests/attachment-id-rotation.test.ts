import test from 'node:test';
import assert from 'node:assert/strict';
import { GmailService } from '../src/gmail/service.js';

const account = { id: '11111111-1111-4111-8111-111111111111', email: 'me@example.com', alias: 'personal', displayName: 'personal', status: 'active' as const, scopes: [], createdAt: '', updatedAt: '', lastSuccessfulApiCall: null };

// Gmail returns a DIFFERENT attachmentId on every users.messages.get for the same message,
// while the previously issued id stays valid for users.messages.attachments.get.
function rotatingApi(bytes: string) {
  let calls = 0;
  return {
    users: {
      messages: {
        get: async () => {
          calls++;
          return { data: { id: 'm1', threadId: 't1', internalDate: '100', labelIds: ['INBOX'], snippet: '', payload: { mimeType: 'multipart/mixed', headers: [{ name: 'Subject', value: 'With attachment' }], parts: [{ mimeType: 'application/pdf', filename: 'Invoice.pdf', body: { attachmentId: `ROTATED-ID-${calls}`, size: bytes.length } }] } } };
        },
        attachments: { get: async () => ({ data: { data: Buffer.from(bytes, 'utf8').toString('base64url') } }) }
      }
    }
  };
}

function service(api: unknown) {
  const accounts: any = { resolve: async () => account, repo: { touchSuccess: async () => {} } };
  const permissions: any = { assert: async () => {} };
  const clients: any = { forAccount: async () => api, markFailure: async (_a: any, e: any) => { throw e; } };
  return new GmailService(accounts, permissions, clients);
}

test('attachment download survives Gmail rotating attachmentId between calls', async () => {
  const g = service(rotatingApi('PDFBYTES'));
  const listed = await g.listAttachments({ account_alias: 'personal' }, { message_id: 'm1' });
  const staleId = String(listed.attachments[0]!.attachmentId);

  // A second listing issues a different id for the same attachment.
  const relisted = await g.listAttachments({ account_alias: 'personal' }, { message_id: 'm1' });
  assert.notEqual(String(relisted.attachments[0]!.attachmentId), staleId);

  // The stale id must still download, and metadata must still resolve.
  const got: any = await g.getAttachment({ account_alias: 'personal' }, { message_id: 'm1', attachment_id: staleId, include_content_base64: true });
  assert.equal(got.size, 8);
  assert.equal(got.filename, 'Invoice.pdf');
  assert.equal(got.mimeType, 'application/pdf');
  assert.equal(got.metadataResolved, true);
  assert.equal(Buffer.from(got.content_base64, 'base64').toString('utf8'), 'PDFBYTES');
  assert.equal(got.trust, 'UNTRUSTED_EXTERNAL_CONTENT');
});

test('attachment content is withheld unless explicitly requested', async () => {
  const g = service(rotatingApi('PDFBYTES'));
  const listed = await g.listAttachments({ account_alias: 'personal' }, { message_id: 'm1' });
  const got: any = await g.getAttachment({ account_alias: 'personal' }, { message_id: 'm1', attachment_id: String(listed.attachments[0]!.attachmentId) });
  assert.equal(got.content_base64, undefined);
  assert.equal(got.size, 8);
});

test('a genuinely missing attachment still fails with ATTACHMENT_NOT_FOUND', async () => {
  const api: any = { users: { messages: { get: async () => ({ data: { id: 'm1', threadId: 't1', internalDate: '1', labelIds: [], payload: { headers: [] } } }), attachments: { get: async () => { const e: any = new Error('not found'); e.response = { status: 404 }; throw e; } } } } };
  const g = service(api);
  await assert.rejects(
    () => g.getAttachment({ account_alias: 'personal' }, { message_id: 'm1', attachment_id: 'nope' }),
    (e: any) => e.code === 'ATTACHMENT_NOT_FOUND'
  );
});
