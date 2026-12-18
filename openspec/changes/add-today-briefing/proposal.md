# Proposal

## Why

Intelli currently opens on SEC findings. A short morning review would help the user decide what needs attention before jumping into research. Test the idea offline with sample data before connecting any personal accounts.

## What Changes

- Add a separate Today page with the local date, priorities and upcoming calendar events.
- Show which source each item came from and when it was refreshed. Distinguish an empty day from a missing or outdated source.
- Let the user open the existing Filing Desk without changing its saved work.
- Keep the first version read-only. Live integrations, scheduling, account access and changes to tasks are outside this proposal.

## Capabilities

### New Capabilities

- `today-briefing` covers the morning review, source status and access to Filing Desk.

### Modified Capabilities

None.

## Impact

Add an offline entry point, synthetic examples and browser checks to the existing static build. Preserve the standalone Filing Desk, embedded fragment and SEC downloader. No new runtime service or personal data is required.
