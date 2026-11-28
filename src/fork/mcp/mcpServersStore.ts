/**
 * The person's MCP servers: where each one is, whether it is on, the tools it last listed and which
 * of those tools are turned off. Tokens are kept apart, in the Keychain (mcpSecrets).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { generateId } from '../../utils/generateId';
import type { McpTool } from './mcpClient';

export interface McpServer {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  /** Header the token goes in. Authorization sends it as "Bearer <token>". */
  authHeader: string;
  hasToken: boolean;
  tools: McpTool[];
  disabledTools: string[];
  lastError?: string;
  lastRefreshedAt?: string;
}

interface McpServersState {
  servers: McpServer[];
  addServer: (input: Pick<McpServer, 'name' | 'url'> & Partial<Pick<McpServer, 'authHeader' | 'hasToken'>>) => McpServer;
  updateServer: (id: string, patch: Partial<Omit<McpServer, 'id'>>) => void;
  removeServer: (id: string) => void;
  toggleTool: (id: string, tool: string, on: boolean) => void;
}

export function normalizeMcpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export const useMcpServers = create<McpServersState>()(
  persist(
    set => ({
      servers: [],
      addServer: input => {
        const server: McpServer = {
          id: generateId(),
          name: input.name.trim() || 'MCP server',
          url: normalizeMcpUrl(input.url),
          enabled: true,
          authHeader: input.authHeader?.trim() || 'Authorization',
          hasToken: input.hasToken ?? false,
          tools: [],
          disabledTools: [],
        };
        set(state => ({ servers: [...state.servers, server] }));
        return server;
      },
      updateServer: (id, patch) =>
        set(state => ({ servers: state.servers.map(s => (s.id === id ? { ...s, ...patch } : s)) })),
      removeServer: id => set(state => ({ servers: state.servers.filter(s => s.id !== id) })),
      toggleTool: (id, tool, on) =>
        set(state => ({
          servers: state.servers.map(s => {
            if (s.id !== id) return s;
            const off = new Set(s.disabledTools);
            if (on) off.delete(tool);
            else off.add(tool);
            return { ...s, disabledTools: [...off] };
          }),
        })),
    }),
    { name: 'fork-mcp-servers', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
