import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { buildMcpServer } from './mcp/server.js';
import { config } from './config/index.js';
import { log } from './logging.js';

// MCP clients surface a failed initialize only as "Internal server error" (-32603).
// Write the real cause to stderr so it lands in the client's server log.
process.on('uncaughtException', (e) => { log('error', 'uncaught exception during MCP startup', { error: String(e), sqlitePath: config.sqlitePath, cwd: process.cwd() }); process.exit(1); });
process.on('unhandledRejection', (e) => { log('error', 'unhandled rejection during MCP startup', { error: String(e), sqlitePath: config.sqlitePath, cwd: process.cwd() }); process.exit(1); });

try {
  await serveStdio(() => buildMcpServer('mcp-stdio'));
} catch (e) {
  log('error', 'MCP stdio server failed to start', { error: e instanceof Error ? e.message : String(e), sqlitePath: config.sqlitePath, cwd: process.cwd() });
  throw e;
}
