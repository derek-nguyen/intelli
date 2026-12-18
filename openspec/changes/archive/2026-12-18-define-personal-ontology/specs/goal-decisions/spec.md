# Goal Tracking & Decision Support

## Purpose

Help users track progress toward a goal, compare options and revisit a decision using the evidence available at the time.

## ADDED Requirements

### Requirement: Goal review across domains
Intelli SHALL let the user trace a goal to its supporting goals, initiatives, milestones and due reviews. A review SHALL distinguish confirmed commitments from options and suggested dates.

#### Scenario: Plan a week
- **WHEN** a business initiative contributes to both an income goal and an executive development goal, its buyer test is due today and a course has only a suggested start date
- **THEN** the review identifies the test once, names both goals and shows why the test is due
- **AND** the course remains an option outside the committed work

#### Scenario: Keep milestones separate
- **WHEN** minimum, target and aspirational amounts refer to the same annual income goal
- **THEN** the user can compare progress against each level separately and distinguish a planning window from a confirmed deadline

### Requirement: Personal income attribution
Intelli SHALL report gross personal income and the portion from business ownership separately for a specified period and currency. It SHALL count each payment once and separate actuals from estimates, business revenue and retained earnings.

#### Scenario: Total income masks a shortfall
- **WHEN** a complete year in USD contains 60,000 in owner pay, 18,000 in owner distributions, 25,000 in outside wages and 7,000 in investment income
- **AND** the same distribution appears in a second feed with a verified matching payment identity
- **THEN** total gross income is 110,000 and business income is 78,000
- **AND** against a 90,000 milestone the total exceeds it by 20,000 while business income alone falls short by 12,000
- **AND** no recommendation to leave employment follows from crossing the total

#### Scenario: Unknown baseline
- **WHEN** the only business figures are projected sales, estimated after-tax profit and a prior year's distribution
- **THEN** the current year's owner income and progress remain unknown with an explanation of the missing evidence

### Requirement: Compare entry strategies
Intelli SHALL compare alternative ways to pursue one opportunity under the same goal and horizon. It SHALL distinguish a binding constraint from an unconfirmed preference and show what evidence could change the comparison.

#### Scenario: Compare building and buying
- **WHEN** a build scenario depends on one initial customer and an acquisition scenario depends on several customers under common control
- **THEN** the comparison shows the cost of testing demand for the build and the effect of losing the customer group for the purchase
- **AND** it identifies capital at risk, remote coverage, owner hours, projected owner income and any missing inputs for each
- **AND** a provisional margin preference alone cannot eliminate either scenario

#### Scenario: A source check is not a sale
- **WHEN** a user has checked a filing, linked a finding to an idea and drafted a pilot
- **THEN** the review distinguishes source verification, relevance to the idea and customer demand
- **AND** it does not infer a started experiment, payment or renewal

### Requirement: Career and applied learning
Intelli SHALL connect role requirements and business needs to shared skills, learning activities and evidence of application. It SHALL distinguish exploration, study, demonstrated use and a measured result.

#### Scenario: One skill serves two goals
- **WHEN** a prospective role and a service pilot require the same forecasting skill and the user completes a lesson
- **THEN** both show the study history and the need for evidence of application
- **AND** a later forecast produced in the pilot supplies one shared example without implying employment, a successful forecast or a paid pilot

### Requirement: Reconstruct a decision
Intelli SHALL distinguish an option, a user's dated decision and a subsequent outcome. It SHALL preserve the alternatives, assumptions, criteria, rationale and evidence used at the time independently of later revisions.

#### Scenario: Learn from a changed decision
- **WHEN** the user chooses a pilot under one cost estimate, records the actual effort, revises a target and later sets the idea aside
- **THEN** the earlier review still explains the original choice against the original estimate and target
- **AND** the later review can compare the observed effort with the estimate and explain the change of course

### Requirement: Source identity and access
Intelli SHALL resolve shared records using supported identity evidence, respect access boundaries along each relationship and expose uncertainty in conclusions derived from incomplete sources.

#### Scenario: Same name in two sources
- **WHEN** an employer and a prospective acquisition have identical names but no verified cross-reference
- **THEN** their records stay separate until the relationship is established

#### Scenario: Shared identity with restricted evidence
- **WHEN** a permitted career record references an organization that also has private diligence material outside the reader's access
- **THEN** the career record remains available without revealing private links, values, counts or conclusions derived from that material

#### Scenario: Conflicting observations
- **WHEN** equally authoritative records disagree on the amount of one payment and the conflict remains unresolved
- **THEN** the review identifies an unresolved amount and withholds a definitive total rather than adding both or choosing silently
