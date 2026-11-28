/**
 * MCP servers as a tool extension. Each enabled tool of each enabled server is offered to the model
 * under a name that says which server it is on; a call goes to that server.
 */
import type { ToolExtension } from '../../services/tools/extensions';
import type { ToolCall, ToolDefinition, ToolResult } from '../../services/tools/types';
import logger from '../../utils/logger';
import { textToolHint } from '../memory/memoryExtension';
import { forkToolsUsable } from '../toolAvailability';
import { McpHttpClient, type McpTool } from './mcpClient';
import { getMcpToken } from './mcpSecrets';
import { useMcpServers, type McpServer } from './mcpServersStore';

const clients = new Map<string, { key: string; client: McpHttpClient }>();

/** A function name the model APIs accept: [a-zA-Z0-9_-], at most 64 characters. */
export function toolNameFor(server: Pick<McpServer, 'name' | 'id'>, tool: string): string {
  const slug = (server.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'mcp').slice(0, 20);
  const name = `${slug}__${tool.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  return name.length <= 64 ? name : `${name.slice(0, 55)}_${server.id.slice(-8)}`;
}

interface OfferedTool {
  server: McpServer;
  tool: McpTool;
  name: string;
}

export function offeredMcpTools(): OfferedTool[] {
  if (!forkToolsUsable()) return [];
  return useMcpServers
    .getState()
    .servers.filter(s => s.enabled)
    .flatMap(server =>
      server.tools
        .filter(tool => !server.disabledTools.includes(tool.name))
        .map(tool => ({ server, tool, name: toolNameFor(server, tool.name) })),
    );
}

async function headersFor(server: McpServer): Promise<Record<string, string>> {
  if (!server.hasToken) return {};
  const token = await getMcpToken(server.id);
  if (!token) return {};
  const header = server.authHeader || 'Authorization';
  return { [header]: header.toLowerCase() === 'authorization' && !/^\w+ /.test(token) ? `Bearer ${token}` : token };
}

/** One client per server, rebuilt when its address or token changes. */
export async function clientFor(server: McpServer): Promise<McpHttpClient> {
  const headers = await headersFor(server);
  const key = `${server.url}|${JSON.stringify(headers)}`;
  const cached = clients.get(server.id);
  if (cached && cached.key === key) return cached.client;
  const client = new McpHttpClient(server.url, headers);
  clients.set(server.id, { key, client });
  return client;
}

export function forgetMcpClient(serverId: string): void {
  clients.delete(serverId);
}

/** Ask a server for its tools again and save them. Returns how many it listed. */
export async function refreshMcpServer(serverId: string): Promise<number> {
  const store = useMcpServers.getState();
  const server = store.servers.find(s => s.id === serverId);
  if (!server) throw new Error('That server was removed.');
  try {
    forgetMcpClient(serverId);
    const client = await clientFor(server);
    const tools = await client.listTools();
    store.updateServer(serverId, { tools, lastError: undefined, lastRefreshedAt: new Date().toISOString() });
    return tools.length;
  } catch (error: any) {
    store.updateServer(serverId, { lastError: error?.message ?? String(error) });
    throw error;
  }
}

/** Refresh every enabled server in the background (at startup). Failures are kept on the server. */
export function refreshAllMcpServers(): void {
  for (const server of useMcpServers.getState().servers.filter(s => s.enabled)) {
    refreshMcpServer(server.id).catch(error => logger.warn(`[ForkMCP] ${server.name}: ${error?.message ?? error}`));
  }
}

function definitionFor({ tool, name, server }: OfferedTool): ToolDefinition {
  const props = (tool.inputSchema?.properties ?? {}) as Record<string, any>;
  const required = new Set<string>((tool.inputSchema?.required as string[]) ?? []);
  return {
    id: name,
    name,
    displayName: `${tool.name} (${server.name})`,
    icon: 'server',
    description: tool.description ?? `${tool.name} on ${server.name}`,
    parameters: Object.fromEntries(
      Object.entries(props).map(([key, p]) => [
        key,
        { type: String(p?.type ?? 'string'), description: String(p?.description ?? key), required: required.has(key) },
      ]),
    ),
  };
}

function openAISchemaFor({ tool, name, server }: OfferedTool) {
  const schema = tool.inputSchema && typeof tool.inputSchema === 'object' ? tool.inputSchema : {};
  return {
    type: 'function' as const,
    function: {
      name,
      description: `${tool.description ?? tool.name} (MCP server: ${server.name})`.slice(0, 1024),
      parameters: { type: 'object', properties: {}, ...schema },
    },
  };
}

function result(call: ToolCall, start: number, content: string, error?: string): ToolResult {
  return { toolCallId: call.id, name: call.name, content, error, durationMs: Date.now() - start };
}

export const mcpExtension: ToolExtension = {
  id: 'mcp',
  getSystemPromptHint: () => textToolHint(offeredMcpTools().map(definitionFor)),
  getOpenAISchemas: () => offeredMcpTools().map(openAISchemaFor),
  parseToolCalls: () => [],
  stripFromVisibleText: text => text,
  canHandle: name => offeredMcpTools().some(t => t.name === name),
  enabledToolCount: () => offeredMcpTools().length,
  subscribe: listener => useMcpServers.subscribe(listener),
  async execute(call) {
    const start = Date.now();
    const offered = offeredMcpTools().find(t => t.name === call.name);
    if (!offered) return result(call, start, '', `No MCP tool is called ${call.name}.`);
    try {
      const client = await clientFor(offered.server);
      const { text, isError } = await client.callTool(offered.tool.name, call.arguments ?? {});
      return isError ? result(call, start, text, text || 'The tool reported an error.') : result(call, start, text);
    } catch (error: any) {
      return result(call, start, '', error?.message ?? String(error));
    }
  },
};
