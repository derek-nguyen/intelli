## ADDED Requirements

### Requirement: Owner session controls

The signed-in owner interface SHALL offer Sign out only in Settings and SHALL omit the general Reload button on all tabs.

#### Scenario: Navigate owner tabs
- **WHEN** the owner opens Workspace, Knowledge Base, Goals and Settings on a phone or desktop
- **THEN** no tab shows a general Reload button and only Settings shows Sign out

#### Scenario: End the session
- **WHEN** the owner selects Sign out in Settings
- **THEN** the sign-in page appears and the previous session no longer grants access to private notes
