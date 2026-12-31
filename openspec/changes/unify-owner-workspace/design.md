## Context

The read-only library uses an isolated Unix socket and a projection of committed notes. Moving it into the static container would expose the projection to an additional process.

## Goals / Non-Goals

Keep the private reader and sample distinct behind one HTTPS address. Keep synthetic editor and assistant grants unchanged. Preserve offline and widget storage.

## Decisions

Route only the knowledge path to the reader through Tailscale Serve. Require the exact owner login, HTTPS host and origin checks on the protected socket. Serve assets and reads under that path. Use one React tree for the Filing Desk and React text rendering for imported content. Require the same commit on GitHub, local main and the release manifest.

## Risks / Trade-offs

The shared origin increases the impact of script injection. Keep external resources out of the reader, restrict source links, disallow caching and test hostile input. Keep the prior images and reader files for coordinated reversal.
