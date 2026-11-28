/**
 * The fork's MCP client and extension, against a fake Streamable HTTP server: initialize hands out
 * a session, tools/list and tools/call answer as JSON or as an event stream, and an expired session
 * is opened again.
 */
jest.mock('../../../src/fork/toolAvailability', () => ({ forkToolsUsable: () => true }));
jest.mock('../../../src/fork/mcp/mcpSecrets', () => ({
  getMcpToken: jest.fn(async () => 'secret'),
  saveMcpToken: jest.fn(),
  removeMcpToken: jest.fn(),
}));

import { McpHttpClient, contentToText, readSseResponse } from '../../../src/fork/mcp/mcpClient';
import { mcpExtension, refreshMcpServer, toolNameFor } from '../../../src/fork/mcp/mcpExtension';
import { useMcpServers } from '../../../src/fork/mcp/mcpServersStore';

type Req = { method?: string; id?: number; params?: any };

function fakeServer(opts: { sse?: boolean; expireOnce?: boolean } = {}) {
  const seen: { body: Req; headers: Record<string, string> }[] = [];
  let sessions = 0;
  let expired = false;
  const fetchImpl = jest.fn(async (_url: string, init: any) => {
    const body: Req = JSON.parse(init.body);
    seen.push({ body, headers: init.headers });
    const reply = (status: number, payload?: object, headers: Record<string, string> = {}) => {
      const sse = opts.sse && payload;
      const text = !payload ? '' : sse ? `event: message\ndata: {"jsonrpc":"2.0","method":"notifications/progress"}\n\nevent: message\ndata: ${JSON.stringify(payload)}\n\n` : JSON.stringify(payload);
      const all: Record<string, string> = { 'content-type': sse ? 'text/event-stream' : 'application/json', ...headers };
      return { ok: status < 400, status, headers: { get: (k: string) => all[k.toLowerCase()] ?? null }, text: async () => text } as any;
    };
    if (body.method === 'initialize') {
      sessions += 1;
      return reply(200, { jsonrpc: '2.0', id: body.id, result: { serverInfo: { name: 'Fake' } } }, { 'mcp-session-id': `s${sessions}` });
    }
    if (!body.id) return reply(202);
    if (opts.expireOnce && !expired) {
      expired = true;
      return reply(404);
    }
    if (body.method === 'tools/list') {
      return reply(200, {
        jsonrpc: '2.0',
        id: body.id,
        result: { tools: [{ name: 'create_issue', description: 'Make an issue', inputSchema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } }] },
      });
    }
    if (body.method === 'tools/call') {
      return reply(200, { jsonrpc: '2.0', id: body.id, result: { content: [{ type: 'text', text: `made ${body.params.arguments.title}` }] } });
    }
    return reply(200, { jsonrpc: '2.0', id: body.id, error: { code: -32601, message: 'no such method' } });
  });
  return { fetchImpl, seen, sessions: () => sessions };
}

describe('McpHttpClient', () => {
  it('initializes once, sends the session id back and lists and calls tools', async () => {
    const server = fakeServer();
    const client = new McpHttpClient('https://x/mcp', { Authorization: 'Bearer t' }, server.fetchImpl as any);
    expect((await client.listTools()).map(t => t.name)).toEqual(['create_issue']);
    expect(await client.callTool('create_issue', { title: 'Bug' })).toEqual({ text: 'made Bug', isError: false });
    expect(server.seen.map(s => s.body.method)).toEqual(['initialize', 'notifications/initialized', 'tools/list', 'tools/call']);
    expect(server.seen[2].headers['Mcp-Session-Id']).toBe('s1');
    expect(server.seen[2].headers.Authorization).toBe('Bearer t');
    expect(client.serverName).toBe('Fake');
  });

  it('reads the answer out of an event stream', async () => {
    const server = fakeServer({ sse: true });
    const client = new McpHttpClient('https://x/mcp', {}, server.fetchImpl as any);
    expect(await client.callTool('create_issue', { title: 'A' })).toEqual({ text: 'made A', isError: false });
  });

  it('opens a new session when the server drops the old one', async () => {
    const server = fakeServer({ expireOnce: true });
    const client = new McpHttpClient('https://x/mcp', {}, server.fetchImpl as any);
    expect(await client.listTools()).toHaveLength(1);
    expect(server.sessions()).toBe(2);
  });

  it('turns content blocks and stray SSE events into text', () => {
    expect(contentToText([{ type: 'text', text: 'a' }, { type: 'image', mimeType: 'image/png' }])).toBe('a\n[image (image/png) not shown]');
    expect(readSseResponse('data: not json\n\ndata: {"jsonrpc":"2.0","id":3,"result":1}\n\n', 3)).toMatchObject({ result: 1 });
  });
});

describe('mcpExtension', () => {
  beforeEach(() => useMcpServers.setState({ servers: [] }));

  it('offers each enabled tool under a server-qualified name and routes the call to it', async () => {
    const server = fakeServer();
    (global as any).fetch = server.fetchImpl;
    const added = useMcpServers.getState().addServer({ name: 'My Linear', url: 'linear.example/mcp', hasToken: true });
    expect(added.url).toBe('https://linear.example/mcp');
    expect(await refreshMcpServer(added.id)).toBe(1);

    const name = toolNameFor(added, 'create_issue');
    expect(name).toBe('my_linear__create_issue');
    expect(mcpExtension.getOpenAISchemas!()[0].function).toMatchObject({ name, parameters: { required: ['title'] } });
    expect(mcpExtension.enabledToolCount()).toBe(1);

    const res = await mcpExtension.execute({ name, arguments: { title: 'Crash' } });
    expect(res).toMatchObject({ content: 'made Crash', error: undefined });
    expect(server.seen.find(s => s.body.method === 'tools/call')!.headers.Authorization).toBe('Bearer secret');

    useMcpServers.getState().toggleTool(added.id, 'create_issue', false);
    expect(mcpExtension.enabledToolCount()).toBe(0);
    expect(mcpExtension.canHandle(name)).toBe(false);
  });

  it('keeps a long name inside the 64-character limit', () => {
    const name = toolNameFor({ id: 'abcdefgh12345678', name: 'Server' }, 'x'.repeat(80));
    expect(name.length).toBeLessThanOrEqual(64);
  });
});
