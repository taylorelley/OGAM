/**
 * A small MCP client for the Streamable HTTP transport: JSON-RPC requests POSTed to one URL, each
 * answered with application/json or a text/event-stream carrying the response. The session id the
 * server hands out on initialize goes back on every later request.
 */

export const MCP_PROTOCOL_VERSION = '2025-06-18';
const REQUEST_TIMEOUT_MS = 30_000;

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpCallResult {
  text: string;
  isError: boolean;
}

export class McpError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'McpError';
  }
}

type Fetch = typeof fetch;

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id?: number | string;
  result?: any;
  error?: { code: number; message: string };
}

/** The JSON-RPC message with this id out of an SSE body (other events, e.g. progress, are skipped). */
export function readSseResponse(body: string, id: number): JsonRpcResponse | null {
  const events = body.split(/\r?\n\r?\n/);
  for (const event of events) {
    const data = event
      .split(/\r?\n/)
      .filter(line => line.startsWith('data:'))
      .map(line => line.slice(5).replace(/^ /, ''))
      .join('\n');
    if (!data) continue;
    try {
      const parsed = JSON.parse(data);
      const messages = Array.isArray(parsed) ? parsed : [parsed];
      const match = messages.find(m => m && m.id === id);
      if (match) return match;
    } catch {
      // not JSON: skip
    }
  }
  return null;
}

/** MCP content blocks as plain text for the model. */
export function contentToText(content: unknown): string {
  if (!Array.isArray(content)) return typeof content === 'string' ? content : JSON.stringify(content ?? '');
  return content
    .map((block: any) => {
      if (block?.type === 'text') return String(block.text ?? '');
      if (block?.type === 'resource') return String(block.resource?.text ?? block.resource?.uri ?? '');
      if (block?.type === 'resource_link') return `${block.name ?? 'Link'}: ${block.uri ?? ''}`;
      if (block?.type === 'image' || block?.type === 'audio') return `[${block.type} (${block.mimeType ?? 'unknown'}) not shown]`;
      return JSON.stringify(block);
    })
    .filter(Boolean)
    .join('\n');
}

export class McpHttpClient {
  private sessionId: string | null = null;
  private nextId = 1;
  private initialized: Promise<void> | null = null;
  serverName: string | null = null;

  constructor(
    private readonly url: string,
    private readonly headers: Record<string, string> = {},
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  private async post(body: object, expectResponse: boolean, id?: number): Promise<JsonRpcResponse | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let response: Response;
    try {
      response = await this.fetchImpl(this.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'MCP-Protocol-Version': MCP_PROTOCOL_VERSION,
          ...(this.sessionId ? { 'Mcp-Session-Id': this.sessionId } : {}),
          ...this.headers,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error: any) {
      throw new McpError(error?.name === 'AbortError' ? 'The server took too long to answer.' : `Could not reach the server: ${error?.message ?? error}`);
    } finally {
      clearTimeout(timer);
    }
    const session = response.headers.get('mcp-session-id');
    if (session) this.sessionId = session;
    if (response.status === 401 || response.status === 403) {
      throw new McpError('The server refused the request. Check the token.', response.status);
    }
    if (!response.ok && response.status !== 202) {
      throw new McpError(`The server answered ${response.status}.`, response.status);
    }
    if (!expectResponse || response.status === 202) return null;
    const type = response.headers.get('content-type') ?? '';
    const text = await response.text();
    const message = type.includes('text/event-stream') ? readSseResponse(text, id!) : safeJson(text);
    if (!message) throw new McpError('The server sent no answer to the request.');
    if (message.error) throw new McpError(message.error.message || `Error ${message.error.code}`);
    return message;
  }

  private async request(method: string, params?: object): Promise<any> {
    const id = this.nextId++;
    const message = await this.post({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }, true, id);
    return message?.result;
  }

  /** Initialize once per session. A server that drops the session (404) is initialized again. */
  connect(): Promise<void> {
    this.initialized ??= (async () => {
      const result = await this.request('initialize', {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: 'offgrid-fork', version: '1.0.0' },
      });
      this.serverName = result?.serverInfo?.name ?? null;
      await this.post({ jsonrpc: '2.0', method: 'notifications/initialized' }, false);
    })().catch(error => {
      this.initialized = null;
      throw error;
    });
    return this.initialized;
  }

  private async withSession<T>(run: () => Promise<T>): Promise<T> {
    await this.connect();
    try {
      return await run();
    } catch (error) {
      if (error instanceof McpError && error.status === 404 && this.sessionId) {
        this.sessionId = null;
        this.initialized = null;
        await this.connect();
        return run();
      }
      throw error;
    }
  }

  async listTools(): Promise<McpTool[]> {
    return this.withSession(async () => {
      const tools: McpTool[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 20; page += 1) {
        const result = await this.request('tools/list', cursor ? { cursor } : undefined);
        tools.push(...(result?.tools ?? []));
        cursor = result?.nextCursor;
        if (!cursor) break;
      }
      return tools;
    });
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<McpCallResult> {
    return this.withSession(async () => {
      const result = await this.request('tools/call', { name, arguments: args });
      const structured = result?.structuredContent ? JSON.stringify(result.structuredContent) : '';
      const text = contentToText(result?.content) || structured;
      return { text, isError: result?.isError === true };
    });
  }
}

function safeJson(text: string): JsonRpcResponse | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
