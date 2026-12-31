## Why

Opening personal notes currently changes origin and port. Owners need one stable entry point without publishing their records in the web image.

## What Changes

- **BREAKING** Move the owner reader from HTTPS 8462 to /knowledge on the workspace origin. Retire the previous listener after verification.
- Retain owner identity enforcement, read-only access, offline support and the independent pilot.
- Render the remaining Filing Desk views with React. Record production and main revision checks.

## Capabilities

### New Capabilities

### Modified Capabilities

- `private-library` — require same-origin navigation and owner checks on every reader route.

## Impact

Workspace navigation, reader URLs, Tailscale Serve, frontend components, browser tests and release instructions change. No database or source format changes.
