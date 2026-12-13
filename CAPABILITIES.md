# Capability-aware Homey 2.0.0

Homey 2.0.0 pins library version 1.1.11 to the Gitflow merge commit d3decb68d62e0b684c53b5be845331e0e0b7bb1a on develop, including the MSmartHome applianceCodes fix, protocol audit and clean-install TypeScript corrections. The Git dependency must match package-lock.json.

## Behaviour

- New devices expose confirmed optional capabilities; unknown support stays unknown. Basic controls remain available if discovery fails.
- Capability snapshots are cached and merged. Existing capabilities are not removed automatically, preserving Flow references.
- Explicitly unsupported functions and resulting modes are rejected. Reported temperature limits and resolution are applied.
- Optional controls update from device readback rather than optimistically setting absent Homey capabilities.
- Missing temperature and frost fields do not overwrite existing readings.
- NetHome Plus and MSmartHome remain available; startup uses the stored provider when retrieving credentials.
- Automatic address recovery matches the existing device ID and authenticates with saved LAN credentials before adopting a changed address. Failed authentication or timeout leaves the old address and credentials intact. Polling continues after network outages once initialized.

The app exposes supported diagnostic, energy and property APIs as optional Homey capabilities and Flow cards. BB and alternate model protocols are incomplete. Do not claim universal Midea compatibility. See [RELEASE_NOTES.md](RELEASE_NOTES.md) for version 2.0.0 changes and release gates.

## Test the exact release build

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

The last integrated pre-version-bump CI passed 56 library tests and 50 Homey tests, including simulated widget startup. Re-run checks on the exact 2.0.0 commit; physical hardware and publish-level validation remain release gates.

## Extended Homey controls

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
- `measure_compressor_current`
- `measure_compressor_voltage`

Compressor current and voltage are diagnostic signals, not measured mains power. Do not multiply them to calculate Homey Energy. Outdoor-unit power estimates are explicitly marked as approximations. For separately metered installations, exclude the duplicate device from Homey Energy.

Controls are added after a valid reported value, with explicit B5 support where available. Sleep requires the compatible C0 setting because no reliable B5 sleep flag exists. Property writes use actual readback; display toggles only when its current reported state differs. Follow Me controls the reported mode bit, not external temperature scheduling. The filter reset Flow requires explicit opt-in after confirming the standard model profile; never run it automatically.

Select the correct energy encoding in device settings (disabled by default). Telemetry groups 0/1/2/3 are opt-in independently and require actual returned readings. The raw status code is not a model-specific fault diagnosis. Optional polling rotates through one task every 30 seconds or longer and never marks the AC unavailable solely due to an optional query error. Previously added capabilities are not removed when settings are disabled; values retain the last reported reading. Existing standard capabilities keep their existing IDs. Custom fan RPM capabilities use separate indoor/outdoor IDs to avoid conflicts with existing fan controls. No model-specific BB commands or unverified diagnostic write functions are exposed. Debug manifest validation has passed on the previous build; physical tests and exact release validation remain required.

## Automatic feature manager

The feature manager rotates read-only probes, retains confirmed evidence on transient errors, backs off failures, and refreshes B5 discovery every six hours. The rescan Flow resets probe backoff and refreshes discovery. Automatic read-only telemetry can be disabled; prior individual diagnostic opt-ins remain available. No writes are used to discover support. Group responses confirm readable fields, not every possible control; generic zero values may still require model validation. Energy scaling stays explicit (no guessing). Cached probe outcomes are stored as mideaFeatureDiagnostics; the B5 snapshot remains in mideaCapabilities. Existing capabilities are not removed automatically.

New controls: thermostat_breezeless, thermostat_indirect_wind, thermostat_jet_cool, thermostat_sound, thermostat_fahrenheit, thermostat_vertical_angle, thermostat_horizontal_angle, thermostat_power_limit, thermostat_fresh_air_speed, midea_target_humidity. Additional read-only diagnostics: midea_breeze_control_raw, midea_airflow_direction_raw, midea_cascade_raw, measure_powered_hours, measure_cycle_hours, measure_cycle_energy, measure_compressor_target_frequency, measure_fan_target_speed, measure_outdoor_unit_power, measure_coil_temperature_indoor, measure_coil_temperature_outdoor, measure_discharge_temperature, measure_diagnostic_vertical_angle, measure_diagnostic_horizontal_angle, midea_water_pump_running. Numeric breeze, direction and cascade fields are deliberately read-only until their model-dependent value semantics are established. Follow Me external temperature is a single explicit Flow action; users schedule fresh readings using Flows and the mode must be active. Unknown or unsupported writes are rejected. Smart Eye/independent aux heat, special ECO, natural wind, comfort/dry function, automatic humidity regulation and BB/alternate protocols are not enabled without a reliable feature/profile and command mapping. Homey capability-based Flow filters may not refresh immediately after dynamic addCapability; actions also enforce availability at runtime.

Automatic energy selection is limited to a positively advertised BCD format; binary scaling still needs explicit selection. Explicit Disabled remains respected. Group-5 unknown fields require positive evidence (valid humidity, active defrost, nonzero fan speed), with later false/zero values accepted after confirmation; explicit unsupported flags win. The stored probe evidence is restored on restart. A reported pump false alone does not establish a pump sensor.

Fan preset choices follow the reported B5 speed flags when available. Legacy devices retain the full-speed choice for Flow compatibility; explicitly unsupported named presets are rejected. Alternate group-3 outdoor-fan readings never replace an explicitly supported group-5 sensor, and an unknown zero RPM alone does not establish support.

## Model profiles and experimental protocol extension

The pinned library is version 1.1.11, commit d3decb68d62e0b684c53b5be845331e0e0b7bb1a, merged into develop from feature/model-protocol-profiles. C0 advanced state bits (Smart Eye, auxiliary heating, natural wind, comfort, internal dry and power-saving) are behind a confirmed C0 profile and positive hardware evidence. Explicit B5 support is required for Smart Eye/aux heat; generic C0 flags without B5 require a previously observed true state, retained on restart. The independent auxiliary heat layout is never inferred from generic B5; it requires explicit profile selection. Standard filter reset is refused under the alternate layout. BB group 10/11/30 read-only diagnostics can be opted into on an already-working C0 device. BB writes and A0/A1/7E adapters are isolated library APIs, not automatically selected by Homey. No claim is made that BB-only devices can pair or that BB service reset is verified. Timers, scheduling, PMV writes and unresolved model-specific layouts remain blocked pending protocol evidence and captures. The MSmartHome login path is unchanged.

## Comparison Flow cards

Added 63 explicit change/crossing triggers and 37 comparison conditions. Threshold triggers receive the previous and current confirmed reading and only match a strict crossing (first sample, unchanged or nonfinite readings never trigger). Discrete codes use equality; enum conditions and exact transition triggers cover fixed louver positions and power limit. Standard and optional sensor capabilities use the same path; device filters and runtime presence checks prevent use on unsupported devices. Conditions compare the last reported Homey reading, not a synchronous hardware query. Existing automatic changed/true/false triggers and actions remain unchanged. The new thresholds are sampled at the device's existing poll rate, not continuous or historical events.

## Dashboard widgets

Six widget packages (control, multi-device overview, energy, comfort, technical monitoring, maintenance) are included. Minimum Homey firmware is raised from 12.2 to 12.3 for SDK widgets. Each widget stores an explicit selection per instance using only the app's paired AC IDs; no global Homey API permission is requested. Single widgets require selection if multiple devices exist; overview and energy initially show all paired ACs and support choosing a subset. API writes are scoped to selected available devices, whitelisted controls and valid values/options, and use the existing serial command/readback path. No access to cloud credentials or LAN keys is exposed. Technical and energy widgets have no write endpoints; maintenance supports read-only rescan, not filter reset. Dutch/English, light/dark styling, dynamic height and refresh settings are included. Energy totals are cumulative meter readings; the daily subtotal is the measured increment since the first valid daily observation and is explicitly partial (not midnight-to-midnight). A meter reset or scaling change never creates fictitious energy. The chart is a session trend, not historical Insights data. Costs are optional estimates based on a user-entered price. Widget UI and packaging still require physical Homey/mobile dashboard validation. See https://apps.developer.homey.app/the-basics/widgets.

Both widget picker themes include representative, illustrative PNG previews with sample values (not screenshots from connected hardware). The CLI manifest validation runs separately from regression tests.

## Homey startup compatibility

Existing devices may report a capability as present before its options can be accessed by the SDK. Capability configuration errors are isolated per capability and retried after a successful basic poll; listeners are retried without duplicate registration. State publication tolerates missing option metadata. Widget snapshots continue to show other capabilities and disable writes to a capability with unavailable options. No device re-pairing or automatic removal is required by this migration.

## Capability icons

All 58 app-defined capabilities use filled Material Design Icons from Pictogrammers (version 7.4.47, pinned upstream commit `9e04201d4557e729822fb57f62a316c3dea1d4a8`), stored in `assets/capabilities`. The icons use a 24×24 viewBox, transparent background, one filled path and no SVG strokes, transforms or other shape elements. The previous stroke-based icons lost their lines in the Homey iOS client. The system capabilities retain their built-in icons. IDs, paths, existing Flows and capability semantics are unchanged. Regression tests enforce the filled-path format and manifest/Compose references. Physical mobile rendering still requires confirmation. See `assets/capabilities/NOTICE.md` for attribution and licenses.

## Swing and fixed louver positions

The confirmed C0 swing mode overrides the displayed fixed position of each actively swinging axis with enum value `0`. Both axes are cleared for BOTH; single-axis swing clears only that axis. Later B1 property readings cannot restore a stale fixed position while the corresponding axis is swinging. This is a Homey state normalization, not an additional hardware SET. Fixed-angle writes refresh C0 state after successful property readback. The other axis and unsupported capabilities are left unchanged.

## Continuous fan speed

C0 fan speed is a requested setting, not measured motor RPM. All manual integer values 1–100 update the existing preset enum by range (1–20 silent, 21–40 low, 41–60 medium, 61–80 high, 81–100 full). The optional `thermostat_fan_speed_percentage` slider is added only when B5 confirms `fanCustom`. It preserves the exact reported percentage; 0 is an explicit Auto sentinel for protocol codes 101/102. Unrecognized or missing readings are not interpreted as Auto. Percentage writes require confirmed hardware support and matching C0 readback. The existing preset IDs, write values and Flow cards are unchanged. The new slider has its own action, changed and comparison cards. Physical fan RPM remains independent.

The native Homey fan slider uses 0–1 (step 0.01), with 0 meaning Auto. 0.49 displays as 49%; Midea continues to use integer percentages. The numeric action, comparisons, crossing trigger tokens and widget API keep 0–100 input/output, while the automatic capability-changed token reflects the native 0–1 scale and is explicitly labeled. The selector follows the original range grouping; there is no Custom choice. The native slider title is set, but the client may hide it for a single slider. No capability removal is needed.

The native fan slider explicitly declares `%` units both in the manifest and in dynamic capability options, so Homey can format 0.53 as 53%. Do not remove the percent unit or convert the internal slider value back to 0–100.

## Widget startup and runtime validation

The six dashboards now package a self-contained HTML entry point with inline CSS and browser JavaScript generated from each widget's source assets. Browser scripts are excluded from Node TypeScript compilation. The documented `window.onHomeyReady` callback releases the loading screen with a concrete initial height, then requests a snapshot with the actual instance ID. API failures and snapshot timeouts are visible rather than silently leaving a blank widget. Content height is measured independently of the previous viewport. The existing per-instance device selection remains intact; other valid widget IDs are encoded for storage. A VM smoke test executes the packaged HTML script against actual widget API handlers with a simulated Homey and DOM. Physical dashboard verification is still required.

## Smart Filter Management (2.0.1 development)

The local per-device counter starts only when a user explicitly confirms a real filter cleaning. No existing filter is assumed clean. The default 240-hour interval is configurable from 200 to 2000 hours. The counter estimates powered-on time from consecutive successful C0 samples; it is not measured fan runtime or actual filter dirt. No time is added across failed queries, restarts, invalid clocks, long gaps, or observed power transitions. A checkpoint is written at least every accumulated minute of use and on observed power-off. A sudden app restart may lose an uncheckpointed interval. The local status, estimated used/remaining hours, interval percentage, last cleaning timestamp and separate `alarm_filter_local` are available after initialization (status is available before it). The original device-reported `alarm_filter` and opt-in physical reset action remain unchanged and separate. The MSmartHome cloud maintenance counter has not been reverse-engineered. The maintenance widget supports multiple selected devices, local interval configuration and explicit two-step cleaning confirmation; it never sends a hardware reset. Flow actions are similarly local. This is an estimate based on sampled power state, not a maintenance guarantee; users must still clean filters according to their manual and actual conditions.

## Readable status messages (next release)

The raw numeric `midea_error_code` is retained with its existing Flow cards. A read-only localized `midea_error_description` string reports code 0 as no fault reported and other, unverified C0 codes as unknown status code with the original decimal number. Code 29 (0x1D) has no verified model-specific meaning yet; do not infer a filter reminder, defrost or failure from it. The C0 decoder in msmart and the Midea Q1B Lua reference (https://github.com/mill1000/midea-msmart/blob/04cdb96fbcbccdf75fe0772503c3bb772ff6af89/reference/0xAC/T_0000_AC_00000Q1B_2024013001.lua) agree on the raw byte, but do not supply a translation table. See also https://github.com/nbogojevic/midea-beautiful-air/blob/4a8674496e2e110d4b27d6eb013727b3646f7512/midea_beautiful/appliance.py for the meaning of zero. Missing/invalid readings do not overwrite last confirmed data. The new string-changed Flow can pass the actual text to a notification. The status translation itself introduces no control writes or hardware resets.

## Generated app manifest

Edit `.homeycompose/app.json`, capability/Flow definitions and driver/widget Compose files rather than editing the generated root `app.json` directly. `homey app validate --level debug` regenerates it. Commit the actual generated manifest together with its Compose sources. CI verifies `git diff --exit-code -- app.json` after validation. If a local Homey build only changed generated output and blocks a pull, inspect `git diff -- app.json` and restore the generated file with `git restore -- app.json` before `git pull --ff-only`. Never discard intentional source changes. Different CLI versions may generate different output.

### Native energy probe

The Advanced Flow action `midea_probe_energy` explicitly reads C1 group 4 even if energy support is not advertised. The JSON token and `[Energy Probe]` log contain the status, before/after operating state, matching raw payloads, and all five candidate decodings. No candidate is published as measured power or energy. A missing response or transport error does not imply zero consumption. Run separately per indoor unit and compare shared outdoor systems before assigning energy.

### Outdoor energy calibration and sampling

For independently powered single-split systems with verified group 07 readings, select Outdoor unit power as the energy source. The calibration percentage defaults to 100%; 107% means multiply both the published watts and future integrated kWh by 1.07. Previous energy totals are never recalculated. The diagnostic outdoor power remains unmodified. Use a meter for validation, not as a runtime dependency. A 5-second device polling interval is optional (default remains 15 seconds); group 07 is prioritized and eligible after 4 seconds, but serialized requests and backoff can make the actual interval longer. Missing samples break continuity and all-zero native group 04 placeholders are rejected. Driver defaults avoid invented static on/off wattages; existing user-defined Homey Energy settings can override those defaults. For a shared outdoor unit, do not enable energy estimation on both indoor units until shared-vs-individual telemetry has been verified. Exclude any duplicate physical meter or airco from Homey Energy manually. No automatic multi-split allocation is implemented yet.

### Automatic energy (recommended)

Automatic is the default and needs no user-entered calibration. It prefers fresh native power when the format is supported and the readings pass basic validity checks; otherwise it can use group 07 after two positive active-power samples. The app integrates the selected watts into a local monotonic kWh total and breaks continuity on source switches. It does not infer a calibration coefficient without validated model evidence. The automatic polling target is 5 seconds while on and 15 seconds while off, with serialized requests and retry backoff. Actual intervals can be longer. Existing explicit energy modes are retained as diagnostic overrides. Outdoor fallback is conservative when multiple indoor units are paired: it permits an estimate for a single active unit only when all other paired units have fresh off states; when several are active or peer state is unknown it withholds the estimate. This is not topology detection and cannot detect an unpaired indoor unit on the same outdoor system. Automatic multi-split allocation and validated per-model correction remain future work.

### Automatic signal discrimination and quality

When several paired indoor units run simultaneously, automatic outdoor fallback now also accepts repeatedly distinct, closely timed compressor-frequency and outdoor-power signals. Three independent paired compressor samples across at least 20 seconds are required, with frequency difference at least 12 Hz and power difference at least 150 W. Stale, similar or absent signals reset evidence. This is intentionally a conservative heuristic, not verified physical topology or a guaranteed allocation of shared energy. It may suppress estimates for independent units running similarly, and needs validation on real multi-split systems. Energy queries get priority even during discovery. The read-only energy-quality capability distinguishes native power, outdoor estimate, ambiguous outdoor unit, unavailable data and disabled measurement. No user setting or external meter is required.
