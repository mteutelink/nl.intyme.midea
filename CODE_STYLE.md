# Code style

Use Google JavaScript and TypeScript style as the baseline. The pinned Prettier formatter uses the google/gts formatting defaults (single quotes, no spaces inside object braces, trailing commas, unparenthesized single arrow parameters), with explicit two-space indentation, semicolons, LF and 80-column print width. HTML and CSS in widgets use Prettier for consistent layout. This is a formatting baseline, not a claim of full Google semantic style or lint compliance. Existing module conventions, public API names, Homey identifiers and protocol logic remain unchanged. The existing lint setup is not replaced.

- `npm run format`: format maintained source code and tests.
- `npm run format:check`: verify formatting without writing.
- `npm run test:capabilities`: run regression tests.

Generated output, lockfiles, binaries and the generated Homey manifest are excluded. The formatter is version-pinned through npm exec and is not a production dependency. The first baseline workflow runs only for the explicitly named initial configuration commit on the feature branch, tests before committing source changes, and never force-pushes. Subsequent CI checks are read-only.

References: https://google.github.io/styleguide/jsguide.html and https://google.github.io/styleguide/tsguide.html and https://github.com/google/gts.
