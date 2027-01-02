# Proposal

## Why

A self-hosted owner using a private identity provider currently has to enter another password. An optional OpenID Connect sign-in can authenticate the existing owner while keeping local recovery available.

## What Changes

Add a second sign-in choice for installations with an HTTPS origin and a configured confidential client. Accept a single issuer and subject. Keep the password flow and independent agent credentials.

## Capabilities

### Modified Capabilities

- `self-hosting` gains optional OIDC for the existing owner.

## Impact

The account page, app server, Compose secret, runtime dependencies and operator documentation change. No new service, user, storage migration or MCP permission is needed.
