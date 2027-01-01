# Design

## Context

The owner route reads an atomic file from the database worker. The former systemd timer used an unrelated Git checkout to write a different file. Both installers previously supplied a unit of the same name.

## Goals / Non-Goals

Remove the automatic Git integration and keep the approved one-time import, UUID migration and browser behavior. Leave the separate studio, private repository and release monitor in service.

## Decisions

Keep only the personal reader unit. Use generated snapshots in the reader tests, with repository fixtures confined to offline migration tests. Keep recovery records for older releases outside the live reader. Older receipt hashes remain valid against the archived projector. New reader manifests cover only installed reader files.

## Risks / Trade-offs

Legacy installations need to migrate before removal. Confirm the owner route and worker match, preserve history and verify restore before discarding a stale cache. A failed worker should leave the last complete view in place. Never switch the data source back to a checkout.
