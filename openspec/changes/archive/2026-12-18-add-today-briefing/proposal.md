# Today · Daily Briefing

## Why

Today is Intelli’s command center across Goals, Finance, Business, Career and Learning. Its first feature, the Daily Briefing, helps users decide what needs attention each morning. Test it offline with sample data before connecting any personal accounts.

## What Changes

- Add a separate Today page with the local date, priorities and upcoming calendar events.
- Show which source each item came from and when it was refreshed. Distinguish an empty day from a missing or outdated source.
- Link to SEC Filing Analysis, a tool in the Business domain’s Market Research workspace, while preserving saved research.
- Keep the first version read-only. Live integrations, scheduling, account access and changes to tasks are outside this proposal.

## Capabilities

### New Capabilities

- **Daily Briefing** (`today-briefing`) covers the morning review, source status and access to SEC Filing Analysis.

### Modified Capabilities

None.

## Impact

Add an offline entry point, synthetic examples and browser checks to the existing static build. Preserve the standalone and embedded versions of SEC Filing Analysis and the SEC downloader. No new runtime service or personal data is required.
