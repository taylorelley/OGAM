import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import { AliveScreen } from '../../components/AliveScreen';
import { AppSwitch } from '../../components/AppSwitch';
import { Button } from '../../components/Button';
import { ScreenHeader } from '../../components/ScreenHeader';
import { TouchableOpacity } from '../../components/Touchable';
import { useTheme, useThemedStyles } from '../../theme';
import { forgetMcpClient, refreshMcpServer } from '../mcp/mcpExtension';
import { removeMcpToken, saveMcpToken } from '../mcp/mcpSecrets';
import { normalizeMcpUrl, useMcpServers, type McpServer } from '../mcp/mcpServersStore';
import { createForkStyles } from './forkStyles';

export const FORK_MCP_SCREEN = 'ForkMcpServers';

const ServerCard: React.FC<{ server: McpServer }> = ({ server }) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createForkStyles);
  const { updateServer, removeServer, toggleTool } = useMcpServers.getState();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    setBusy(true);
    await refreshMcpServer(server.id).catch(() => undefined);
    setBusy(false);
  };

  const confirmRemove = () =>
    Alert.alert(`Remove ${server.name}?`, 'Its tools stop being offered and its token is deleted.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          removeMcpToken(server.id).catch(() => undefined);
          forgetMcpClient(server.id);
          removeServer(server.id);
        },
      },
    ]);

  const onCount = server.tools.filter(t => !server.disabledTools.includes(t.name)).length;
  const status = server.lastError
    ? server.lastError
    : `${onCount} of ${server.tools.length} tools on`;

  return (
    <View style={[styles.group, styles.section]}>
      <TouchableOpacity
        style={styles.row}
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID={`fork-mcp-server-${server.id}`}
      >
        <Icon name={server.lastError ? 'alert-circle' : 'server'} size={18} color={server.lastError ? colors.error : colors.textSecondary} />
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>{server.name}</Text>
          <Text style={styles.rowSubtitle} numberOfLines={2}>{status}</Text>
        </View>
        <AppSwitch
          value={server.enabled}
          onValueChange={enabled => updateServer(server.id, { enabled })}
          accessibilityLabel={`Use ${server.name}`}
        />
      </TouchableOpacity>
      {open ? (
        <>
          <View style={[styles.row, styles.rowDivided]}>
            <Text style={[styles.rowSubtitle, styles.rowText]} numberOfLines={1}>{server.url}</Text>
          </View>
          {server.tools.map(tool => (
            <View key={tool.name} style={[styles.row, styles.rowDivided]}>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{tool.name}</Text>
                {tool.description ? <Text style={styles.rowSubtitle} numberOfLines={2}>{tool.description}</Text> : null}
              </View>
              <AppSwitch
                value={!server.disabledTools.includes(tool.name)}
                onValueChange={on => toggleTool(server.id, tool.name, on)}
                accessibilityLabel={`Offer ${tool.name}`}
              />
            </View>
          ))}
          <View style={[styles.row, styles.rowDivided]}>
            {busy ? <ActivityIndicator color={colors.textSecondary} /> : <Button title="Refresh tools" onPress={refresh} size="small" variant="secondary" />}
            <Button title="Remove" onPress={confirmRemove} size="small" variant="ghost" />
          </View>
        </>
      ) : null}
    </View>
  );
};

/**
 * Settings → Assistant → MCP servers. Connect servers that speak MCP over HTTP (Streamable HTTP);
 * their tools are offered to the model in every chat while the server is on.
 */
export const ForkMcpServersScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createForkStyles);
  const servers = useMcpServers(s => s.servers);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [header, setHeader] = useState('Authorization');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    const address = normalizeMcpUrl(url);
    if (!address) return;
    setAdding(true);
    setError(null);
    const server = useMcpServers.getState().addServer({
      name: name || (address.match(/^https?:\/\/([^/:?#]+)/i)?.[1] ?? 'MCP server'),
      url: address,
      authHeader: header,
      hasToken: Boolean(token.trim()),
    });
    try {
      if (token.trim()) await saveMcpToken(server.id, token.trim());
      await refreshMcpServer(server.id);
      setName('');
      setUrl('');
      setToken('');
    } catch (e: any) {
      setError(`Added, but the server did not list its tools: ${e?.message ?? e}`);
    } finally {
      setAdding(false);
    }
  };

  return (
    <AliveScreen style={styles.container} edges={['top', 'bottom']}>
      <ScreenHeader title="MCP servers" onBack={() => navigation.goBack()} backTestID="fork-mcp-back" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>
          Connect servers that speak the Model Context Protocol over HTTP, such as Linear, Notion or GitHub,
          or your own. The model can call their tools in any chat. Calls go straight from this phone to
          the server.
        </Text>

        {servers.map(server => <ServerCard key={server.id} server={server} />)}
        {servers.length === 0 ? <Text style={styles.hint}>No servers yet.</Text> : null}

        <Text style={styles.label}>Add a server</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Name" placeholderTextColor={colors.textMuted} testID="fork-mcp-name" />
        <TextInput
          style={[styles.input, styles.inputSpaced]}
          value={url}
          onChangeText={setUrl}
          placeholder="https://example.com/mcp"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          testID="fork-mcp-url"
        />
        <TextInput
          style={[styles.input, styles.inputSpaced]}
          value={token}
          onChangeText={setToken}
          placeholder="Token (optional)"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          testID="fork-mcp-token"
        />
        {token ? (
          <TextInput
            style={[styles.input, styles.inputSpaced]}
            value={header}
            onChangeText={setHeader}
            placeholder="Header for the token"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Header for the token"
          />
        ) : null}
        <Text style={styles.hint}>The token is kept in the device Keychain. Authorization sends it as a Bearer token.</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.actions}>
          {adding ? <ActivityIndicator color={colors.textSecondary} /> : <Button title="Add server" onPress={add} disabled={!url.trim()} size="small" />}
        </View>
      </ScrollView>
    </AliveScreen>
  );
};
