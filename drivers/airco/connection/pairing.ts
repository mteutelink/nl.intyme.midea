import type Homey from 'homey';
import type {MideaDevice} from '../device';
import {supportedHomeyCapabilities, capabilityOptions} from '../capabilities';
import {
  Driver as MDriver,
  Device as MDevice,
  DeviceContext as MDeviceContext,
  GetCapabilitiesCommand,
  CloudSecurityContext,
  CONNECTION_TYPE,
  LANSecurityContext,
} from 'midea-msmarthome-ac-euosk105';

/** Pairing and repair are separate from Homey Flow registration. */
export class PairingController {
  constructor(
    private readonly host: Pick<Homey.Driver, 'homey' | 'log' | 'error'>,
  ) {}

  private async cloudKeys(device: MDevice, data: any) {
    const context = this.cloudContext(data);
    try {
      return await MDriver.retrieveTokenAndKeyFromCloud(device, context);
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      let key = 'other';
      if (/Cloud API error 3102\b/.test(reason)) key = 'credentials';
      else if (
        data.provider !== 'msmarthome' &&
        /Cloud API error 9999\b/.test(reason)
      )
        key = 'netHome';
      else if (/loginId/i.test(reason)) key = 'missing';
      else if (
        /unavailable|HTTP error|timeout|request to|aborted/i.test(reason)
      )
        key = 'unavailable';
      throw new Error(this.host.homey.__('cloudErrors.' + key));
    }
  }

  private cloudContext(data: any): CloudSecurityContext | null {
    const provider = data.provider ?? 'nethomeplus';
    if (provider !== 'nethomeplus' && provider !== 'msmarthome') {
      throw new Error(
        this.host.homey.__('pair.login_credentials.invalidProvider'),
      );
    }
    const username = String(data.username ?? '').trim();
    const password = String(data.password ?? '');
    if (provider === 'nethomeplus' && !username && !password) return null;
    if (!username || !password) {
      throw new Error(
        this.host.homey.__('pair.login_credentials.credentialsRequired'),
      );
    }
    return new CloudSecurityContext(
      username,
      password,
      provider === 'msmarthome'
        ? CONNECTION_TYPE.MSMARTHOME
        : CONNECTION_TYPE.NETHOMEPLUS,
      provider === 'msmarthome' &&
      (data.region === 'us' || data.region === 'default')
        ? data.region
        : 'auto',
    );
  }

  private async prepareCapabilities(
    device: any,
    mdevice: MDevice,
  ): Promise<void> {
    device.store.mideaCapabilitiesPolicy = 'reported';
    try {
      const caps = await new GetCapabilitiesCommand(mdevice).execute();
      device.capabilities = supportedHomeyCapabilities(caps);
      const options = capabilityOptions(caps);
      device.capabilitiesOptions = Object.fromEntries(
        Object.entries(options).filter(([id]) =>
          device.capabilities.includes(id),
        ),
      );
      device.store.mideaCapabilities = caps.toSnapshot();
    } catch (error) {
      // A discovery failure must not prevent pairing; initialize with basic controls.
      device.capabilities = [
        'onoff',
        'thermostat_mode',
        'target_temperature',
        'measure_temperature',
        'measure_temperature.outside',
      ];
      device.capabilitiesOptions = {
        thermostat_mode: {
          values: [
            {id: 'off', title: {en: 'Off', nl: 'Uit'}},
            {id: 'fan', title: {en: 'Fan', nl: 'Ventileren'}},
          ],
        },
      };
      this.host.log(
        'Capabilities unavailable; optional controls can be added after a successful query',
      );
    }
  }

  async onPair(session: any): Promise<void> {
    session.setHandler('list_devices', async () => {
      try {
        let devices: any[] = [];

        let mdevices: MDevice[] = await MDriver.listDevices();
        mdevices.forEach(mdevice => {
          const device = {
            name: mdevice.deviceContext.ssid,
            data: {
              id: mdevice.deviceContext.id,
              macAddress: mdevice.deviceContext.macAddress,
              udpId: mdevice.deviceContext.udpId,
            },
            store: {
              host: mdevice.deviceContext.host,
              port: mdevice.deviceContext.port,
            },
          };
          devices.push(device);
        });
        return devices;
      } catch (err) {
        this.host.error(err);
        return null;
      }
    });

    session.setHandler('enterTokenAndKey', async (data: any) => {
      try {
        const device = data.devices[0];

        let deviceContext: MDeviceContext = new MDeviceContext();
        deviceContext.id = device.data.id;
        deviceContext.macAddress = device.data.macAddress;
        deviceContext.udpId = device.data.udpId;
        deviceContext.host = device.store.host;
        deviceContext.port = device.store.port;

        let mdevice: MDevice = new MDevice(deviceContext);

        await mdevice.authenticate(
          new LANSecurityContext(data.token, data.key),
        );
        device.store.token = data.token;
        device.store.key = data.key;

        await this.prepareCapabilities(device, mdevice);
        mdevice.close();
        return device;
      } catch (err) {
        this.host.error(err);
        return null;
      }
    });

    session.setHandler('login', async (data: any) => {
      try {
        const device = data.devices[0];

        let deviceContext: MDeviceContext = new MDeviceContext();
        deviceContext.id = device.data.id;
        deviceContext.macAddress = device.data.macAddress;
        deviceContext.udpId = device.data.udpId;
        deviceContext.host = device.store.host;
        deviceContext.port = device.store.port;

        let mdevice: MDevice = new MDevice(deviceContext);

        const lanSecurityContext = await this.cloudKeys(mdevice, data);
        await mdevice.authenticate(lanSecurityContext);
        device.store.token = lanSecurityContext.token;
        device.store.key = lanSecurityContext.key;
        device.store.cloudProvider = data.provider ?? 'nethomeplus';

        await this.prepareCapabilities(device, mdevice);
        mdevice.close();
        return device;
      } catch (err) {
        this.host.error(
          err instanceof Error ? err.message : 'Cloud login failed',
        );
        throw new Error(
          err instanceof Error ? err.message : 'Cloud login failed',
        );
      }
    });
  }

  async onRepair(session: any, device: MideaDevice): Promise<void> {
    let discovered: MDevice | undefined;
    session.setHandler('reinitializeDevice', async () => {
      discovered = (await MDriver.listDevices()).find(
        candidate => candidate.deviceContext.id === device.getData().id,
      );
      if (!discovered) return null;
      const {token, key} = device.getStore();
      if (token && key) {
        try {
          if (await device.recoverAddress(discovered)) {
            await device.onInit(device._device);
            await session.done();
            return {repaired: true};
          }
        } catch (error) {
          if (
            !(error instanceof Error) ||
            error.message !== 'Authentication failed'
          )
            throw error;
          return {
            host: discovered.deviceContext.host,
            credentialsRejected: true,
          };
        }
      }
      return {host: discovered.deviceContext.host};
    });

    const completeRepair = async (
      security: LANSecurityContext,
      provider?: string,
    ) => {
      if (!discovered)
        throw new Error('Air conditioner not found on the local network');
      const candidate = new MDevice(discovered.deviceContext);
      try {
        await candidate.authenticate(security);
        await device.setStoreValue('host', candidate.deviceContext.host);
        await device.setStoreValue('port', candidate.deviceContext.port);
        await device.setStoreValue('token', security.token);
        await device.setStoreValue('key', security.key);
        if (provider) await device.setStoreValue('cloudProvider', provider);
        device._device?.close();
        await device.onInit(candidate);
      } catch (error) {
        candidate.close();
        throw error;
      }
      await session.done();
      return true;
    };

    session.setHandler('enterTokenAndKey', async (data: any) => {
      return completeRepair(new LANSecurityContext(data.token, data.key));
    });

    session.setHandler('login', async (data: any) => {
      if (!discovered)
        throw new Error('Air conditioner not found on the local network');
      const connection = new MDevice(discovered.deviceContext);
      const security = await this.cloudKeys(connection, data);
      return completeRepair(security, data.provider ?? 'nethomeplus');
    });
  }
}
