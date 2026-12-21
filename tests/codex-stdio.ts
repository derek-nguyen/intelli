// Codex 0.170 offers MCP 2025-06-18. Negotiate the separate 2025-11-25 Intelli connection with the SDK.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

const token = z.uuid().parse(process.env.INTELLI_TEST_TOKEN);
const port = z.coerce.number().int().min(1).max(65535).parse(process.argv[2]);
const client = new Client({ name: 'intelli-test', version: '1' });
const url = new URL('http://127.0.0.1:' + port + '/mcp');
await client.connect(
  new StreamableHTTPClientTransport(url, {
    requestInit: { headers: { Authorization: 'Bearer ' + token }, redirect: 'error' },
  })
);
const server = new Server({ name: 'intelli', version: '1' }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, () => client.listTools());
server.setRequestHandler(CallToolRequestSchema, ({ params }) =>
  client.callTool({ name: params.name, arguments: params.arguments ?? {} })
);
process.stdin.once('end', () => void client.close());
await server.connect(new StdioServerTransport());
