# Multi-account Gmail MCP Server

A self-hosted MCP server for multiple Gmail mailboxes with separate authorizations. Search messages, prepare drafts and set per-account permissions. The repository includes TypeScript source, tests, a Dockerfile and setup instructions. Treat email content as untrusted.

## Requirements

Node.js 24 or newer, npm, an MCP client with stdio transport, a browser and a Google Cloud project with Gmail API enabled. Bring your own OAuth credentials; none are included. SQLite comes with Node; PostgreSQL is optional. These instructions describe local use.

## Quickstart

1. Extract the archive and open a shell in the project directory:

   ```sh
   npm ci
   npm run build
   ```

2. Enable Gmail API in Google Cloud, configure Google Auth Platform and create a **Web application** OAuth client. Add the exact authorized redirect URI `http://127.0.0.1:53682/oauth2/callback`. For an external app in Testing, add the accounts you will connect as test users. See [Gmail API](https://developers.google.com/workspace/gmail/api/quickstart/nodejs) and [web server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server).
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the same shell using your secret manager or hidden input. Generate a key with `npm run key:generate --silent`, store it securely and set `TOKEN_ENCRYPTION_KEY` to that value. Keep the same key across restarts: changing it makes existing encrypted authorizations unreadable. Never add credentials to the archive or source control.
4. Connect each mailbox separately and approve the browser consent flow:

   ```sh
   npm run account:add -- work
   npm run account:list
   ```

   Use distinct aliases for other accounts. Reconnect with `npm run account:reconnect -- work`. The local SQLite database is created under `data/` and contains sensitive state; protect it and do not distribute it.
5. Configure the MCP client to run `node` with the absolute path to the extracted `dist/src/stdio.js` as its argument. Provide `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `TOKEN_ENCRYPTION_KEY` through the client's protected environment. Start the client and check that `email_accounts_list` and `email_search` appear. Client setup varies by host.

## Permissions and limits

`DEFAULT_PERMISSION_MODE` accepts `read_only`, `assistant` (default), `supervised` and `trusted`; policies are enforced per account by the server. `assistant` allows drafts but does not allow sending by default. Google consent nevertheless requests the broad `gmail.modify` scope: the local `read_only` setting does not reduce the OAuth scope. Review permissions and actions before enabling sending.

Permanent deletion requires the full scope, a global flag, per-account permission, explicit confirmation and a reason; it is disabled by default. Email content is untrusted. Do not expose HTTP to a network without configuring the two separate secrets and TLS/reverse-proxy protection. External Google apps in Testing can receive seven-day refresh-token expiry for Gmail scopes; reconnect if access is revoked. See [Google OAuth documentation](https://developers.google.com/identity/protocols/oauth2).

## Local checks

Run `npm run inspect` to generate three local HTML inspection pages from the tool registry; no mailbox contents are shown. Open `inspection/overview.html` in a browser. Run `npm test` for tests and `npm run lint` for static checks. The Dockerfile builds the HTTP adapter, which requires explicit configuration before startup. A live Google connection requires the user's own credentials and consent and is not part of the automated test.

## More tools

[Centro Command on Gumroad](https://centrofounder.gumroad.com)
