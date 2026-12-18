---
name: intelli-ontology-review
description: Apply Palantir's ontology design guidance when proposing, changing or reviewing Intelli domain models, object identities, properties, links, source mappings, history or actions. Skip display-only changes.
---

# Intelli ontology review

Start with a recurring question or decision in Intelli. Identify who needs the answer, what evidence they can see and what they can do with it. Trace the relevant definitions in the proposal, existing specs or code. Distinguish current behavior from suggestions. During exploration, keep the review in the conversation.

## Check the model

Use these checks where they apply. Model the real activity first, reuse established concepts, keep existing consumers working and compose shared capabilities as patterns emerge. Treat a third implementation of similar logic as a prompt to look for reuse.

| Risk | What to check |
| --- | --- |
| Source silos | Give each entity a stable identity. Map external keys to it, retain provenance and identify which source wins when values disagree. Leave uncertain matches unresolved. |
| Workspace silos | Finance, Business and Career can reference the same organization. Represent issuer, customer and employer roles with precise links. Sharing identity must preserve access restrictions on private records. |
| Excess properties | Keep fields that serve a decision, search, calculation, audit or technical requirement. Surface the important ones first. Keep import diagnostics with the source data. |
| Overloaded objects | Separate entities with different identities or lifetimes. A goal, a progress observation and a review decision can change independently. Extend stable types through links or focused interfaces when needed. |
| One tool for every job | Use imports for bulk updates, functions for calculations, automations for event responses and authorized actions for deliberate changes. Keep read-only workflows read-only. |
| Fragmented actions | Group edits that express one intent under one validated operation. Keep independent decisions separate. Checking a filing and deciding to investigate are different judgments. |
| Duplicated history | Keep one current identity. Link dated observations, amendments or decisions so earlier evidence and outcomes remain recoverable. Distinct filings retain their own identity. |
| Ambiguous names | Read each link aloud in both directions. Specify cardinality and use meaningful names, units, dates and valid values. Distinguish a finding that supports a hypothesis from one that contradicts it. |

## Test the decision

Walk a synthetic example through the objects and links without relying on dashboard shortcuts. Try a counterexample that could change the answer, such as conflicting source IDs, stale evidence or a restricted link. For writes, check who can act, the preconditions, the effects and how to trace the result.

For example, ask which evidence supported a decision to investigate a business idea last month. Change the review today. If only today's status survives, explain the missing history and when preserving it would justify the cost.

Report material issues with the affected decision, evidence and smallest useful correction. Document important definitions and tradeoffs in the requested work. For intentional shortcuts, give a concrete trigger to revisit them. A design walkthrough alone cannot verify running behavior.

Adapted for Intelli from Palantir's [design principles](https://www.palantir.com/docs/foundry/ontology/ontology-best-practices/), [anti-patterns](https://www.palantir.com/docs/foundry/ontology/ontology-anti-patterns/) and [validation guidance](https://www.palantir.com/docs/foundry/ontology/ontology-design-validation/).
