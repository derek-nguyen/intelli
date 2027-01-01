# Proposal

## Why

Agents can confirm a save and read a UUID but must guess the owner reader address. A direct link lets the owner open the saved note from the reply.

## What Changes

Enhance personal MCP results (`feat`) with an absolute reader URL for reads and verified saves. Provide an ID and URL per saved note for batches. Keep the existing IDs, history and status.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ontology-api` gains personal note links in Horizon responses.

## Impact

Horizon adds fields to its personal tool schemas and results. Clients can display the link without interpreting the source URL or path. Local tools, studio results, private HTTP responses, stored data, permissions and the reader stay unchanged. Deployment is separate.
