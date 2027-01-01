# Design

## Context

A single owner can issue revocable MCP credentials. Granting access to every user at an issuer would expose the entire workspace.

## Goals / Non-Goals

Support an operator-configured, confidential OIDC client for browser authentication. Keep issuer administration, enrollment and machine authorization separate.

## Decisions

Mount one read-only app secret with an exact issuer, subject, client ID and secret. Require an HTTPS origin. Start only from a same-origin browser request after local owner initialization. Use authorization code flow, S256 PKCE, nonce, state, a short-lived browser cookie and bounded single-use server state. Check the ID token signature and claims with a maintained library. Issue the normal session only for the pinned identity.

## Risks / Trade-offs

Restarting app cancels pending logins. Provider failure leaves password recovery available. Reject unknown users and avoid email linking. Never log codes or secrets. Disable by removing the optional configuration and recreating app.
