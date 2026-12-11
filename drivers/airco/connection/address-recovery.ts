import type {Device as MDevice} from 'midea-msmarthome-ac-euosk105';
import type {MideaDevice} from '../device';

type RecoveryHost = Pick<
  MideaDevice,
  '_device' | 'getData' | 'getStore' | 'setStoreValue'
>;

/** Authenticate a matching appliance before adopting its new address. */
export async function recoverDeviceAddress(
  deviceHost: RecoveryHost,
  candidate: MDevice | undefined,
  listDevices: () => Promise<MDevice[]>,
  authenticate: (
    device: MDevice,
    token: string,
    key: string,
  ) => Promise<unknown>,
): Promise<boolean> {
  const {id} = deviceHost.getData();
  const {host, port, token, key} = deviceHost.getStore();
  if (!token || !key) return false;
  const found =
    candidate ??
    (await listDevices()).find(device => device.deviceContext.id === id);
  if (!found || found.deviceContext.id !== id) return false;
  const next = found.deviceContext;
  if (!candidate && next.host === host && next.port === port) return false;

  const previous = deviceHost._device;
  let adopted = false;
  try {
    await authenticate(found, token, key);
    const stored = deviceHost.getStore();
    if (
      deviceHost._device !== previous ||
      stored.host !== host ||
      stored.port !== port ||
      stored.token !== token ||
      stored.key !== key
    )
      return false;
    if (next.host !== host) await deviceHost.setStoreValue('host', next.host);
    if (next.port !== port) await deviceHost.setStoreValue('port', next.port);
    previous?.close();
    deviceHost._device = found;
    adopted = true;
    return true;
  } finally {
    if (!adopted) found.close();
  }
}
