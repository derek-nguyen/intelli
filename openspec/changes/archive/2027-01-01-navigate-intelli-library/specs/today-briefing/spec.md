## ADDED Requirements

### Requirement: Two levels of navigation
Intelli SHALL keep Home, Goals and Opportunities available above local navigation and include Knowledge Base in the paired workspace. Goals SHALL use the available sample milestones without exposing reviewer access.

#### Scenario: Move between tools
- **WHEN** a reader switches from Home to Goals and then Opportunities
- **THEN** local links change to match the selected section and both Decision review and SEC Filing Analysis remain reachable on phone and desktop

#### Scenario: Standalone boundaries
- **WHEN** opening offline Home or the standalone filing page
- **THEN** sample destinations work without private routes or network requests and the embedded filing widget stays independent
