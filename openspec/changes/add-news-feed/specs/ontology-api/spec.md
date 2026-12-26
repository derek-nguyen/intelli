# Spec Delta

## ADDED Requirements

### Requirement: Optional news in the Today read

The authenticated Today HTTP view and MCP `get_today` SHALL support an optional `includeNews` boolean. When true, both SHALL return the same permitted briefing under `news`, independently of task pagination. Without the option or with false they SHALL preserve the existing response. The option SHALL NOT confer additional permissions or add a tool to the reader or writer.

#### Scenario: Ask through Composio for You

- **WHEN** the authorized reader requests Today with news enabled and the same as-of time as an HTTP read
- **THEN** it receives the same eligible stories, source status and match reasons alongside the existing commitments
- **AND** the reader still discovers exactly six read tools and the action-only connection cannot invoke this read

#### Scenario: Existing caller or unavailable news

- **WHEN** a client omits the option
- **THEN** the response omits news and preserves existing items and pagination
- **AND** opting in during a feed outage still returns the existing items alongside unavailable news

#### Scenario: Inspect an earlier date

- **WHEN** a requested day predates the oldest available news snapshot
- **THEN** news is unavailable for that day and no later headline, match or refresh is substituted
