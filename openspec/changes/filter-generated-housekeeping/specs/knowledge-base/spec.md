# Knowledge Base

## Purpose

Help people find the original evidence behind a claim while retaining generated records for audit and recovery.

## ADDED Requirements

### Requirement: Compiled recall without generated housekeeping

Default and explicit compiled searches SHALL exclude a compiled note exactly when its YAML frontmatter declares the string `type: generated-housekeeping` for this purpose. Both semantic and regex matching SHALL apply this exclusion before ranking, limiting and page selection. Filenames, titles and body text alone SHALL NOT establish this classification.

#### Scenario: A generated report repeats a conclusion

- **WHEN** a marked digest and an authored note contain the same delivery claim and the authorized client searches compiled notes
- **THEN** the authored match retains its passage, methods and source citation and the digest consumes no result slots
- **AND** a paraphrase or a surviving retrieval method cannot surface the digest in compiled results

#### Scenario: Preserve authored navigation and ambiguous cases

- **WHEN** a user searches for matching unmarked index and log files or a note with a similar type or marker in its body
- **THEN** each remains eligible under its ordinary scope

#### Scenario: Investigate a report

- **WHEN** an authorized client explicitly searches all scopes or inspects correction impact
- **THEN** the matching marked report is eligible with the same ID and revision
- **AND** the classification leaves exact reads, history, links, source and inbox scopes, and byte-preserving exports unchanged
