# Midea for Homey — architecture

## Homey driver

- `drivers/airco/device.ts`: Homey lifecycle, serialized device operations (including live Flow conditions), polling orchestration and capability publication. A bounded consecutive failure count stops polling and marks the device unavailable; explicit Repair reinitializes it.
- `drivers/airco/driver.ts`: Homey Flow registration and pairing/repair entry points.
- `connection/`: authenticated address recovery and pairing/repair.
- `control/`: native climate commands, reported state mapping and extended controls.
- `telemetry/`: optional readings, polling scheduler, freshness and bounded read-only diagnostic sessions. External sensor actions accept numeric Flow values on the device queue. Each expires after five minutes. External energy uses separate display capabilities while the physical meter owns accounting.
- `energy/`: internal source selection and persistent energy accounting, integrating measured power when needed. External meter readings bypass this algorithm.
- `maintenance/`: local filter counter and opt-in physical filter reset.
- `capabilities/`: extended capability model and Flow comparisons.
- Existing top-level imports remain as compatibility facades. Device settings IDs, Flow IDs and capability IDs are stable.

## Dashboard widgets

Edit `widget-src/`, not the generated `widgets/airco-*/public/{index.html,widget.js,style.css}`.
The shared runtime, component helpers, SVG instruments, translations and base CSS are combined with each widget's dedicated renderer and stylesheet by `scripts/build-widgets.cjs`. Each packaged widget is self-contained and makes no secondary JavaScript/CSS requests.
Custom widget metadata is read from the composed app manifest; only system capabilities and the fan percentage UI scale are defined in the widget layer. Only Control, Technical and Maintenance renderers are built. The older Overview, Energy and Comfort renderers are removed from the runtime.

## Code quality

Use Google-style Prettier, readable English comments, one blank line between function declarations and class methods, and small modules with clear responsibilities. Preserve existing behavior during refactors. The TypeScript AST spacing check applies to function declarations, arrow-function declarations and class methods. Run `npm run format`, `npm run format:check`, `npm run test:capabilities` and Homey manifest validation. Widget browser CI additionally exercises real power clicks and collapsed dashboard rendering. Diagnostic screenshots are written outside the packaged widget directories; the six App Store previews are separate, text-free 1024 × 1024 transparent PNG illustrations and must never be replaced by screenshots.

The protocol library is maintained separately; the exact installed Git revision is recorded in package-lock.json. A formatting-only change to that library must be tested before updating the app's dependency pin.
