## MODIFIED Requirements

### Requirement: Private navigation
Hosted workspace navigation SHALL open Knowledge Base at `/knowledge` on the same HTTPS origin on desktop and phone. The sample and offline packages MUST contain no personal content.

#### Scenario: Open Knowledge Base
- **WHEN** the owner follows Knowledge Base from Home or Decision review
- **THEN** the reader loads on the same origin and provides a link back to Home

### Requirement: Owner access
Every reader page, asset, search, note and download under `/knowledge` SHALL require the configured owner through the private HTTPS proxy, allow reads only and disable caching. Assistant grants MUST stay separate.

#### Scenario: Reject an unauthorized request
- **WHEN** the request has a missing or wrong identity, unexpected host, public forwarding or untrusted origin
- **THEN** the reader refuses without returning note metadata or content

#### Scenario: Deny writes
- **WHEN** an authenticated owner sends a write to the reader
- **THEN** the reader rejects it without modifying the source
