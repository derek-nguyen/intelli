# Decision review

After `npm ci`, run the following offline from the project root.

```sh
node tests/ontology.ts
node ontology/review.ts 2026-01-05
node ontology/review.ts 2026-01-07
node ontology/review.ts 2026-01-09
```

The output uses a fictional studio and local calendar dates. On Monday, follow `due` from one interview to two goals. Compare the three `scenarios` over twelve months. Losing the largest group of related accounts would remove $70,000 in annual receipts and leave negative $22,000 after debt payments with costs held fixed. Missing contracts and relief costs remain open. Each margin screen applies only to its stated strategies. The original acquisition screen stays separate from the proposed replacement.

Follow `skills` from the prospective role and the pilot through the lesson to a single forecast. On Wednesday the work sample appears. In `history`, compare seven hours of delivery to the four expected. On Friday the later choice pauses the pilot. The first choice retains its earlier target, criteria and sources. A checked filing supports the inventory claim only. A false payment or renewal flag means there is no supporting evidence for that offer.

## Interpreting the numbers

The example uses whole USD for calendar year 2025. Count distinct actual gross receipts to the owner. A payment ID represents a verified match across feeds. Owner compensation and distributions form the ownership subtotal. Outside wages and investment income also contribute to the total. Exclude revenue, retained profit, transfers, loans, returned capital and estimates. The without-wages figure holds investment income constant. None of these comparisons establishes readiness to leave employment.

Incomplete or stale coverage, conflicting payments, unverified identities and mixed currencies leave totals and gaps unknown. A supported subtotal can still be shown. An empty year needs explicit verification of zero.

## Data model

[LinkML relationships](relationships.yaml) define identities, provenance and typed links. The Node checks read them directly. With LinkML installed, `gen-erdiagram ontology/relationships.yaml` renders the relationship diagram. [The fixture](studio.ts) supplies scenario-specific attributes, [the review](review.ts) computes the answers. Validate the full fixture as its author. Reader queries filter by current scope and both record dates before following links. This is an offline demonstration with synthetic data, never an authorization boundary for real records.

## Workspace membership

An Area groups zero or more Initiatives. Each Initiative may belong to zero or more Areas. One AreaInitiative record per pair references exactly one of each in the same owner namespace. IDs distinguish identical labels. Each Commitment still belongs to one Initiative and uses its visible goals. The optional `studioAreas()` fixture adds two memberships without changing the baseline studio. Membership requires visibility of both endpoints and the link itself.
