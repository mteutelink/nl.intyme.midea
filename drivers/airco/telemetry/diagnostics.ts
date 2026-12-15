import {Device, discoverTelemetry} from 'midea-msmarthome-ac-euosk105';

interface DiagnosticsHost {
  getDevice: () => Device;
  serial: <T>(operation: () => Promise<T>) => Promise<T>;
  log: (...args: any[]) => void;
  getName: () => string;
  hasCapability: (id: string) => boolean;
  getCapabilityValue: (id: string) => any;
}

/** Owns explicit read-only discovery and bounded diagnostic sessions per device. */
export class TelemetryDiagnostics {
  constructor(private readonly host: DiagnosticsHost) {}

  public ready = false;
  public pending = false;

  public async discover(group: number, raw: boolean): Promise<void> {
    if (!this.ready || this.pending || this.session || this.busy) {
      this.host.log(
        '[Telemetry Discovery] Device not ready or discovery already running',
      );
      return;
    }
    this.pending = true;
    try {
      await this.host.serial(async () => {
        if (!this.ready) return;
        this.host.log(
          '[Telemetry Discovery] ' + this.host.getName() + ' group ' + group,
        );
        const results = await discoverTelemetry(this.host.getDevice(), [group]);
        for (const result of results) {
          this.host.log(
            '[Telemetry Discovery] ' +
              this.host.getName() +
              ' ' +
              JSON.stringify({
                at: result.at,
                group: result.group,
                status: result.status,
                mode: this.host.getCapabilityValue('thermostat_mode'),
                powerOn: this.host.getCapabilityValue('onoff'),
                frames: result.frames.map(({payloadHex, ...frame}) =>
                  raw ? {...frame, payloadHex} : frame,
                ),
              }),
          );
        }
      });
    } catch {
      this.host.log('[Telemetry Discovery] Request failed');
    } finally {
      this.pending = false;
    }
  }

  /** Explicit group 4 probe, independent of advertised energy support. */
  public async probeEnergy(): Promise<string> {
    if (!this.ready || this.pending || this.session || this.busy)
      throw new Error('Device not ready or diagnostic session already running');
    this.pending = true;
    try {
      return await this.host.serial(async () => {
        if (!this.ready) throw new Error('Device not ready');

        const snapshot = () => ({
          powerOn: this.host.getCapabilityValue('onoff'),
          mode: this.host.getCapabilityValue('thermostat_mode'),
        });

        const before = snapshot();
        const [result] = await discoverTelemetry(
          this.host.getDevice(),
          [4],
          true,
        );
        const report = JSON.stringify({
          at: result.at,
          group: 4,
          status: result.status,
          before,
          after: snapshot(),
          frames: result.frames.filter(f => f.family === 'c1' && f.group === 4),
        });
        this.host.log('[Energy Probe] ' + this.host.getName() + ' ' + report);
        return report;
      });
    } finally {
      this.pending = false;
    }
  }

  private timer?: ReturnType<typeof setTimeout>;
  public session?: {started: number; samples: number; cancelled: boolean};
  public busy = false;

  public stop(reason: string) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    const session = this.session;
    if (!session) return;
    session.cancelled = true;
    this.session = undefined;
    this.host.log(
      '[Telemetry Validation] ' +
        this.host.getName() +
        ' ' +
        JSON.stringify({
          event: 'end',
          session: session.started,
          reason,
          samples: session.samples,
        }),
    );
  }

  public start() {
    if (!this.ready || this.pending || this.busy || this.session)
      throw new Error('Device not ready or diagnostic session already running');
    const session = {started: Date.now(), samples: 0, cancelled: false};
    this.session = session;
    const deadline = session.started + 15 * 60 * 1000;
    const groups = [0, 1, 2, 3, 4, 5, 6, 7, 12];
    const ids = [
      'onoff',
      'thermostat_mode',
      'target_temperature',
      'measure_temperature',
      'measure_temperature.outside',
      'measure_humidity',
      'measure_power',
      'meter_power',
      'measure_cycle_energy',
      'measure_compressor_voltage',
      'measure_compressor_current',
      'measure_outdoor_unit_power',
      'measure_compressor_frequency',
      'measure_fan_speed_indoor',
      'measure_fan_speed_outdoor',
      'measure_coil_temperature_indoor',
      'measure_coil_temperature_outdoor',
      'measure_discharge_temperature',
      'measure_operating_hours',
      'measure_cycle_hours',
      'measure_powered_hours',
      'alarm_defrost',
    ];

    const snapshot = () =>
      Object.fromEntries(
        ids
          .filter(id => this.host.hasCapability(id))
          .map(id => [id, this.host.getCapabilityValue(id)]),
      );

    this.host.log(
      '[Telemetry Validation] ' +
        this.host.getName() +
        ' ' +
        JSON.stringify({
          event: 'start',
          session: session.started,
          groups,
          intervalSeconds: 30,
          durationMinutes: 15,
        }),
    );

    const active = () =>
      this.session === session && !session.cancelled && this.ready;

    const tick = async () => {
      if (!active()) return;
      if (Date.now() >= deadline || session.samples >= 30) {
        this.stop('completed');
        return;
      }
      this.busy = true;
      const started = Date.now();
      try {
        const sample = ++session.samples;
        const before = snapshot();
        const results = [];
        // Release the device operation queue between groups so controls/polling can interleave.
        for (const group of groups) {
          if (!active() || Date.now() >= deadline) break;
          const result = await this.host.serial(async () => {
            if (!active() || Date.now() >= deadline) return undefined;
            return (
              await discoverTelemetry(this.host.getDevice(), [group], true)
            )[0];
          });
          if (!result || !active()) break;
          results.push(result);
          if (result.status === 'error') break;
        }
        if (!active()) return;
        this.host.log(
          '[Telemetry Validation] ' +
            this.host.getName() +
            ' ' +
            JSON.stringify({
              event: 'sample',
              session: session.started,
              sample,
              at: new Date(started).toISOString(),
              elapsedMs: Date.now() - started,
              before,
              after: snapshot(),
              results,
            }),
        );
        if (results.some(result => result.status === 'error')) {
          this.stop('transport-error');
          return;
        }
      } catch {
        if (active()) this.stop('validation-error');
      } finally {
        this.busy = false;
        if (active()) {
          if (Date.now() >= deadline || session.samples >= 30)
            this.stop('completed');
          else
            this.timer = setTimeout(
              () => {
                void tick();
              },
              Math.min(
                Math.max(0, 30000 - (Date.now() - started)),
                Math.max(0, deadline - Date.now()),
              ),
            );
        }
      }
    };

    void tick();
  }
}
