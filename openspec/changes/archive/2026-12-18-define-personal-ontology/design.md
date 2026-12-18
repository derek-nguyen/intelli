# Intelli Ontology · first pass

## Context

The [proposal](proposal.md) asks how to decide where to spend the next week. Consider a synthetic example. A studio owner wants to replace employment income. Should they test a forecasting service, buy a small practice or take a project that builds the missing skill?

Intelli is the personal operating system. The Intelli Ontology is its shared data model. [Today](../2026-12-18-add-today-briefing/proposal.md) is the proposed command center across all five domains. Its first experiment is a read-only Daily Briefing.

Within Business, the Market Research workspace includes the **SEC Filing Analysis** tool. It already links findings to ideas and stores the current review for each finding in [core.ts](../../../../src/core.ts). [ownership.ts](../../../../src/ownership.ts) evaluates a single saved build or buy case per finding using a fixed margin floor. Neither establishes a history of choices or cash received by a person. Keep the existing offline HTML paths and storage keys.

### Interface names

Use **Research Findings** for the inbox, **Related Opportunities** for catalog matches, **Customer Validation** for buyer tests and **Ownership Assessment** for the build or buy comparison. These are planned labels. The existing interface stays unchanged in this proposal.

Use **Data Model** when explaining the ontology to users. Name each object directly, describe links as relationships and label actions with specific verbs. Use **Measurement**, **Evaluation Criteria**, **What-if Analysis** and **Decision History** for observations, criteria, scenario comparisons and the record of past choices.

## Goals / Non-Goals

**Goals.** Make the [Goal Tracking & Decision Support questions](specs/goal-decisions/spec.md) answerable from shared records without needing a particular dashboard. Support an offline walkthrough with synthetic examples and explicit unknowns.

**Non-goals.** No personal records in the repository, live ingestion, financial advice, autonomous decisions, external actions, workspace redesign or migration of saved research. Defer portfolio accounting, applicant tracking and course administration until a specific decision needs them.

## Decisions

### 1. Connect five domains through shared records

| Domain | Question for a review | Trace |
| --- | --- | --- |
| Goals | What commitment needs attention this week, and why? | Commitment → Initiative → Goal → Milestone |
| Finance | How much income would remain without the job? | Income event → source of income → annual totals → milestone gap |
| Business | What would an acquisition give me that I could not test cheaply? | Opportunity → Scenario → Criterion and Evidence → Decision |
| Career | Which role or project develops the skills needed to run a business? | Role → Skill ← Work sample ← Initiative |
| Learning | Where did I apply what I studied, and did it help? | Learning activity → Skill ← Work sample → Outcome |

Today can draw on the same commitments and reviews that support goal tracking. Comparing scenarios and tracing outcomes to work samples also use those shared records.

```mermaid
flowchart TD
    G[Goal] -->|has| M[Milestone]
    M -->|targets| T[Metric]
    V[Observation] -->|measures| T
    P[Income event] -->|contributes to| V
    I[Initiative] -->|advances| G
    C[Commitment] -->|belongs to| I
    B[Opportunity] -->|may advance| G
    S[Scenario] -->|pursues| B
    S -->|evaluated against| A[Criterion]
    S -->|involves| N[Organization]
    R[Role] -->|at| N
    D[Decision] -->|serves| G
    D -->|compares| S
    D -->|relies on| E[Evidence]
    I -->|implements| D
    O[Outcome] -->|evaluates| D
    R -->|requires| K[Skill]
    S -->|requires| K
    L[Learning activity] -->|practices| K
    W[Work sample] -->|demonstrates| K
    W -->|produced by| I
    W -->|contributes to| O
```

Arrows show possible paths. The catalog below defines which links are required. A person can pursue a career goal without creating a business scenario.

### 2. Give each concept one identity

Every record has a stable ID. Keep a source reference, effective date or period, recorded time and access scope for each sourced assertion. Use the original key within its source namespace. A reviewed mapping can associate several keys with one identity. A title, ticker or file path alone cannot establish that match.

In the catalog, “many” permits zero unless a minimum is stated. A shared link can be followed in reverse. For example, a role requires many skills and one skill can serve many roles.

| Type | Meaning and key attributes | Relationships |
| --- | --- | --- |
| Goal | Desired outcome, purpose, state | May support several broader goals. Reject cycles. |
| Metric | Definition, unit, period and aggregation rule | Reused by many milestones and observations |
| Milestone | Minimum, target or aspiration, value, planning window, confirmation state | One goal and one metric per milestone. Revisions retain prior values and effective dates. |
| Initiative | Bounded effort, intended result, state | Advances one or more goals and may implement a decision |
| Commitment | Agreed next action, responsible person, due date if agreed, completion state | One initiative. Count once even if several goals benefit. |
| Observation | Measured value, period, coverage and evidence | One metric and one measured subject. Derived observations retain their inputs. |
| Income event | A single gross personal receipt, category, payment date, amount and currency | One recipient, one source category and one or more source references. May identify a paying organization. |
| Organization | One real entity with verified identifiers | Can employ a person, issue a filing, buy a service or be an acquisition candidate. Keep these roles distinct. |
| Opportunity | A buyer group, recurring problem and proposed result, with distinct research status and evidence level | May serve multiple goals and have many entry scenarios and findings |
| Scenario | One alternative, strategy, horizon, assumptions, projected economics and risks | Belongs to one opportunity. May require skills, involve organizations and be evaluated against many criteria. |
| Criterion | Measure or condition, comparison, applicability, authority and revision | Applies to specified strategies. A hard constraint requires confirmation. |
| Role | Position, responsibilities, dates, status such as explored or held | May identify one organization. Requires skills, each with its own expected level or deliverable. |
| Skill | Specific ability and what would demonstrate it | Shared across roles, scenarios, learning activities and work samples |
| Learning activity | A question, exercise or course, resource, date and state | Practices one or more skills. Can produce many work samples. |
| Work sample | Dated artifact, contribution, assessment and evidence | Comes from an initiative or learning activity. May demonstrate several skills and contribute to several outcomes. |
| Evidence | Source reference, version, date and basis for a claim | Each use names the claim and whether it supports, contradicts or merely contextualizes it. A filing excerpt is evidence. A finding is a claim drawn from that evidence. |
| Decision | Dated user choice, rationale, expected result and optional review date | References one or more goals, considered alternatives, evidence and criteria as known then. Can supersede a decision. |
| Outcome | Observed result, date, limitations and lesson | Evaluates one decision with one or more observations or evidence records. A new result can inform many later decisions. |

A review reconstructs this information for a date. A decision to defer or pass needs no winning scenario. An option becomes a commitment only when the user accepts an action. A recommendation, a calendar suggestion and a saved research link cannot make that transition. In this single-user model the owner is implicit. External people and organizations use scoped references where needed.

### 3. Separate goals, financial measures and screens

An example goal structure connects family security and freedom over time to sustainable ownership income. Capital accumulation, executive experience and applied learning can each support several goals. A goal can remain qualitative until the user chooses a measure.

For one complete calendar year in one currency, use these initial definitions. Show the period, coverage and evidence alongside each result.

- **Gross personal income** sums distinct in-scope receipts before personal taxes. Classify owner compensation, owner profit distributions, outside employment and investment income separately. Exclude internal transfers, borrowed funds and returned capital.
- **Business income** includes only owner compensation and profit distributions attributable to the person. Exclude company sales, retained profits and forecast amounts. Count each receipt once even when bank and accounting records overlap.
- **Business share** divides business income by positive total income. Show the observed share. A preference for business-led income supplies no numerical cutoff.
- **Remaining gap** is the positive difference between each milestone and the selected measure. Show total and business-only comparisons side by side. Use a separate amount for a surplus. A user can assess independence from employment without counting the job they would leave.
- **After-tax margin** divides company net profit by positive company revenue for the same period. Model market pay for owner work, local coverage, interest and taxes. Show how debt principal, reinvestment and reserves limit distributions. Owner pay already charged to the business can count once as personal pay.

Unknown amounts, conflicting identities, incompatible currencies and incomplete periods cannot yield a definitive comparison. Show any supported subtotal with its limits. A verified zero is a measurement. A missing payment history is a gap. Avoid summing overlapping periods or counting annual targets as receipts.

For finance beyond income, use dated observations of liquid reserves, net worth and capital available for an initiative, each with its own definition. Never infer available capital from net worth. Keep recurring owner hours and on-site duties visible alongside income as separate measures of time freedom.

### 4. Compare options without assuming a preferred route

Each opportunity can have build, acquire, partner and service-first scenarios. Compare alternatives at the same horizon, currency and scope. A single opaque score would hide missing evidence and tradeoffs. Show the assumptions, projected owner income, cash at risk, time to revenue, hours, coverage, defensibility, evidence and next test for each.

| Route | Evidence that matters | What could change the decision? |
| --- | --- | --- |
| Build | Reachable buyer, test cost, specific advantage | A buyer can solve the problem cheaply with an existing tool |
| Acquire | Transferable contracts, workforce, data rights, financing and owner dependence | Related payers can cancel together, leaving insufficient cash after debt payments |
| Partner | Rights, access, responsibilities and share of economics | Access ends when one relationship ends |
| Service first | Paid test, delivery effort, repeat need and renewal | The service works once but the buyer will not reorder |

A single anchor buyer can support a build test. For a purchase, group customers under common control and model the loss of the group. A missing loss estimate stays unknown. For remote operation, identify who covers physical duties and absences, at what cost. Remote management can still involve substantial work.

Keep a source's original screen with its original scenario. When a floor is under reconsideration, label the alternative provisional and show both interpretations. A draft threshold cannot reject a candidate or rewrite the earlier assessment.

### 5. Preserve evidence and authority

| Source | What it can establish | Boundary |
| --- | --- | --- |
| User confirmation | Goal, target, accepted commitment or decision | Keep a suggestion separate. Record which earlier choice a revision replaces. |
| Personal knowledge notes | Research, learning history, career evidence and documented preferences | A dated résumé cannot establish current employment. An idea's lifecycle and evidence level are independent. |
| SEC Filing Analysis | A finding cites a filing. Its link to a catalog idea may indicate a match, adjacent work or a different problem. | A check confirms source review only. Treat the existing saved disposition as a current snapshot with no inferred earlier decisions. |
| Financial records | Receipts and balances for covered periods | Prefer reconciled actuals over estimates. Flag unresolved conflicts between equally authoritative records. |
| Task and calendar systems | Accepted work, dates and completion where recorded | A meeting alone cannot establish a sale or a decision. |
| Company and deal systems | Restricted diligence, deal status and paid evidence within their authorized scope | Keep private material in its system. Sharing an organization identity grants no additional access. |

These are conceptual mappings. In the offline exercise, use synthetic source references only. Apply visibility before traversing links, deriving counts, aggregating amounts or explaining results. Keep excluded details out of summaries and exports. Recheck current access even for historical reviews. Apply a source's own freshness rule and report the last observation date. A stale value can explain a past choice without proving today's state.

### 6. Make choices and learning traceable

Compute due work from accepted, unfinished commitments and scheduled reviews as of a supplied local date. Group by commitment ID, retaining all goal links. Surface missing evidence separately from overdue work.

For modeling purposes, the user can confirm a milestone, choose a test, revise a criterion or review an outcome. Each choice needs an identified subject, effective time and evidence or explicit rationale. Record the new version with the prior reference. Keep the version known at decision time even when a correction arrives later. The offline exercise represents these transitions with sample records only. It grants no agent permission to act.

### 7. Walk through a synthetic decision

A studio owner has one afternoon available. A prospective operations role and a proposed forecasting service both require demand forecasting.

1. **Monday.** A filing describes excess inventory. A lesson is complete. There is no buyer commitment. One accepted buyer interview serves two goals, so the weekly list shows it once.
2. **Compare.** Building a prototype would cost USD 600. Buying a practice would put USD 45,000 at risk, with two accounts controlled by one payer. Their contracts are unverified. A service test could reveal what a buyer will pay. The user chooses the test and records an expectation of four hours.
3. **Observe.** Delivery takes seven hours. The forecast is a work sample for the role. The three-hour overrun weakens the cost assumption. Neither the sample nor the interview proves payment. The next review can ask whether a buyer would pay a price that covers seven hours.
4. **Check the goal.** In a separate complete annual record, USD 60,000 owner pay plus USD 18,000 distributions yields USD 78,000. Outside wages and investments bring total income to USD 110,000. Against a USD 90,000 milestone, business income is USD 12,000 short. If those wages stop, the same investment income would leave USD 85,000 in total.
5. **Revisit.** A later decision pauses the service. The earlier decision still shows the four-hour expectation and the evidence available then. A new target changes the next comparison only.

## Risks / Trade-offs

- **Too much structure too soon.** Start with the synthetic walkthrough and the scenarios in the spec. Introduce a separate account ledger, credential hierarchy or graph engine only when a concrete unanswered question warrants it.
- **Inconsistent snapshots.** A flat current-state record is easy to edit but loses the reason for an earlier choice. Retain dated revisions for decision inputs and keep independently occurring events distinct.
- **Misleading precision.** A strong forecast can hide a missing buyer, wage assumption or license. Show the smallest missing test beside each option and leave unsupported comparisons open.

## Open Questions

- Which period should the user prefer for ongoing reviews once full calendar years are insufficient?
- Which income sources may support the minimum after employment ends, and how long should they be sustained?
- Which margin policy should apply to future decisions? Preserve the original and proposed policies until the user confirms a replacement.
