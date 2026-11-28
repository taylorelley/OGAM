/** A server's token lives in the device Keychain, never in app storage or backups. */
import * as Keychain from 'react-native-keychain';

const serviceFor = (serverId: string) => `ai.offgridmobile.fork.mcp.${serverId}`;

export async function saveMcpToken(serverId: string, token: string): Promise<void> {
  await Keychain.setGenericPassword('token', token, {
    service: serviceFor(serverId),
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED,
  });
}

export async function getMcpToken(serverId: string): Promise<string | null> {
  const credentials = await Keychain.getGenericPassword({ service: serviceFor(serverId) });
  return credentials ? credentials.password : null;
}

export async function removeMcpToken(serverId: string): Promise<void> {
  await Keychain.resetGenericPassword({ service: serviceFor(serverId) });
}
