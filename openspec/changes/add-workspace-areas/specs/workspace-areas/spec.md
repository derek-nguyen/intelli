## Purpose

Help an owner decide which commitments need attention across projects that serve several areas of their life.

## ADDED Requirements

### Requirement: Named areas and shared projects

The owner SHALL be able to create an Area with a trimmed name of 1–200 characters and link zero or more existing Initiatives to it. An Initiative SHALL belong to zero or more areas with one link per pair. Each area and link SHALL have a stable ID independent of names. Each Commitment SHALL retain its original ID and single Initiative. Links SHALL leave goals, versions of existing records and access rights unchanged.

#### Scenario: One project serves two areas
- **WHEN** the owner links studio to Business and Finance and reopens the app
- **THEN** both areas reference the same studio ID and interview still references studio with goals income and lead

#### Scenario: Names are display values
- **WHEN** two areas have the same trimmed name
- **THEN** both remain distinguishable by ID and selecting one links only that ID
- **AND** blank or overlong names fail without creating an area

### Requirement: Dated commitment lists

Workspace SHALL use the requested UTC day D for visibility and completion in both views. Include only accepted, dated commitments with a visible project and no completion on or before D. Today SHALL include due dates through D. Week SHALL include the Monday through Sunday containing D, plus older outstanding work. Mark dates before D overdue, D due today and later dates upcoming. Return each Commitment ID once, sorted by due date then ID before pagination.

#### Scenario: Week across a year boundary
- **WHEN** D is 2026-01-01 and open work is due December 28, December 29, January 1, January 4 and January 5
- **THEN** week includes the first four as overdue, overdue, due today and upcoming respectively, and Today includes only the first three
- **AND** completed by D, suggested and undated work is absent from both

#### Scenario: Shared work across pages
- **WHEN** studio belongs to Business and Finance on 2026-01-05 and a caller pages through work one item at a time
- **THEN** interview occurs once overall and once under each separate area filter with the same ID and both visible goal IDs
- **AND** its January 6 completion excludes it on January 6

### Requirement: Private owner companion

The private reviewer app SHALL open Workspace on Today and offer week, area and unassigned filters, area creation, existing project selection, linking and review of pending suggestions with reason and explicit approval or rejection. It SHALL distinguish loading, sign-in, unavailable, empty, pending, conflict and saved states on phone and desktop.

#### Scenario: Start without assignments
- **WHEN** the owner opens Workspace with projects but no visible areas
- **THEN** it offers creation and shows those projects under Unassigned
- **AND** a new empty area offers linking, distinguishes no available projects from no matching work and never substitutes sample tasks

#### Scenario: Review and recover
- **WHEN** the owner compares a pending link with current assignments and approves it
- **THEN** success refreshes affected lists and a conflict instead offers reload without automatic resubmission

#### Scenario: Sample stays independent
- **WHEN** someone opens offline Today or the hosted sample
- **THEN** neither exposes the reviewer interface and offline Today retains its local date, sample label, priorities, events and filing link without network requests or storage changes
