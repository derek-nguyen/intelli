## ADDED Requirements

### Requirement: Optional single-owner OpenID Connect
The app SHALL offer optional confidential OIDC sign-in for an existing owner on HTTPS and require a verified ID token matching the exact configured issuer, audience and subject. It SHALL keep local password recovery and independent MCP credentials.

#### Scenario: Authorized owner
- **WHEN** the configured owner completes the browser-bound authorization code flow with valid state, nonce and S256 PKCE
- **THEN** Intelli issues the normal owner browser session without creating an account or granting MCP access

#### Scenario: Untrusted callback
- **WHEN** the callback is expired, replayed, from another browser or contains an invalid token or different identity
- **THEN** no owner session is created and no provider details are disclosed

#### Scenario: Local recovery
- **WHEN** the identity provider is disabled or unavailable
- **THEN** local password sign-in remains available and existing MCP credentials keep working
