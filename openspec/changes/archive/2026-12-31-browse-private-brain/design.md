## Context

The synthetic publisher can change its Git collection. Connecting it to personal notes would extend an existing write grant.

## Goals / Non-Goals

Answer which source supports a decision. Keep Git authoritative, preserve the editor and exclude personal writes, attachment serving and assistant access.

## Decisions

Use a dedicated private origin with an owner check on a protected Unix socket. A timer reads regular Markdown blobs from local main into a volatile snapshot. The isolated service sees only the projection. Use paths within one revision to resolve links and content IDs for downloads. Show source paths and the commit. Treat raw HTML as text. Keep the hosted sample independent of the reader.

## Risks / Trade-offs

A local checkout can lag another device. Display its revision. Unresolved targets stay plain text. Revoke access by withdrawing the dedicated route and stopping the reader and timer. Rebuild from the original Git repository after recovery.
