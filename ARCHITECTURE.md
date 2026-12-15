# Midea for Homey — architecture

## Homey driver

- `drivers/airco/device.ts`: Homey lifecycle, serialized device operations, polling orchestration and capability publication.
- `drivers/airco/driver.ts`: Homey Flow registration and pairing/repair entry points.
- `connection/`: authenticated address recovery and pairing/repair.
- `control/`: native climate commands, reported state mapping and extended controls.
- `telemetry/`: optional readings, polling scheduler, freshness and bounded read-only diagnostic sessions. `external-sensors.ts` is the local Homey API adapter and validation; `external-sensor-controller.ts` owns each air conditioner's external sensor links, polling and recovery. No central sensor poller. Only meter ownership and restoration records are shared. New external energy links are read-only toward the physical meter; the AC changes only its own Energy exclusion using the SDK and verifies the Homey-generated setting through the local Web API, matching the Midea driver and paired device identity. Legacy external writes retain recovery records.
- `energy/`: source selection and persistent energy accounting, using measured cumulative differences where available and integrating measured power otherwise.
- `maintenance/`: local filter counter and opt-in physical filter reset.
- `capabilities/`: extended capability model and Flow comparisons.
- Existing top-level imports remain as compatibility facades. Device settings IDs, Flow IDs and capability IDs are stable.

## Dashboard widgets

Edit `widget-src/`, not the generated `widgets/airco-*/public/{index.html,widget.js,style.css}`.
The shared runtime, component helpers, SVG instruments, translations and base CSS are combined with each widget's dedicated renderer and stylesheet by `scripts/build-widgets.cjs`. Each packaged widget is self-contained and makes no secondary JavaScript/CSS requests.
Only Control, Technical and Maintenance renderers are built. The older Overview, Energy and Comfort renderers are removed from the runtime. No additional application feature or visual redesign is intended.

## Code quality

Use Google-style Prettier, readable English comments, one blank line between function declarations and class methods, and small modules with clear responsibilities. Preserve existing behavior during refactors. The TypeScript AST spacing check applies to function declarations, arrow-function declarations and class methods. Run `npm run format`, `npm run format:check`, `npm run test:capabilities` and Homey manifest validation. Preview CI additionally exercises real browser power clicks and collapsed dashboard rendering.

The protocol library is maintained separately and pinned by an exact Git revision. A formatting-only change to that library must be tested before updating the app's dependency pin.
