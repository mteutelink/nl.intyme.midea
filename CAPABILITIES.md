# Capability-aware Homey preview

This draft pins the library to commit 51b442381f473f1dadf935c86b679366e8d4da7b, including the MSmartHome applianceCodes fix, protocol audit and clean-install TypeScript corrections. The Git dependency must match package-lock.json.

## Behaviour

- New devices expose confirmed optional capabilities; unknown support stays unknown. Basic controls remain available if discovery fails.
- Capability snapshots are cached and merged. Existing capabilities are not removed automatically, preserving Flow references.
- Explicitly unsupported functions and resulting modes are rejected. Reported temperature limits and resolution are applied.
- Optional controls update from device readback rather than optimistically setting absent Homey capabilities.
- Missing temperature and frost fields do not overwrite existing readings.
- NetHome Plus and MSmartHome remain available; startup uses the stored provider when retrieving credentials.
- Automatic address recovery matches the existing device ID and authenticates with saved LAN credentials before adopting a changed address. Failed authentication or timeout leaves the old address and credentials intact. Polling continues after network outages once initialized.

The library additionally exposes diagnostic, energy and property APIs, not yet exposed as new Homey controls. BB and alternate model protocols are incomplete. Do not claim universal Midea compatibility.

## Test the exact preview

In the library checkout at the pinned commit:

```sh
npm install
npm run test:all
npm pack --dry-run
```

The library does not currently track a lockfile; record the resolved dependency versions for release.

In this Homey checkout:

```sh
npm ci
npm run test:capabilities
homey app validate
homey app run --remote
```

The test script runs both capability and address recovery tests. Git and npm network access are required. No package or app-store publication is included.

## Release gates

- Confirm clean install/build and all regression tests on the exact pinned library.
- Upgrade an existing Homey device without re-pairing; verify capabilities and existing Flows.
- Pair a new AC and verify reported controls, mode/setpoint/fan/swing and supported optional functions against physical readback.
- Verify MSmartHome and NetHome Plus credential retrieval and local authentication on this exact build. The MSmartHome fix was previously reported working; this is not a new live result.
- Verify DHCP address change, temporary Wi-Fi outage, restart and authentication failure.
- Keep diagnostic controls and unsupported model/protocol families out of release claims.

The previous audit reported 51 library tests and six Homey tests; four address recovery and two additional Homey regression cases are included in this branch. New results must be recorded before release; test definitions alone do not prove execution.

## Extended Homey controls (experimental feature branch)

Nineteen additional capability IDs are supported by this integration (not necessarily by every AC):
- `thermostat_sleep`
- `thermostat_display`
- `thermostat_ionizer`
- `thermostat_silent`
- `thermostat_follow_me`
- `thermostat_self_clean`
- `thermostat_ieco`
- `alarm_filter`
- `alarm_defrost`
- `measure_operating_hours`
- `measure_compressor_frequency`
- `measure_fan_speed_indoor`
- `measure_fan_speed_outdoor`
- `midea_error_code`
- `measure_power`
- `meter_power`
- `measure_humidity`
- `measure_current`
- `measure_voltage`

Controls are added after a valid reported value, with explicit B5 support where available. Sleep requires the compatible C0 setting because no reliable B5 sleep flag exists. Property writes use actual readback; display toggles only when its current reported state differs. Follow Me controls the reported mode bit, not external temperature scheduling. The filter reset Flow requires explicit opt-in after confirming the standard model profile; never run it automatically.

Select the correct energy encoding in device settings (disabled by default). Telemetry groups 0/1/2/3 are opt-in independently and require actual returned readings. The raw status code is not a model-specific fault diagnosis. Optional polling rotates through one task every 30 seconds or longer and never marks the AC unavailable solely due to an optional query error. Previously added capabilities are not removed when settings are disabled; values retain the last reported reading. Existing standard capabilities keep their existing IDs. Custom fan RPM capabilities use separate indoor/outdoor IDs to avoid conflicts with existing fan controls. No model-specific BB commands or unverified diagnostic write functions are exposed. These changes still require Homey manifest validation and physical tests.
