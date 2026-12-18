# Private deployment

## Purpose

Provide a stable private address for testing Intelli across devices while protecting the owner's research and preserving offline use.

## ADDED Requirements

### Requirement: Private access
The hosted edition SHALL be available over HTTPS only to permitted clients on the private network. Remote clients MUST NOT be able to bypass that policy through a direct service address.

#### Scenario: Open the sample on two devices
- **WHEN** the owner opens the private address from an authorized phone and laptop
- **THEN** both display the same release of Intelli with a visible sample label

#### Scenario: Reject other clients
- **WHEN** a client outside the private network or an unauthorized client inside it attempts to access Intelli
- **THEN** neither the private address nor a direct request to the host's application port returns Intelli content

### Requirement: Sample content only
The hosted release SHALL contain only reviewed application assets, sample records and public examples. It MUST exclude personal records, private research metadata, credentials and local caches from the entire release package.

#### Scenario: Package a checkout containing research
- **WHEN** the hosted edition is built alongside an offline catalog, local configuration and cached downloads containing distinct test markers
- **THEN** none of those markers or private source links appear in any distributed file or image layer
- **AND** requests for those excluded files return no content from them

### Requirement: Independent workspaces
Intelli SHALL disclose that hosted research stays in the current browser and origin. The hosted edition MUST preserve offline use and MUST NOT transfer saved work between origins or devices.

#### Scenario: Move between offline and hosted research
- **GIVEN** an existing shortlist in the standalone offline tool
- **WHEN** the owner saves a different shortlist in a fresh hosted browser profile and reloads it
- **THEN** the hosted shortlist persists there and a second fresh device starts without either shortlist
- **AND** reopening the original offline file without a network connection shows the original shortlist

### Requirement: Controlled releases and recovery
Only a tested, explicitly approved version SHALL replace the active release. The operator SHALL be able to identify the active version and recover the last working version at the same private address.

#### Scenario: Candidate lacks approval or fails tests
- **WHEN** a candidate lacks approval or fails a release check before promotion
- **THEN** the current release remains available unchanged

#### Scenario: Recover from a failed rollout
- **WHEN** the replacement fails to load a sample page and the operator rolls back
- **THEN** the previous version and its working sample page are available at the original address
- **AND** the browser retains its saved shortlist
