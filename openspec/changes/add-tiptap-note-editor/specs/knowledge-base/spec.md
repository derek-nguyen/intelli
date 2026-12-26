# Knowledge Base

## Purpose

Let the owner ask an assistant to add or correct a diagram inside an authorized note and read it on a phone.

## ADDED Requirements

### Requirement: Assistant-authored diagrams
Intelli SHALL let an authorized assistant add and revise a flow, binary decision or one-level hierarchy within an eligible compiled note using the existing note tools. The owner SHALL NOT have to write diagram syntax, paste content, or open the editor. The existing evidence, scope, revision and publication controls SHALL apply.

#### Scenario: Diagram a documented decision
- **WHEN** the owner asks an authorized assistant to diagram what happens after QA and the target paragraph and evidence are unambiguous
- **THEN** a verified save leaves the paragraph intact and adds one editable decision with labeled pass and fail outcomes
- **AND** the note keeps its identity and previous revision, with evidence available for inspection

#### Scenario: Correct one branch conversationally
- **WHEN** the owner requests a supported change to one branch and the assistant supplies the current revision, unique matching diagram and supporting evidence
- **THEN** the verified revision contains one updated diagram, leaving unrelated note content intact
- **AND** retrying the identical request returns the same receipt without a duplicate edit

#### Scenario: Prevent incorrect publication
- **WHEN** access is insufficient, the note has changed, or the intended edit is ambiguous
- **THEN** no unauthorized, stale or ambiguous change is applied
- **AND** a held or pending change is distinguished from a verified save

### Requirement: Current note and version history
Intelli SHALL open one current note and offer a separate History panel. Authorized readers SHALL be able to preview older versions with available change attribution. Restoration SHALL preserve history and follow the existing write and publication rules.

#### Scenario: Inspect an assistant change
- **WHEN** the owner opens a note after two assistant edits
- **THEN** only the latest verified content is shown until History is opened
- **AND** History identifies the current version, shows permitted change details and opens older versions read-only
- **AND** dismissing a preview leaves the current note and any draft unchanged

#### Scenario: Restore without losing intervening edits
- **WHEN** an authorized owner confirms restoration of an eligible older version and publication succeeds
- **THEN** the selected content becomes a new revision of the same note, with the restoration and its source identified
- **AND** every prior version including the previously current one remains recoverable

#### Scenario: Protect a newer edit
- **WHEN** the owner cancels, lacks permission, has a conflicting draft or the current version changed after preview
- **THEN** the restoration does not replace the current note or discard the draft

### Requirement: Portable diagram display
The note view SHALL present supported diagrams locally with legible text alternatives, allow optional direct editing and preserve the underlying Markdown. Unsupported or unsafe content SHALL remain inert and recoverable.

#### Scenario: Open a diagram on a phone
- **WHEN** the owner opens a supported diagram on a 320-pixel-wide viewport
- **THEN** the labels and connections are readable without horizontal page scrolling or hover
- **AND** the owner can edit a label by touch, cancel without altering the note or undo a draft edit

#### Scenario: Preserve the source
- **WHEN** an authorized user exports or reopens a note containing a diagram
- **THEN** its Markdown retains the diagram labels, connections and direction and unrelated source is unchanged
- **AND** an unrecognized diagram or external action remains visible as inert source without executing instructions or making network requests
