# Founder design decisions

Status: **The authoritative record of TIRO's design decisions** (from 2026-10-28; previously the Living Trace decisions alone). Each entry records its date, rationale, and conditions or open questions, so later work need not reconstruct the reasoning. These decisions govern design and prototype work; they are not institutional doctrine and do not amend `/community-rights`, the Manifesto, or `docs/ethos.txt`.
Owner: TIRO founder / Steward.

## 2026-10-16 — review of Living Trace 0.2

**Verdict.** Living Trace 0.2 is **provisionally approved as TIRO's design direction**: the visual foundation to build on. It is not adopted doctrine and not a production archival specification. Next: a 0.2.1 Consolidation pass, then Memory Project Experience 1.0.

| # | Question (from `living-trace.md` §8) | Decision | Status |
| --- | --- | --- | --- |
| 1 | Live-archive relationship schema | **Defer implementation.** A schema *proposal* may be designed. The backend is not modified until authority, provenance, access, and revocation semantics are formally reviewed. | 0.1 conceptually approved, not adopted. **0.2 Review Candidate** at `docs/proposals/memory-record-relationship-contract.md`, awaiting formal review (its §14). Backend unchanged. |
| 2 | Acknowledging restricted accounts | **Default deny.** Not enabled in production without explicit, separately scoped authorization covering both the fact of existence and which relationship metadata may be disclosed. | Implemented in 0.2.1: claim-level grants (existence + association), default deny; a withheld claim never decides a relationship's evidence state |
| 3 | Fictional first-person stories | **Replace them.** Keep the demonstration interfaces; remove invented documentary testimony and cultural practices attributed to real communities. | Implemented in 0.2.1: structural specimens; old slugs redirect (307); node pages' unfounded themes and related nodes removed. `docs/memory.txt` (historical brief) still lists the old slugs and was left unedited. |
| 4 | Old design explorations | **Archive with superseded banners.** Preserve the design history; make obsolete claims conspicuous when the HTML files are opened directly. | Implemented in 0.2.1 |
| 5 | Labels beside the mark | **Approved as explanatory artwork.** They do not alter the mark. They are not part of ordinary logo usage and must not become mandatory. | Recorded in `art-direction.md` |
| 6 | Unused fonts | **Remove after dependency verification**, in a separate performance/asset cleanup, together with the unused 3D code. | Implemented in 0.2.1, after verifying nothing referenced them |

### Principle retained for the eventual protocol

> **The disclosure unit is the authorized claim, not the record.**

A right to preserve material does not imply a right to disclose that it exists. Permission to acknowledge existence does not by itself authorize revealing a relationship, a disagreement, or a contextual association. Each of these is a separate disclosure, and each needs its own authorization.

Corollary, from the founder's review: if a visible relationship is labeled *contested* because of a withheld account, visitors learn something about that account's position even when its content is hidden. **A withheld account must never determine what a visible relationship says.**

### Performance note

Removing unused 3D dependencies reduces dependency complexity; it does not by itself shrink the browser download if they were never bundled. The first-load opportunity is in hydration and the initial page payload. Deferred loading of Discover is the next step.

### Out of scope until the contracts are settled

Real archival relationships are not integrated yet. First, settle the record and relationship contracts; then connect to the production system behind permission-aware APIs.

## 2026-10-16 — review of Living Trace 0.2.1

**Verdict.** 0.2.1 achieved its consolidation objective. Living Trace is **frozen at 0.2.1** as the provisional foundation and development baseline. Main design effort moves to **Memory Project Experience 1.0**.

| # | Matter | Decision |
| --- | --- | --- |
| 7 | Manual accessibility testing | **Release gate.** Run `accessibility-manual-test.md` (VoiceOver, TalkBack, NVDA, keyboard, reflow, reduced motion), record results, and fix defects. Automated results do not establish assistive-technology usability. It may run alongside planning. |
| 8 | Simulated LCP (2.81 s vs 2.5 s) | **Tracked technical debt, not a rewrite.** No Next.js architecture change to recover ~310 ms. Measure realistic network conditions and production user experience before investing. Idle loading of Discover stands, because it preserves keyboard access. |
| 9 | Example metadata in demonstration records | Acceptable as disclosed example metadata. **Requirement for Memory Project Experience 1.0:** a demonstrated relationship must be visually distinct from an evidenced one, and an evidenced relationship must never be inferred from shared example metadata. |
| 10 | `docs/memory.txt` old slugs | Preserve the historical brief unedited. The replacements are documented in `living-trace.md` §0. |
| 11 | Backend readiness | Keep the backend's unresolved live-drill evidence separate from the design project. A compelling frontend is **not** evidence that intake, permissions, and restoration are ready to receive entrusted material. |

### Next, in order

1. **Close the accessibility gate** (decision 7).
2. **Draft the Memory Record & Relationship Contract** as a proposal for review, not a backend migration. Scope: records, attributed claims, independent provenance, disputed accounts, permission scopes, disclosure boundaries, withdrawal propagation, and version history (extends decision 1).
3. **Memory Project Experience 1.0.** Design the explorer around moving from an authorized record into its context and relationships, always keeping the origin and authority of each claim. Prototype with synthetic data before production integration.

### Central design question for Memory Project Experience 1.0

> How does a visitor encounter a single memory and discover its relationship to the wider human record without losing sight of the individual who entrusted it?

### Principle carried forward

Every design element should communicate something true about the information it represents, including what the visitor is not entitled to know.

## 2026-10-16 — review of Memory Record & Relationship Contract 0.1

**Verdict.** The conceptual architecture is **approved for continued development**: records preserve material, claims preserve assertions, relationships organize claims, and disclosure is decided per audience. Contract 0.1 is **not adopted** as a normative specification. Next: **Contract 0.2 — Review Candidate** (no schema implementation). Memory Project Experience 1.0 may begin **in parallel, with synthetic data only**; the prototype's convenience must not determine the production permission model. Live archival integration remains deferred.

### Founder positions on the contract's open questions

These direct the next revision. Provisions on legal rights, collective authority, and formal stewardship procedure remain **subject to the designated reviewers** (below).

| # | Question (Contract 0.1 §9) | Decision | Formal review needed |
| --- | --- | --- | --- |
| 12 | Who may grant claim disclosure? | **All applicable authority must be established for the specific disclosure.** Claimant, source authority, legal rights holders, and affected subjects may hold distinct interests. No one gains authority over others' interests by submitting a record. **Collective authority:** do not assume one representative. An elder, council, family representative, or other body may hold authority only as established through the community's legitimate process and documented for the particular material and use. **Disputed authority:** hold the affected disclosure until adequately resolved. TIRO's review may evaluate evidence, facilitate resolution, and impose protective restrictions; it cannot manufacture consent or expand a mandate. Authority over entrusted material is **distinct from** a power to suppress independently sourced historical information. | Stewardship / community; legal |
| 13 | Rights of subjects | **Independent protection.** A source's consent cannot by itself authorize disclosing information that identifies someone else. Requires applicable consent or another documented lawful basis, plus privacy and sensitivity review. | Legal; stewardship |
| 14 | Who may record disagreement? | Authorized curators may document disagreement **internally**. **Public** disclosure requires additional review; dual control for sensitive disputes. Sources have a correction and challenge process. Publication never discloses claims or conflicts outside their authorized scope. | Stewardship; archivist |
| 15 | TIRO's own interpretation without source authorization | **No, not by default for entrusted material.** Interpretation is not necessarily a legal derivative work (annotation, translation, scholarship, and adaptation differ legally). TIRO's operational standard is stricter than copyright: source-linked interpretive enrichment needs explicit authorization for its purpose and publication scope, attribution, provenance, review, and a correction/challenge mechanism. Responsible scholarship stays possible; custody never becomes unrestricted interpretive authority. Interpretation stays explicitly separate from testimony. | Legal; stewardship |
| 16 | Machine-generated claims in v1 | **Defer.** No model-generated claim enters the entrusted archive before processing permissions, model/vendor review, and human accountability exist. Synthetic testing remains permissible. | Engineering/security; legal |
| 17 | May incomplete provenance explain itself? | **Not by default.** Show "Provenance incomplete" without the reason. A more specific explanation needs separate authorization for what it reveals. | — |
| 18 | Attribution withdrawn | **Protect against indirect identification.** Removing a name is not enough if remaining relationships, places, or dates still reveal the person. Reassess the whole projected context and restrict where necessary. | Stewardship; legal (privacy) |
| 19 | Public version history | **None by default.** Access only for authorized personnel with legitimate duties. Public corrections or version summaries need separate disclosure approval. | Archivist |
| 20 | Geographic precision | The applicable source or community authority sets the permitted disclosure scope, subject to legal and stewardship review. Sensitive associations and locations may be withheld **independently** of a record's general publication status. | Stewardship; legal |

### Structural corrections required for Contract 0.2

| # | Correction |
| --- | --- |
| 21 | **One authorization rule for every claim.** Remove the public-record exception (0.1 §5.3): a public record never automatically authorizes the claims within it. |
| 22 | **No silent downgrade of a contested relationship.** If visible claims no longer support the authorized characterization, suppress the relationship rather than reclassify it. An independently supportable assertion may be represented separately, with its own authorization. |
| 23 | **Protect the synthetic backend boundary.** `FixtureRecord` requires `isSynthetic: true`; adding an evidence class must not suggest converting fixture infrastructure into a real archive. A production domain and migration need their own reviewed design when readiness is established. |
| 24 | **Specify grant enforcement and revocation consistency.** The grant records authority, verified representative capacity, permission evidence, purpose, audience, channel, relationship scope, version, expiry, and revocation. Define how one consistent decision is reached across stores, and how a change to any source invalidates every dependent cached relationship. A single per-record version is insufficient unless every dependency is tracked. |
| 25 | **Clarify provenance.** Traverse by each relationship type's declared semantics, not by arrow direction. Distinguish the source of testimony from the author of a translation or interpretation. |
| 26 | **Response windows are proposed.** `ethos.txt` §12 windows are acceptance targets pending adoption, not service guarantees. |

### Preserve explicitly

The demonstration/evidenced separation (a synthetic object never becomes evidence by editing its status); provenance independence (shared place ≠ corroboration; two descendants of one original ≠ two sources); history without indefinite retention.

### Review responsibilities

| Reviewer | Principal responsibility |
| --- | --- |
| Stewardship / community representatives | Authority, collective consent, contested cultural claims, subject dignity, withdrawal |
| Archivist / records specialist | Provenance, archival description, source independence, corrections, retention, version history |
| Engineering / security | Authorization boundaries, dependency tracking, revocation races, storage isolation, information leakage |
| Qualified legal counsel | Copyright, privacy, data protection, collective rights where applicable, retention obligations, international transfers |

For the proposed Nigerian pilot, **community review is not postponed** until the technical model is final. The model must accommodate participating communities' decision-making practices rather than presuppose them.

## 2026-10-16 — disposition of Memory Record & Relationship Contract 0.2

| Item | Status |
| --- | --- |
| Conceptual architecture | **Accepted for formal multidisciplinary review** |
| Founder positions 12–26 | Recorded; specialist review pending |
| Contract consistency | **Clarifications required** (review issues RI-1 to RI-7 below) |
| Institutional adoption | **Not authorized** |
| Production implementation | **Deferred** |

No Contract 0.3 until reviewers have responded. Their findings are consolidated into 0.3; the review packet is `docs/proposals/contract-0.2-review/`. Memory Project Experience 1.0 may proceed in parallel with strictly synthetic material and the established Living Trace grammar.

Recognized as improvements from the worked cases: version-specific authorization; time-bounded cache validity; context-dependent disclosure.

### Review issues

| ID | Priority | Section | Issue |
| --- | --- | --- | --- |
| RI-1 | Critical | §7.3 | **Restricted-record gates.** The rule requires the anchor record to pass publication checks before any disclosure, yet acknowledges claims in restricted records. Define distinct gates for existence, association, and content without a route around record restrictions. |
| RI-2 | Critical | §7.3, §13 | **Level ambiguity.** "No level implies another", yet the tests imply content alone yields attribution. Specify whether content requires explicit authorization of all three levels. One document may carry several affirmative scopes; none may be inferred. |
| RI-3 | Critical | §7.6, case F | **Collective authority vs independent records.** One community's restriction on Place V suppresses R9, an independently sourced record, which may contradict P14. Distinguish restrictions on TIRO-held associations from a narrowly justified, independently reviewed **safety** restriction on a location itself. |
| RI-4 | High | §7.1, cases B–E | **Staff access.** Cases show staff seeing everything while the rule requires every interest. Define a separate, minimal, audited **administrative-review basis** for legitimate custody duties; staff status alone grants nothing. |
| RI-5 | High | §6.1, §8 | **Characterization versions and concurrent reads.** An approved characterization must pin the exact versions of its supporting claims. Engineering must show whether register-last yields a consistent snapshot when content, authorizations, and register are separate stores. |
| RI-6 | High | §5.3 | **Source independence.** Disjoint recorded origins show different provenance, not independent testimony (two narrators may repeat one unrecorded upstream account). Distinguish *source-distinct* from *verified independent*, and preserve uncertainty. |
| RI-7 | High | §8 | **Negative dependencies.** A cached decision can depend on objects that did not exist when it was built (a new dispute, a newly established subject interest, a new claim on a relationship). Account for changes to collection membership, relationship indexes, authority sets, and authorization scopes, and show by controlled concurrency tests that a register read does not make separate content reads atomic. |

RI-3 principle: TIRO protects community authority without building a system in which one party can unilaterally suppress an independent historical account held under another party's authority. Sensitive locations need not always be disclosed, but a broader safety restriction needs its own documented justification and review, never an automatic extension of ownership or cultural authority.

### Provisional founder positions on pilot-shaping questions (for reviewers to confirm or challenge)

| # | Question | Provisional position |
| --- | --- | --- |
| 27 | Evidence of community authority (contract §14 Q1) | For the Nigerian pilot: documented consultation with the relevant community, recording how representatives are selected, the boundaries of their mandates, how dissent is handled, and who may withdraw or challenge an authorization. No agreement is permanently irrevocable because its initial representatives were recognized. No single governance form (council, elder, association, family) is presumed. **Requires actual community participation, not simulated review.** |
| 28 | Interpretation as a ninth use category (§14 Q6) | **Not yet.** Model `interpretive-enrichment` as a separately authorized scope within `derivatives` for the first production proposal. A generic derivatives grant does **not** authorize it. `ethos.txt` is not amended until legal and stewardship review, including whether annotation, commentary, translation, and adaptation need different treatment. |
| 29 | Context references without inference (§14 Q10) | **Explicit, curator-reviewed references.** A field naming a place, person, language, or sensitive event carries structured references to those entities (and text spans where appropriate), so a disclosure change re-evaluates dependent fields without model inference. Unreviewed unstructured content is never assumed free of identifying information: it needs review before publication, or the field is suppressed when safety cannot otherwise be established. |

### Standing caution

The contract's coherence does not establish real-world authority or operational readiness. Those require engagement with people, evidence, institutional decisions, and specialist review.


## 2026-10-28 — The Living Archive: homepage, Memory Project, and record model (Milestones 1–2.1)

**Verdict.** The Living Archive is approved as the **design direction** for TIRO's public website, and the Memory Project's architecture is approved subject to the refinements below. These are design decisions, not production adoption. The previews remain previews.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 30 | **V5 homepage** (`/preview/home-v5`) as the visual direction | **Approved for future integration** | Communicates why TIRO exists through the actual mark, restrained linework, and doctrine quoted with its sources; works in both themes. | Preview only. Production integration is not authorized (decision 37). On integration, production routes link to production routes only; no production page may point at `/preview/`. |
| 31 | **Two-view public record pattern**: a structured record as the authoritative view, with a coordinated layer map | **Approved** as the proposed standard for public Memory Project records | *Every record must be complete as information before it becomes an experience.* Structured information is authoritative; visualizations are navigational and explanatory; both read the same record; neither reveals anything the visitor is not entitled to. | Specified in `record-view-contract.md` (a draft for review). The detached **Derived** layer is to be preserved: an original account and an interpretation of it are not equivalent, and interpretation never acquires the source's authority. This applies to any future AI-assisted feature. |
| 32 | **TIRO Citation Standard v0.1** (`citation-standard-v0.1.md`) | **Provisional** | TIRO's custodianship must never be mistaken for authorship or cultural ownership. Translations and interpretations are separately attributable and citable. | Minimum fields: record title (where publication is permitted), record identifier, source attribution as authorized, custodian, record version, persistent URL, access date. Open: what constitutes a new version; persistent identifiers; attribution variants by audience or language; credit under shared or disputed authority; a machine-readable form. Remains provisional until the record and provenance model is finalized. |
| 33 | **Distinct contributor/authority fixture** (`DEMO-MP-0001`) | **Approved: synthetic only** | The contributor/authority distinction is fundamental and had to be demonstrated, not only explained. | Deliberately fictional; no real person, community, or institution. One example is sufficient. Kept in its own fixture and projection so the shared Living Trace fixtures, on which other demonstrations depend, are unchanged. It is not evidence of any real authority. |
| 34 | **Authority is distinct from its execution** (the signer clarification) | **Adopted as a clarification** of the proposed governance model, not a broadening of anyone's authority | The system must recognize collective authority and also represent how a collective exercises it. A signer possesses no independent cultural authority by being a signer, yet an authorized signer may execute a collective's decision within a valid mandate. | The model keeps five things apart: who **possesses** the authority; who **made or authorized** the decision; who **executed** and who **recorded** it; what **mandate** permitted it; and whether that mandate was **valid** for that holder, record, use, and date. A signature outside its mandate has no effect. Incomplete authorization fails closed. Visitors see only a safe consent summary: never a signer's or subject's identity, a mandate's identity or terms, or an attempt without effect (ethos §3.3; contract 0.2 §7.3). Open: what evidence establishes a real collective's mandate (decision 27; requires actual community participation); how dissent within a collective is recorded; revoking or amending a mandate mid-term; whether the source community may see execution detail that visitors may not (audience-dependent disclosure). |
| 35 | **Disclosure verification**: three protections | **Approved and implemented** (narrowly scoped) | Canary values alone are not enough. | (1) Explicit public-field allowlists for every record projection. (2) Recursive forbidden-field assertions over every public projection, for private keys and values, with the guards themselves tested. (3) Build-output scanning extended to serialized private keys (matched as `"key":`, so prose and documentation that name a field are not false positives) and to identifiers prohibited on the authority scenario's page only. |
| 36 | **Shared component consolidation** (`living-archive-consolidation.md`) | **Planned, not implemented** | V5 and Memory Project v1 already share tokens, type roles, motion, and layer geometry under two prefixes. | No refactor of approved previews until adoption. |
| 37 | **Production adoption** of V5, the Memory Project, or the record interface | **Not authorized** (superseded by decision 41, 2026-10-29) | Design approval is not operational readiness. | Requires a separate decision. The Memory Project is presented as in development, never as an operating collection. |
| 38 | **Global navigation changes** | **Deferred** (superseded by decision 42, 2026-10-29) | The information architecture is settled after the inner pages are evaluated. | The shared `TopNav` is unchanged. |
| 39 | **Publication of the working documents** (citation standard, record-view contract, consolidation inventory) | **Not yet** | Provisional specifications must not be presented as adopted institutional standards. | They remain internal working documents until their open questions are resolved. TIRO should eventually have a public technical documentation area on its stewardship and provenance architecture. A private review interface may be useful before then. |

### Where the work stands

| Milestone | Status |
| --- | --- |
| Public homepage (V5) | Design approved |
| Memory Project overview | Design approved |
| Two-view record interface | Pattern approved |
| Synthetic authority model | Implemented; revised for decision 34 |
| Citation standard | Provisional v0.1 |
| Record contract | Documented (draft) |
| Design-system consolidation | Pending |
| Production integration | Pending; not authorized |

These statuses reflect the founder's design decisions and the reported implementation and test results, not an independent code audit.

### Principle carried forward

> **TIRO's philosophy is translated into enforceable system behavior.** A distinction drawn in the Manifesto or in Community Rights should, wherever the system depends on it, have a data model, a demonstration, and an automated test.

## 2026-10-29 — Milestone 3.0: repository consolidation and integration

**Verdict.** Milestone 3.0 (`milestone-3.0-consolidation-plan.md`) is approved, and production adoption of the Living Archive is authorized for implementation with release held behind tests and founder sign-off. Confirmed by the founder on 2026-10-29 from the drafts in `milestone-3.0-founder-decisions.md`, with decision 44 amended. Gate 0 (a working release path) was independently verified the same day (`docs/deployment/public-site-hosting-readiness.md`).

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 40 | **Milestone 3.0** (`milestone-3.0-consolidation-plan.md`) | **Approved, conditionally** | The repository returns to one authoritative branch without losing design history: a no-fast-forward merge preserves the original commits. | Integration through a review branch and PR (#13). Nothing merges into `main` without a passing `build-lint-test` run and founder approval. |
| 41 | **Production adoption** of V5, Memory Project v1, and the two-view record interface. **Supersedes decision 37** | **Authorized for planning and implementation; release conditional** | Design approval had to be separated from operational readiness (decision 37). Building and previewing is now authorized; publication still waits on evidence. | Release only after Phase 3 tests (disclosure, accessibility, performance, synthetic labelling) and founder sign-off on a preview deployment. The Memory Project is presented as in development, never as an operating collection. Making the design public does not authorize accepting or publishing real entrusted records. |
| 42 | **Global navigation**: Purpose / Memory Project / Principles / Get involved. **Supersedes decision 38** | **Approved as the target structure** | A visitor's questions (why, what, on what terms, how to help) rather than the site's page list. | Every existing destination keeps a place. The mapping of Manifesto, About, Community Rights, Nodes, Contact, and Pilot into the four groups is reviewed before release. |
| 43 | **`/living-trace` retained** during Milestone 3.0 | **Kept, temporarily** | It remains a useful reference, especially for relationship exploration. | Retire only after its valuable functionality and its disclosure checks are accounted for elsewhere (a written mapping, then a separate approval). Its Constellation components stay until then. |
| 44 | **`/memories` kept separate** from the Memory Project demonstration | **Approved, as amended** | `/memories` is backend-connected; the new record pages demonstrate a proposed experience. Combining them would blur the distinction between a demonstration and an operating system. | Restyle only during 3.0. **Its backend-connected records are not enabled for public display without an explicit decision. When disabled, the interface must describe that state accurately, rather than presenting it as a temporary outage.** (Today the public project sets no variables, so the page says "temporarily unavailable"; to be corrected in the planned `/memories` work.) |
| 45 | **Synthetic records are `noindex`** in production | **Approved** | The project and its principles may be discoverable; fictional records must not be mistaken for historical evidence. | Applies to every synthetic record page, wherever it lives. Enforced by a build-output check. `noindex` discourages indexing; it is not access control. |

## 2026-10-30 — Milestone 3.0 Phase 3a: G3 release approval

**Verdict.** The founder personally inspected the final previews of PR #16 and approved all four decisions in the G3 release-gate report (`milestone-3.0-phase-3a-release-gate.md` §8), including the production release. This meets decision 41's release condition for Phase 3a: Phase 3 tests (disclosure, accessibility, performance, synthetic labelling) and founder sign-off on a preview deployment.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 46 | **Global navigation mapping** (completes decision 42): **Purpose** (Manifesto, About) · **Memory Project** (the Memory Project) · **Principles** (Community Rights) · **Get involved** (the pilot, Nodes, Contact) | **Approved, as implemented** | Every destination of the previous navigation keeps a place; the header asks a visitor's four questions, while the menu and footer list every page. | `/living-trace` stays outside the navigation (decision 43). Defined once in `src/lib/navigation.ts` and tested. |
| 47 | **Homepage record links** open the Memory Project's two-view record pages (`/memory-project/records/…`), not `/living-trace/records/…` | **Approved** | The adopted record interface is where a visitor reads a record; `/living-trace` remains linked as the full synthetic map. | — |
| 48 | **`/memories`**: kept separate from the Memory Project demonstration, listed in the **footer only**, and described accurately when its live records are not enabled | **Approved** (applies decisions 42 and 44) | It keeps a place without appearing beside the demonstration. "Not enabled" is a deliberate state, not an outage. | No backend record is enabled; enabling public display remains a separate founder decision (decision 44). Restyle in Phase 3b. |
| 49 | **Production release of Phase 3a**: V5 at `/`, Memory Project v1 at `/memory-project`, synthetic records at `/memory-project/records/[id]`, temporary redirects from the previews, and the new navigation | **Approved for release (G3)** | Evidence in `milestone-3.0-phase-3a-release-gate.md`: disclosure verifier with checks that fail closed, visual parity with the approved previews, accessibility, performance, and passing Linux CI. | The Memory Project is presented as in development; its records are synthetic and `noindex`. No branch or asset deletion (Phase 5); Phase 3b not begun. |

## 2026-10-30 — Milestone 3.0 Phase 3b: the Manifesto as the long-form reference

**Verdict.** The founder reviewed PR #17 (screenshots, the team preview and the evidence in `milestone-3.0-phase-3b-inner-pages.md` §1.1) and passed both the visual and the technical review, with no corrective iteration. PR #17 was merged (`3c997d4`) and deployed to production.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 50 | **`/manifesto` redesigned as the long-form reference page**: an opening with a contents list, the shared local bar, one reading measure, margin numerals, ledes, anchored parts, and no motion or imagery | **Approved and released** | A text meant to be read, studied and returned to. The pattern carries to Community Rights, About and the other institutional pages; their layouts are not meant to be identical. | Text unchanged (proved in §1.1). Observation, not blocking: on mobile, the local bar scrolls sideways without an obvious cue; revisit if touch-device testing shows confusion (P3B-5). Next: the `/pilot` overflow (P3B-1) as its own PR, then `/community-rights`. |

## 2026-10-30 — Milestone 3.0 Phase 3b: Community Rights as the policy page

**Verdict.** The founder approved the visual design of PR #19 (layout, typography, navigation, clause hierarchy and request procedure) and, once the two release-gate items in `milestone-3.0-phase-3b-inner-pages.md` §1b.2 were closed, judged G3 satisfied. PR #19 was merged (`acf6372`) and deployed to production, where it was verified (§1b.3).

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 51 | **`/community-rights` redesigned as the policy page**: a contents list of the numbered principles; each principle a numbered, anchored clause (`#custody` … `#exclusivity`); the correction, restriction and withdrawal procedure as a heading (`#requests`) in its own panel, with "Contact TIRO" as its primary action; the Manifesto's type and local bar; no motion or imagery | **Approved and released** | A policy is consulted and cited, so it is laid out by clause, with stable anchors written into the page. The procedure a community may need urgently can be found from the first screen. | Wording unchanged (proved in §1b). The clause numbers are presentation only and do not amend the policy. Next: `/about`. |

## 2026-10-30 — Milestone 3.0 Phase 3b: About as a finding aid

**Verdict.** The founder reviewed PR #20 (the desktop and mobile comparisons in both themes, the full-resolution screenshots and the diff) and approved the visual design with no revisions. The founder independently confirmed the head (`472e014`), the branch's currency with `main`, the eleven changed files and the passing Linux CI, including the disclosure verifier and the Flight Deck integration tests. The protected team preview was not opened; the approval rests on the committed screenshots and CI. Release authorized: record this decision, pass CI, merge with a merge commit, and verify in production.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 52 | **`/about` redesigned as a finding aid**: the headline and a lede introduction; "Custodial Paradigm" and "Governance" as headings with stable anchors (`#custodial-paradigm`, `#governance`), each beside its text on wide screens; the custodial paradigm as a statement with the accent rule, without the card; the governance entries as `h3`s under the note that governance is still forming; no local bar, summary, motion or imagery | **Approved and released** | The page explains the institution: short, read once, and given a clear hierarchy without new wording. Two short sections do not need a local bar, and a summary would add text the page does not have. The Manifesto declares, Community Rights establishes commitments, and About explains the institution: distinct functions within one visual identity, a direction to keep for the remaining pages. | Wording unchanged (proved in `milestone-3.0-phase-3b-inner-pages.md` §1c). PR #20 merged (`d9cfb00`) and verified in production (§1c.3). Next: `/nodes` and the node profiles. |

## 2026-10-30 — Milestone 3.0 Phase 3b: Nodes as a gazetteer

**Verdict.** The founder reviewed PR #21 (the four before-and-after comparisons: the directory and both profiles, desktop and mobile, light and dark) and approved the visual design. The founder held the merge for one correction to the relationship-status semantics: the ring had turned solid for any non-demonstration record, so a pilot record would have counted. Once that was corrected (`afbd413`; `milestone-3.0-phase-3b-inner-pages.md` §1d.2) and Linux CI 41155122288 passed, including the disclosure verifier and the Flight Deck integration tests, the founder independently confirmed it and judged G3 satisfied, with no further visual review.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 53 | **`/nodes` and the node profiles redesigned as a gazetteer**: the directory as indexed entries (kind in the margin, name, linked records, record count), each with an anchor; the profiles as separate destinations whose sections ("Memory Connections", "Themes", "Languages", "Related Nodes") are headings with anchors; the demonstration notices before what they qualify; a **ring** before each count and empty list, **solid only for a collection record** (`hasCollectionRecord`), dashed for demonstration and pilot records; no maps, imagery, motion, partner names or status words | **Approved and released** | A node should first be a place where knowledge can be found and relationships accurately understood; its importance should emerge from the evidence it accumulates, not from how elaborately TIRO depicts it. The ring shows archival evidence from the records themselves, so it cannot claim more than they establish. | Wording unchanged (proved in §1d). **Collecting a record does not establish a partnership with the community it concerns:** an established community relationship is a separate question, requiring its own evidence and a future governance decision, as are the words for a relationship's standing. The ring reads the static record dataset, not the live Memory service (decision 44). PR #21 merged (`02e61b0`) and verified in production (§1d.3). Next: `/contact`. |

## 2026-11-01 — Milestone 3.0 Phase 3b: Contact as the entrance

**Verdict.** The founder reviewed PR #22 (the desktop and mobile comparisons in both themes, and the diff) and approved the visual design at `cf89827` with no revisions, having independently confirmed Linux CI 41250463978, including the disclosure verifier. Copy and links were confirmed preserved in the diff; Flight Deck is untouched. Merge authorized, subject to the usual release checks.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 54 | **`/contact` redesigned as the entrance**: one quiet column; the address `custodians@tiro.foundation` as the page's single destination, a plain `mailto:` link set between two rules, breaking only before its "@" on narrow screens; the two notes on writing below it; no form, buttons, icons, response times, staff names or motion | **Approved and released** | The entrance to an institution, not a sales funnel: one clear way to reach TIRO, and nothing the page cannot do. The Manifesto states TIRO's convictions, Community Rights formalizes its obligations, About explains its institutional posture, Nodes organizes its reference material, and Contact offers an entrance. | Wording, links and presentation-only scope unchanged (proved in `milestone-3.0-phase-3b-inner-pages.md` §1e). **Presentation is not operational readiness:** a working `mailto:` link does not establish that anyone receives or monitors the messages. Because Community Rights directs correction, restriction and withdrawal requests to `/contact`, mailbox monitoring is part of TIRO's stewardship obligations. Before TIRO accepts real records, verify the mailbox's delivery, ownership and monitoring, and a procedure for rights-related requests (tracked as P3B-6). No email infrastructure or intake added. PR #22 merged (`e3e07e4`) and verified in production (§1e.3). Next: `/pilot` (presentation only; its form stays inactive). |

## 2026-11-01 — Milestone 3.0 Phase 3b: Pilot as an invitation with its limits first

**Verdict.** The founder reviewed PR #23 (the desktop and mobile comparisons in both themes, the full-resolution screenshots, the open-form capture from the local demo, and the diff) and approved the visual design at `8266ba2` with no revisions. Release authorized: record this decision, pass CI, merge with a merge commit, and verify in production.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 55 | **`/pilot` redesigned as an invitation whose limits are established before participation**: the archive's sections in place of the Living Trace spine and registers, each numbered section under a rule with its number and name as the eyebrow; what TIRO is inviting and what it is not collecting set side by side as a ledger; the steps under rules with their origin points, the last one open; the closed form as a **dashed** panel reading "Form not yet open"; no motion, imagery, new buttons or response times | **Approved and released** | A person should learn what TIRO will not ask for, and that nothing has started, before being invited to take part. The dashed panel uses the site's mark for what is not yet in place, so it cannot be mistaken for a form. | Content, anchors (`#invitation`, `#status`, `#ways`, `#process`, `#interest`), form logic, the submission boundary and the privacy-notice behaviour unchanged (proved in `milestone-3.0-phase-3b-inner-pages.md` §1f). The form stays closed in production. **P3B-6 stays open**, and its operational verification must include the page's existing statement that every inquiry is read by a person. With `/pilot` moved, `trace/Movement` has no importer left: a Phase 5 removal candidate, not deleted here. PR #23 merged (`37c2b11`) and verified in production (§1f.3). Next: `/memories` (restyle only). |

## 2026-11-02 — Milestone 3.0 Phase 3b: Memories as an archival register

**Verdict.** The founder reviewed PR #24 (the before-and-after comparisons of the index and a record page in both themes, the live states rendered against the local mock, and the diff) and approved the visual design at `4b9ae71` with no presentation changes. Release authorized: record this decision, pass CI, merge with a merge commit, and verify in production.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 56 | **`/memories` and its record pages redesigned as an archival register**, kept separate from the Memory Project demonstration (decision 44): index entries under rules with the accession (record ID, status) in the margin and the record-kind notice before everything else; "Live Records" a heading, its not-enabled state a **dashed** panel distinct from an outage; record pages with the notice first, the identification as a ledger, and the parts as headed, anchored sections; integrity notes folded; no motion, imagery, new fields or links | **Approved and released** | A register is how an archive enters what it holds: each record by its accession, qualified before it is described. The separate form keeps a backend-connected index from reading as the Memory Project's proposed experience. | Restyle only: text, links, notices, record data, the live Memory API client, the proxy and every visibility branch unchanged (proved in `milestone-3.0-phase-3b-inner-pages.md` §1g). Live records stay disabled. **Two requirements before live records are enabled, not blockers for this restyle and not changed in PR #24:** the live-record notice's precedence (P3B-7) and the HTTP semantics of a service failure (P3B-8). PR #24 merged (`b8781c3`) and verified in production (§1g.3). Phase 3b complete: `milestone-3.0-phase-3b-completion.md`. |

## 2026-11-02 — Milestone 3.0: Phase 3b accepted as complete

**Verdict.** The founder reviewed PR #25 (the Phase 3b completion report) and approved it with three documentation-only corrections: "one PR per study", the comma in the Phase 3b scope statement, and a statement of the verification's limitations. Release authorized: record this decision, pass CI and merge with a merge commit. Stop after the merge.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 57 | **Phase 3b accepted as complete**: every page in its scope released and recorded (decisions 50–56; `milestone-3.0-phase-3b-completion.md`) | **Approved** | Each study was approved, merged and checked in production, with the limits of that verification stated (completion report §2.1). The `/manifesto` release keeps its gap as disclosed: no production-verification record was written at the time, and none is backfilled. | **Completion does not authorize Phase 4, live-record activation or Phase 5 cleanup**; each needs its own review and authorization. P3B-5, P3B-6, P3B-7 and P3B-8 stay open. Next: a founder-level Milestone 3.0 assessment and a decision on Phase 4's scope and readiness. |

## 2026-11-03 — Milestone 3.0 Phase 4: Flight Deck direction accepted; PR 4.1 authorized

**Verdict.** The founder reviewed the Phase 4 assessment of Flight Deck (2026-11-02) and approved its architecture in principle, with conditions. Implementation is authorized for PR 4.1 (boundary and baseline) only. Record: `milestone-3.0-phase-4-flight-deck.md`.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 58 | **Phase 4 presentation direction accepted in principle; PR 4.1 authorized.** Flight Deck joins the Living Archive family as an operational console (institutional continuity, not identical layouts) without changing its behaviour, authority boundaries or security model. PR 4.1 adds an enforced protected boundary (path and structural checks, `scripts/test/flight-deck-boundary.mjs`), a runtime control census by role, a recorded visual baseline, an output override for the Flight Deck E2E, and one CI job that runs them | **Approved, limited** | Before the first visual change, the evidence and the boundary have to exist: the pages mix presentation and behaviour on the same lines, so a check on paths alone cannot protect them. | **Only PR 4.1 is authorized.** Protected operational code stays out of scope (`src/lib/flightDeck/**`, `src/proxy.ts`, auth, authorization, machine routes, exports, server actions, `globals.css`, the public site and `/pilot`, backend, infrastructure, deployment). One narrow exception: `.github/workflows/ci.yml` may change solely to run the checker and its tests. **PRs 4.2–4.7 each require separate review and authorization.** **No staging deployment and no live-record activation is authorized.** The no-op Save defect stays outside this work. The public-site manual accessibility and performance verification stays a separate open track. G4 includes a manual assistive-technology pass on representative consequential Flight Deck tasks, not complete. |

## 2026-11-04 — Milestone 3.0 Phase 4.1: governance hardening accepted; Phase 4.1 closed

**Verdict.** The founder reviewed the governance-hardening study on PR #26 at `d821226` (`d821226af8950d74dbfa234bde57a99f518d50b6`, CI run 41953468530) and approved decision 59, limited to Phase 4.1. PR #26 has no remaining technical review objections. It is to be marked ready and merged only after the founder accepts its exact final head. Record: `milestone-3.0-phase-4-governance-hardening.md`.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 59 | **Boundary governance hardening: design accepted.** The workflow-tampering limitation of PR 4.1 is addressed by a trusted `pull_request_target` workflow (`flight-deck-boundary-trusted`). It runs only `main`'s checker and treats PR content as git data: read-only token, no secrets, no PR code executed. Changes to workflows and to the boundary control plane must travel alone. **Approval stays founder-controlled (Option A):** acceptance is recorded against the exact head SHA before a PR is marked ready or merged, and required approving reviews stay at 0. **"Include administrators" stays off** while TIRO has one developer, and any administrator override is deliberate and documented. **Founder and agent authority are distinguished:** a founder-owned token, however narrow, is not a separate identity, and a non-admin machine account or GitHub App is to be evaluated. The proposed main-only restriction on `flight-deck-staging` governs the branch that starts the workflow, not the ref it deploys | **Approved, limited** | Demonstrated in a throwaway local repository: a PR can redefine the job behind a required check (study §2.2, V1–V6), and a merge-base checker cannot defend its own invocation. There is no eligible independent reviewer today, so a required approval would be overridden routinely. The remaining limitations are recorded, not treated as resolved (study §8) | **Approval is limited to Phase 4.1. It does not authorize:**<br>• creating the disposable acceptance repository or running tests G-1 to G-10;<br>• implementing PRs 4.1b-1 to 4.1b-3;<br>• any repository-setting change (S1–S5);<br>• any credential step (C1–C3);<br>• any change to staging deployment behaviour, including restricting its deployment ref.<br><br>Each needs its own authorization. **Retiring the overprivileged classic token (C1) is a separate, high-priority security item.**<br><br>Until the trusted workflow exists, the workflow-tampering gap remains a disclosed bootstrap limitation of PR 4.1. If acceptance test G-3 fails, work stops for founder approval before any GitHub App or credential. Administrator bypass is retained. Does not authorize PR 4.2, staging deployment or live records |

## 2026-11-12 — Milestone 3.0 Phase 4: correct misleading failure notices in Flight Deck (R2), proposed

**Verdict. Proposed; pending founder acceptance.** Not approved, and nothing is implemented. The Gate G4 preflight (`docs/design/phase-4/pr-4-7/g4-preflight.md` §3 and §4.1, merged in PR #34) found that `Notice` gives every notice code the confirmation form. As a result, two failure outcomes are shown and announced as successes:
- a failed recovery verification;
- an operator deactivation that could not be recorded and was not applied.

This entry pairs with one exceptions-file entry for the implementation branch, prepared in the same governance change.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 60 | **Correct misleading failure notices in Flight Deck (R2).** Exactly two notice codes, `recovery-incomplete` and `deactivate-not-durable`, render through the **existing** error-alert presentation: `role="alert"`, ✕ and a screen-reader "Error:" prefix. Their text and redirect behaviour are unchanged. The deactivation message still distinguishes the sessions that were revoked from the deactivation that was not applied. Implementation only on the branch `phase-4/r2-failure-notices`, under the exception for decision 60 in `scripts/test/flight-deck-boundary.exceptions.json`: protected paths `src/lib/flightDeck/messages.ts`, `src/lib/flightDeck/flightDeck.test.ts` and `scripts/flight-deck/e2e.mjs`; structural changes in `src/components/flight-deck/ui.tsx` | **Proposed: pending founder acceptance** | The words already say the outcome failed, but the form and the announcement say it succeeded. A founder could believe contact is safe after a failed recovery, or that an operator is deactivated when they are not. Manual task 6 would be judged against a success signal for a failure. Classifying the two codes and reusing the existing alert branch corrects both without touching any action, condition or check | **The implementation must not modify:**<br>• `reconcileAction`, `operatorAction` or `act()`;<br>• the recovery engine or the identity store;<br>• permissions, authorization, runtime conditions or security headers;<br>• successful notices;<br>• staging, credentials or deployment behaviour.<br><br>**Acceptance criteria for the R2 PR:**<br>• `NOTICE_FAILURE` contains exactly the two approved codes.<br>• An `error` parameter keeps precedence over a `notice` parameter.<br>• Both failure notices render with `role="alert"`, the failure glyph and the accessible "Error:" prefix.<br>• Success notices keep their current appearance and announcement.<br>• Error rendering uses one shared alert branch, so the boundary self-tests' anchors stay unique.<br>• Unit and server-render tests cover both failure codes and a successful recovery.<br>• E2E shows an unsuccessful recovery and then a successful one, on disposable synthetic data. It may temporarily move **the local demo's disposable protective log only**, and must restore it even on failure. No staging, real data or persistent operational log may be touched.<br>• The census stays identical to the baseline, and E2E passes on both stores.<br>• Required CI, the accessibility checks and matched before/after captures pass.<br>• No existing test assertion is weakened.<br><br>**Required safeguard for `ui.tsx` (founder-accepted):** for a file in `structural`, the checker skips **every** structural finding, including its required-text check of the `SyntheticBanner` strings, which live in `ui.tsx`. The R2 implementation must therefore demonstrate:<br>• `ui.tsx` is **byte-identical to its merge-base version** apart from the approved changes: the `messages` import (adding `NOTICE_FAILURE`) and the `Notice` function;<br>• both `SyntheticBanner` strings are unchanged.<br><br>The reviewers verify both before acceptance.<br><br>R1 (recovery wording) and R3 (pause and lock vocabulary) are separate corrections. Does not authorize them, any other R-finding, staging, deployment or live records |

## 2026-12-25 — Milestone 3.0 Phase 4: R2 accepted and merged (decision 60)

**Record.** The founder accepted PR #36 (R2, decision 60) at its exact head `6c1d93ff036c6ea604248f8912eeceb52bd4dcb9` and separately authorized its merge on December 25, 2026 (Houston time). The 2026-11-12 entry above is kept as written, including its "proposed" status; this record states the outcome.

- **Merge:** merge commit `013aed9edb9c761d2cd4ae8465d0bc2bf66a833c`.
- **CI after the merge:** run 51897924862; both jobs passed.
- **Deployment:** the TIRO team's deployment is READY and assigned to `www.tiro.foundation`.
- **Independent review (Calaf), at the exact head:**
  - boundary self-tests: 132 of 132 passed;
  - browser E2E: 60 of 60 passed on the file store, and 60 of 60 on PostgreSQL;
  - unit tests: 560 of 564 passed. The four failures are the `managedLoginScript` tests on Windows, and the same four fail on the base;
  - restore-state checks: all six passed.

**Not claimed.** This record does not establish staging acceptance, Gate G4, access to Flight Deck in production, a manual assistive-technology pass, or verification of a real operator deactivation. Each stays open.

## 2026-12-25 — Milestone 3.0 Phase 4: recovery wording and lock vocabulary in Flight Deck (R1 and R3)

**Verdict.** The founder approved decision 61 on December 25, 2026 (Houston time), limited to the R1 and R3 wording below and one governance exception. Nothing is implemented by this entry. **Implementation may start only after this governance change is reviewed, approved and merged into `main`, and is then authorized separately.** The findings and the procedure are in the Gate G4 preflight (`docs/design/phase-4/pr-4-7/g4-preflight.md` §3.2, §3.5 and §4.2). Where its proposed wording differs from this entry, this entry's wording is the approved one.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 61 | **Say what recovery verification establishes, and only that (R1). Keep "Paused" for the outbound pause, and use "Locked" for the recovery lock (R3).** The approved wording, scope and acceptance criteria follow this table. Implementation only on the branch `phase-4/r1-r3-recovery-language`, under the exception for decision 61 in `scripts/test/flight-deck-boundary.exceptions.json` | **Approved, limited** | "Verified: contact allowed" and "Contact may resume" read as permission to contact people, even while outbound activity is paused. Verification establishes only that the database matches the protective log. "Paused" names both the founder's outbound switch and the recovery lock, which are separate states with separate remedies | R1 and R3 only. Does not authorize R4, R5, R6, R10 or any other finding, staging, deployment, Gate G4 or live records. The implementation PR is separate, and its merge requires the founder's review of its exact head |

**Approved wording (decision 61)**

| Where | Approved text |
| --- | --- |
| Health, recovery status, verified | "Verified: the database matches the protective log" (the same badge wording as Recovery, without a final period) |
| Health, recovery status, not verified | "Locked until recovery is verified", instead of a raw reason code |
| `recovery-verified` notice | "Recovery verified: the database matches the protective log. Verification does not resume paused outbound activity or authorize contact." |
| `recovery-incomplete` notice | "Recovery did not complete. Contact stays blocked; see the recovery status below." |
| `recovery-unverified` error | "Locked: this database has not yet been checked against the protective log. Nothing was shown, sent, or recorded." |
| `protective-log-unavailable` error | "The protective log could not be written, so nothing was changed. Contact is blocked until the log is reachable again." |
| Recovery, title while not verified | "Locked until recovery is verified" |
| Recovery, status while not verified | "Locked: …" for every reason, with each reason's explanation unchanged |

The `recovery-verified` notice must not imply that a lock existed or that contact is permitted. "Paused" stays wherever it describes an actual outbound pause, including the worker's status.

**Scope (decision 61): exactly five implementation files**

| File | Boundary | Change |
| --- | --- | --- |
| `src/lib/flightDeck/messages.ts` | Protected; exception `paths` | The four messages above |
| `scripts/flight-deck/e2e.mjs` | Protected; exception `paths` | The E2E checks below |
| `src/app/flight-deck/health/page.tsx` | Mixed; exception `structural` | The recovery status text |
| `src/app/flight-deck/recovery/page.tsx` | Mixed; exception `structural` | The title and the status prefix |
| `docs/flight-deck/manual-tests.md` | Not protected; no exception needed | Task 6 and §3.2 step 7 |

**The implementation must not modify:**
- on Health: the existing conditions, roles, glyphs, tones and actions, or the integration and outbound sections;
- on Recovery: the reason explanations, the verified badge, the controls, the messages that depend on the runtime, or the sign-out consequence (R5, a separate correction);
- R2's alert markup, or which notices are classified as failures;
- any other message, path or behaviour;
- server actions, access or authorization, the recovery engine, the runtime, identity, providers, the worker or security headers;
- deployment, staging, public forms, real data, dependencies or settings.

**Acceptance criteria for the R1/R3 PR**

*E2E, on both stores:*
- The existing 60 checks are kept and none is weakened. The check that quotes "Verified: contact allowed" is updated to the approved text.
- A failed recovery, and then a successful retry, still work. The failure keeps `role="alert"` and the success keeps `role="status"`.
- Outbound activity that was paused stays paused through a failed and then a successful recovery.
- Health shows the recovery status and the outbound status independently, with outbound paused and with it running.
- The success notice grants no permission to contact anyone.
- The disposable protective log is restored, even on failure.

*`docs/flight-deck/manual-tests.md`:*
- Task 6 and §3.2 step 7 distinguish four things: the recovery result; the outbound state; the accessible announcement and the retry; and consent or contact authorization, which is separate.
- The lift-confirmation criteria are kept.
- No human test is marked as performed.

*Verification, at the exact head SHA:*
- The scope diff shows the five files and no others.
- Boundary enforcement and its self-tests pass.
- The census is unchanged from the baseline on both stores.
- E2E passes on both stores, with at least 60 checks each.
- The required checks pass on Linux. Any Windows unit-test failure is explained against the base.
- axe passes, and matched before and after captures are recorded on both stores.
- Nothing is reported as a real screen-reader test or as staging acceptance.

**The exception.** It names the one branch, two protected paths and two structural files, with no wildcards, and leaves the existing exceptions unchanged. The checker reads exceptions from the merge base, so it has no effect until it is on `main`. For a file in `structural`, the checker permits every structural difference, so reviewers must confirm that both pages differ from their merge base only in the approved text.

## 2026-12-26 — Milestone 3.0 Phase 4: R1 and R3 accepted and merged (decision 61)

**Record.** The founder accepted PR #38 (R1 and R3, decision 61) at its exact head `cad8061937f9e58c9d6f36d46ac4f1ac5bc35ae3` and separately approved its merge on December 26, 2026 (Houston time). The 2026-12-25 entry above is kept as written; this record states the outcome.

- **Merge:** merge commit `0c94c06cb7559dba66f33b964a2182f977062104`.
- **CI after the merge:** run 51918804864; both jobs passed.
- **Deployment:** the TIRO team's deployment `dpl_2Hhht9h6hE36V4RmaR3oWSxcfi9Y`, built from that exact `main` commit, is READY at `www.tiro.foundation`.
- **Independent review (Calaf):**
  - browser E2E: 68 of 68 passed on the file store, and 68 of 68 on PostgreSQL;
  - axe: 15 scans on each store, none with a severe violation;
  - census: 75 screens on each store, compared by name, all identical to the baseline;
  - boundary and census self-tests: 132 of 132 passed;
  - unit tests: 560 of 564 passed on Windows. The four failures are the `managedLoginScript` tests, and the same four fail on the base. Linux CI is green;
  - matched before and after captures were recorded, and the disposable protective log was restored safely.

**Not claimed.** This record does not establish staging acceptance, a human screen-reader pass, acceptance of Flight Deck in production, or Gate G4. Each stays open.

## 2026-12-26 — Milestone 3.0 Phase 4: who can act on a recovery lock, and its consequence before the button (R4 and R5), proposed

**Verdict. Proposed; pending founder acceptance.** The founder approved preparing this draft on December 26, 2026 (Houston time), and nothing more. Nothing is implemented. **Three separate steps come first:** the founder accepts this exact text; it is merged into `main`; the implementation is then authorized separately. The findings are in the Gate G4 preflight (`docs/design/phase-4/pr-4-7/g4-preflight.md` §3.2, §3.5). Where its proposed wording differs from this entry, this entry's wording is the one proposed.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 62 | **On the locked Recovery page, say who can attempt to resolve the lock and what must be fixed first (R4). State the sign-out consequence before the button, and only where it applies (R5).** The proposed wording, scope and acceptance criteria follow this table. Implementation only on the branch `phase-4/r4-r5-recovery-guidance`, under the exception for decision 62 in `scripts/test/flight-deck-boundary.exceptions.json` | **Proposed: pending founder acceptance** | The page promises that a scheduled worker replays or checks automatically. The local demo has no scheduled worker, and staging's schedules are off by decision. The page never tells other roles who can act. The founder reads "everyone is signed out" only after the button. In the local demo it is untrue, and elsewhere it is true only when verification clears a recovery lock | R4 and R5 only. Does not authorize R6 to R12 or any other finding, staging, deployment, Gate G4 or live records. The implementation PR is separate, and its merge requires the founder's review of its exact head |

**What the code does (read at `0c94c06`)**

- The worker (`worker.ts`) attempts recovery for two reasons only: `journal-ahead` and `restore-in-progress`. An attempt can fail. It never attempts `journal-mismatch`, `journal-integrity` or `sink-unavailable`.
- Only a founder can use "Verify and replay now" (`reconcileAction`).
- `sink-unavailable` is not stored as a lock. Recovery is checked on every page load, so once the log can be reached the page shows whatever state is then true, which may be verified.
- A successful verification does not always end sessions. `reconcile()` (`recovery.ts`, `wasLocked`) ends every session only if both are true when it runs: an identity store exists (`rt.identity`; the local demo has none), and the database was locked. Locked there means that a recovery lock is stored, or that the log's restore fence is ahead of the database's.

**Proposed wording (decision 62)**

*1. Status reasons.* The "Locked: " prefix stays. Two reasons lose their final sentence about the scheduled worker; the other three are unchanged, including the `journal-integrity` requirement that a founder investigate before recovery can run.

| Reason | Proposed text after "Locked: " |
| --- | --- |
| `journal-ahead` | "the database is missing protective decisions the log holds (after a restore, or an interrupted write)" |
| `restore-in-progress` | "this database is a restored copy and has not yet been checked against the log" |

*2. Guidance.* One new paragraph after the status and before any control, only while locked. "Production" means `rt.mode` is `production`, which includes staging.

| Reason | Runtime | Founder | Signed in, any other role |
| --- | --- | --- | --- |
| `journal-ahead`, `restore-in-progress` | Local demo | "This demo has no scheduled worker. You can attempt verification now with “Verify and replay now”." | "This demo has no scheduled worker. Only a founder can attempt verification." |
| `journal-ahead`, `restore-in-progress` | Production | "The scheduled worker can attempt this on its next run, if its schedule is on. You can attempt it now with “Verify and replay now”. Neither attempt is guaranteed to succeed." | "Only a founder, or the scheduled worker if its schedule is on, can attempt this. Neither attempt is guaranteed to succeed." |
| `journal-mismatch` | Both | "Once this copy points at the right log, you can attempt verification with “Verify and replay now”." | "Once this copy points at the right log, only a founder can attempt verification." |
| `sink-unavailable` | Both | "When the log can be reached again, reload this page. If it is still locked, you can attempt verification with “Verify and replay now”." | "When the log can be reached again, reload this page. If it is still locked, only a founder can attempt verification from this page." |
| `journal-integrity` | Both | "Investigate the protective log before attempting recovery (operations.md §6). “Verify and replay now” does not replace that investigation, and it can fail again." | "Only a founder can investigate this and then attempt recovery." |

- In the local demo, the `journal-mismatch` and `sink-unavailable` guidance also begins with "This demo has no scheduled worker."
- **Not signed in,** any reason and runtime: "Sign in to see who can act on this lock. No records are shown here." The only control is the existing "Sign in" link.
- A reason code the page does not know gets no guidance.

*3. Consequence.* "If verification clears a recovery lock, everyone is signed out, you included, and signs in again." This replaces "When it succeeds, …", which is not always true. "A recovery lock" means a stored lock, or a restore fence that is ahead, at the moment of reconciliation, not what the page showed when it loaded: a page left open may describe a lock that is already cleared. The sentence moves to directly before the button and appears only when the founder's button is shown and `rt.identity` exists. In the local demo it is omitted. When Recovery is verified, or no button is shown, there is no consequence text.

**Scope (decision 62): exactly four implementation files**

| File | Boundary | Change |
| --- | --- | --- |
| `src/app/flight-deck/recovery/page.tsx` | Mixed; exception `structural` | The wording, its conditions and its order, as above |
| `scripts/flight-deck/e2e.mjs` | Protected; exception `paths` | The E2E checks below |
| `scripts/flight-deck/rehearse-production.mjs` | Protected; exception `paths` | Added assertions on the production wording and its order |
| `docs/flight-deck/manual-tests.md` | Not protected; no exception needed | Task 6 and §3.2 step 7 |

**The implementation must not modify:**
- which controls appear, for whom, and when. This includes the founder's button, which stays as it is for `journal-integrity`; no new capability is added;
- the R1 and R3 wording (decision 61) or the R2 failure notices (decision 60), including `messages.ts`;
- `reconcileAction`, the recovery engine, the runtime, identity, session revocation, the worker, the outbound pause, consent, access or authorization;
- shared components (`ui.tsx`, `client.tsx`), Health or any other page;
- the rehearsal's results file, its output path or its captures (R12);
- deployment, staging, public forms, real data, dependencies or settings.

**Acceptance criteria for the R4/R5 PR**

*E2E, on both stores, local demo:*
- The existing 68 checks are kept and none is weakened.
- A founder's failed recovery and then a successful retry still work, with the existing alert and status roles.
- While locked, the founder sees the guidance for the reason shown. The Status section never says that a worker will act or that anyone is signed out.
- While locked, a signed-in non-founder and a visitor who is not signed in each see their own guidance, no "Verify and replay now" button and no records.
- When verified, there is no guidance and no consequence.
- The only disposable file moved is still the demo's own protective log, and it is restored even on failure.

*Synthetic production rehearsal (`npm run rehearse:flight-deck`):*
- Every existing check is kept and none is weakened. It uses only its local mocks and its throwaway database: no live credentials, and no service outside the machine.
- For the restored copy (`restore-in-progress`), the founder's page as actually rendered shows, in this order: the status, the production guidance, the exact sign-out consequence above, the button. The former "When it succeeds, …" sentence is absent. `<script>` content is removed before the order is compared, because Next.js repeats page text there.
- The same page, requested without a session, shows only the signed-out guidance and "Sign in": no button, consequence or record.
- Other roles and reasons may be rendered from synthetic rows in the throwaway database. Any lock state changed for this is put back before the existing worker checks run.
- The run overwrites `docs/flight-deck/screens/production-rehearsal.json`, which is protected evidence. It must therefore either run in an isolated temporary copy of the repository, or first verify that this file is clean and afterwards restore that file only, from the exact baseline commit. No other tracked evidence is edited or restored. The generated file is not committed; the results go in the PR.

*Limits to state in the PR:*
- The local E2E reaches `journal-mismatch` and `journal-integrity`, not every reason.
- Each role, runtime and reason combination is listed as **rendered** (E2E or rehearsal) or **source review only**. None is described as tested if it was only read.
- The rehearsal is not staging, and its session does not come from a real Cognito sign-in.

*`docs/flight-deck/manual-tests.md`:*
- Task 6 and §3.2 step 7 also ask whether the tester can tell who can act on a lock, what must be fixed first, and, where the consequence is shown, whether they understood before pressing the button that everyone is signed out if verification clears a recovery lock. A successful verification that clears no lock signs no one out, and is not recorded as a failure.
- The four distinctions from decision 61 and the lift-confirmation criteria (R9) are kept.
- No human test is marked as performed.

*Verification, at the exact head SHA:*
- The scope diff shows the four files and no others.
- Boundary enforcement passes, and the boundary and census self-tests pass (132 of 132).
- The census matches the baseline exactly on both stores. It is taken on a warm server, so that server actions are compared by name from the build's manifest and not as placeholders.
- E2E passes on both stores, with at least 68 checks each.
- The required checks pass on Linux. Any Windows unit-test failure is explained against the base.
- axe passes, including the locked states, and matched before and after captures are recorded on both stores.
- Nothing is reported as a real screen-reader test, a completed manual task or staging acceptance.

**The exception, and what reviewers must prove.** It names the one branch, two protected paths and one structural file, with no wildcards, and leaves the existing exceptions unchanged. The checker reads exceptions from the merge base, so it has no effect until it is on `main`. For a file in `structural`, the checker suppresses **every** finding, including a changed permission check or action. The reviewers must therefore compare `recovery/page.tsx` with its merge base and confirm that:
- the only differences are the two shortened reasons, the guidance and the conditions that select it, the consequence's exact wording, its position and its `rt.identity` condition, and presentation (`className`, comments and formatting);
- those conditions use only values the page already has: `rt.mode`, `rt.identity`, `actor` and the lock reason;
- the imports, data reads, runtime guard, form, action binding, return token, button, both links and the conditions that show them are byte-identical, apart from presentation.

**Known limits, left unchanged**
- The page shows the state from when it loaded. If the lock has been cleared since, or the log was unreachable and is back with no lock stored and no restore fence ahead, verification can succeed without signing anyone out. The consequence stays true because it is conditional, but the page cannot say in advance which will happen.
- After a failed attempt with the log missing, the page can show `journal-mismatch` while the stored lock is `journal-integrity`. It shows `journal-integrity` once the log is back.
- The lock alert in `worker.ts` says "The worker retries automatically" for every reason except `journal-integrity`. That overstates it in the same way, but the file is protected and outside this decision.
- Health's own "Verify and replay now" button is unchanged.

R9, R10, R12 and every other finding stay separate. Gate G4 stays closed.

## 2026-12-26 — Milestone 3.0 Phase 4: R4 and R5 accepted and merged (decision 62)

**Record.** The founder accepted PR #40 (R4 and R5, decision 62) at its exact head `8675ca2b29127622e8526490d7262d8a812b9fb2` and separately authorized its merge on December 26, 2026 (Houston time). It was merged at 03:46. The proposal above is kept as written, including its "proposed" status; this record states the outcome.

- **Merge:** merge commit `586e3d9389d6c8e7b69011639dc2e31aa2a61cf1`. Its tree, `4a99266bf52cf8a09db492492a44c826793117a5`, is the tree that was tested.
- **CI:** run 51929666275 on the PR (Linux) and run 51930207276 on `main` after the merge; both jobs passed in each.
- **Deployment:** the TIRO team's production deployment `dpl_Dej5e8nhJUHtX5zzust4TR27EwP7`, built from that exact `main` commit, is READY.
- **Verification of that tree:**
  - browser E2E: 83 of 83 passed on the file store, and 83 of 83 on PostgreSQL;
  - axe: 18 scans on each store, none with a serious or critical violation;
  - census: 75 screens on each store, with server actions compared by name, identical to the R1/R3 head (see the print-view note below);
  - boundary and census self-tests: 132 of 132 passed;
  - build and type checks passed. Lint reported only its two existing warnings;
  - unit tests: 560 of 564 passed on Windows. The four failures are the same `managedLoginScript` tests as before;
  - matched before and after captures were reviewed;
  - the disposable protective logs were restored safely, and the demo ports were closed.
- **Synthetic production rehearsal, run locally:** 46 of 46 passed. This includes the restored copy as the founder sees it (the order of status, guidance, consequence and button) and as a visitor without a session sees it. The generated `production-rehearsal.json` was restored to its exact baseline.

**The intermittent print-view 404 was seen again.** In the first file-store census, taken while a build was running, the relationship print view answered 404. Nothing else differed. After an isolated restart it answered 200. That cold run recorded placeholders for some server actions, so the census was repeated on the warm server under the same strict comparison, and it was identical. No check was relaxed. The symptom matches the preflight's §5. **Its cause is not established,** and the concurrent build is recorded as a circumstance, not as the cause.

**Not claimed.** This record does not establish a real Cognito sign-in, staging acceptance, a completed manual task or Gate G4. Each stays open.

## 2026-12-26 — Milestone 3.0 Phase 4: capture the production-only screens in the synthetic rehearsal (R12), proposed

**Verdict. Proposed; pending founder acceptance.** The founder approved preparing this draft on December 26, 2026 at 04:52 (Houston time), and nothing more. Nothing is implemented. **Three separate steps come first:** the founder accepts this draft at its exact head; its merge into `main` is authorized; the implementation is then authorized separately. The finding and the options are in the Gate G4 preflight (`docs/design/phase-4/pr-4-7/g4-preflight.md` §3.4, §6). This entry proposes its option C.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 63 | **Let the synthetic production rehearsal write its results outside the repository, and, only when asked, capture the screens that exist only in production mode (R12, option C).** The output rules, capture matrix, safety limits and acceptance criteria follow this table. Implementation only on the branch `phase-4/r12-rehearsal-capture`, under the exception for decision 63 in `scripts/test/flight-deck-boundary.exceptions.json` | **Proposed: pending founder acceptance** | Gates, production sign-in and Health's Operators and Launch-gates sections answer 404 or are absent in the local demo, by design. Their findings (P9, R8) were made from source, so a change to them could not be compared before and after. The rehearsal already runs the production build on one machine with fictitious settings, and is the smallest reviewed place to capture them | R12 only. Does not authorize P9, R8, R9, R10 or any other finding, staging, real data, settings, deployment or Gate G4. The implementation PR is separate, and its merge requires the founder's review of its exact head |

**What the code does (read at `586e3d9`)**

- The rehearsal always overwrites `docs/flight-deck/screens/production-rehearsal.json`, which is protected evidence, and ignores any argument it is given.
- `src/proxy.ts` serves Flight Deck only on the configured host. The session cookie is `__Host-` and Secure, and the rehearsal's server speaks plain HTTP on loopback.
- The Gates page reads gate rows on every request. The console's shell and the worker route use a copy cached for up to 30 seconds (`gateRecords`, `runtime.ts`).
- Verifying the restored copy ends every session, and an existing check proves it. After that, the founder session minted by `rehearse-approve-gate.ts` no longer works.
- The privacy notice is a draft, so `approveGate` refuses every public-form approval, and the public form cannot open.

**1. Output (decision 63)**

| How it is run | Results file | Browser |
| --- | --- | --- |
| `npm run rehearse:flight-deck`, `REHEARSAL_OUT` not set | `docs/flight-deck/screens/production-rehearsal.json`, exactly as today | None |
| `REHEARSAL_OUT=<directory>` | `<directory>/production-rehearsal.json`; nothing is written to the repository | None |
| `REHEARSAL_OUT=<directory>` and the argument `--capture` | As above, with the images and `capture-manifest.json` | Yes |

**Arguments and output are judged first,** before the build check, any temporary folder, database, server or browser, and before any code that can write a results file. A refusal exits with code 2, writes no results file, and leaves the protected file untouched:
- `--capture` is the only way to ask for captures; no environment variable does. `--capture` without `REHEARSAL_OUT` is refused, and so is any other argument, so that a misspelled flag cannot run the default and overwrite protected evidence.
- `REHEARSAL_OUT` set but empty is refused; it does not mean "not set".
- It is an absolute path on a local drive, with no `..` segment. It names a directory that is empty, or that does not exist yet and whose parent does.
- **Containment is judged on canonical paths.** The path must already be canonical: if the directory or any folder above it is a symbolic link, junction or other reparse point, or is given by a short name, it is refused. Letter case is ignored where the file system ignores it. The directory must be outside every checkout of this repository (`git worktree list`) and its Git directory. If Git or the file system cannot answer, the run is refused.

**The checked directory must still be the one written to.** Creating a file exclusively only prevents overwriting. It still follows a link put in place of a parent folder, so it is not enough alone:
- The script records the identity (volume and file ID) of the directory and of every folder above it, and holds the directory for the whole run so that it cannot be replaced unnoticed. On Windows an open file inside it blocks renaming it or its parents, for as long as that file is there. On Linux, files are written relative to the open directory.
- Before relying on the hold, the script proves it on that volume, with a folder of its own inside the output directory, which it then removes. A platform or volume where it cannot be proved is refused.
- For each file, it confirms the hold and every recorded identity, creates the file exclusively, and confirms that the open file is in the recorded directory. **Only then does it write any content,** through that open file. Any difference stops the run with a nonzero exit, and nothing more is written.
- **With `REHEARSAL_OUT` set, no output file may be created outside the verified directory or in any checkout, not even an empty one.** This covers the results file, the images, the manifest, and the hold and proof files. The run's own temporary folder is separate, and is deleted at the end as today. Creating the file must itself be confined to the verified directory; the check after creation is an extra safeguard, not the confinement. A race that could leave even an empty file elsewhere is a failed design, not an accepted limit. If confinement needs platform facilities that are not available within this scope, work stops and returns to the founder. The rule is not relaxed.

**2. Capture matrix (decision 63)**

Twelve states, each in the dark and light themes at 1440 and 390 px: **48 images**, each one full-page capture.

| State | What is in the throwaway database | What must be on the page |
| --- | --- | --- |
| `sign-in` | The console approved; no session | "Continue to sign in", and no test identity |
| `gates-absent` | No console row | Console: "Not approved", with the form |
| `gates-unsigned` | The unsigned row the rehearsal already writes, written again | "Not valid: recorded without a verified approval …" |
| `gates-bad-signature` | The real approval with one character of its signature changed | "Not valid: its signature does not verify; it opens nothing" |
| `gates-wrong-gate` | The real console approval copied to the public-form row | Public form: "Not valid: it is filed under the wrong gate"; the console stays approved |
| `gates-approver-inactive` | The approver deactivated | "Not valid: its approver is no longer an active operator" |
| `gates-approver-not-founder` | The approver's role changed to operator | "Not valid: its approver is no longer a founder" |
| `gates-subject-mismatch` | The approver's provider subject changed | "Not valid: its approver's identity no longer matches" |
| `gates-notice-changed` | A test record in the public-form row (see below) | Public form: "Not valid: the privacy notice has changed since it was approved" |
| `gates-approved` | The approval made earlier in the run by `approveGate`, unaltered | "Approved by …", and "Fresh enough to approve" |
| `gates-stale` | No console row; a session whose sign-in was more than 10 minutes ago | "Sign in again to approve …" and the "Sign in again, then approve" button |
| `health` | The console approved | The Operators section with its controls, and the Launch gates section |

- **All seven invalid reasons in `verifyGate` are included.** None needs a bypass, altered HTML or a change to the application.
- **`gates-notice-changed` needs one synthetic record that no founder approved.** It cannot be valid, by construction: the helper fixes every field and accepts none from its caller; the gate is always the public form; and the notice version is a fixed text that no notice uses. The application's own `signGate` signs it with this run's throwaway secret, and the helper returns it only if the application's own `verifyGate` answers exactly `notice-changed`. The manifest labels it as a test record, never as an approval. `/pilot` must still say "Form not yet open" while the record exists.
- **Signed-in states use a second fictitious founder,** because three states alter the approver's own row. Each state gets a new session, made by the same `createSession` call the rehearsal already uses. It is fresh in every state except `gates-stale`.

**Before each image** the script confirms the response status (200), the exact path, the expected gate state in the right section, and that the navigation is shown only when the console gate is valid. After any change to the console row it waits out the 30-second cache, so the shell and the page describe the same state. An unexpected status, redirect or text fails that state, and no image is saved for it.

**The manifest** records, for each image: the state, theme, viewport, HTTP status, the confirmed text, the file name and its SHA-256. For the run it records the exact commit, the build ID, the matrix, the refused requests, and whether the set is complete. Captures are refused if a tracked file differs from that commit. A missing or failed image marks the set incomplete, and the run exits nonzero.

**3. Safety limits (decision 63)**

*The browser and its requests:*
- A new headless browser with its own temporary profile, separate from `flight-deck-browser.mjs`, whose local-demo guard is not changed. The script finds the debugging port in that profile, so it cannot attach to another browser, and closes only the browser it started.
- Pages are opened at the fixed public origin `https://ops.rehearsal.invalid`. **The browser never connects to it.** Each request is paused (DevTools `Fetch`) and passed to a relay inside the rehearsal's own process. The relay asks the rehearsal's server at `127.0.0.1`, on this run's port, with that host name, and returns the actual status, headers and body, unaltered except for transfer encoding.
- **A second, independent guard denies all network access by default.** Blocking name lookups is not enough: it does not stop a direct IP address, and DevTools interception does not see every kind of request. The guard is a proxy on loopback, in the rehearsal's own process, that refuses and counts every request and never opens a connection. It is running before the browser starts. The browser is started with it as the only route for all traffic, **including loopback, which browsers otherwise exempt**, with name lookups blocked, and with QUIC and direct WebRTC traffic off. It covers pages, workers, service workers, WebSockets and the browser's own background requests. The relay is the only way to an answer.
- Service workers are bypassed. After the controls below, any new page, popup or worker that the script did not open is stopped before it runs, and fails the run.
- After the controls below, a request that reaches the guard for the rehearsal's host, or for a loopback or private address, fails the run. The browser's own background requests are refused and listed by host in the manifest.
- These are settings of this one browser process. **No operating-system, proxy, firewall, name-lookup, certificate or browser-policy setting is changed.** If a managed browser policy or anything else keeps the guard from being in force, the controls fail and the run stops.
- The relay allows `GET` for the one page the current state needs, without a query string, and for `/_next/static/`. It refuses everything else. Next.js link prefetches to the same host are refused and counted. A request to any other host, with any other method, or to `/flight-deck/auth/`, `/flight-deck/export/` or `/flight-deck/internal/` fails the run, apart from the deliberate attempts made before the first capture.
- The relay adds the session cookie to that one page request, in memory. The token never enters the browser, an argument, an environment variable, a file, a log or the manifest. A response that sets a cookie fails the run.
- The script has no function to click, type or submit, and never follows the Cognito link. It sets only the theme preference and the viewport.
- **Not permitted:** disabling web security or the sandbox, ignoring certificate errors, bypassing the page's Content-Security-Policy, exempting any address from the guard, setting browser-wide headers or cookies, or a host, port, URL or session supplied from outside. If the captures cannot be made within these limits, or the controls cannot prove the guard, work stops and returns to the founder. No limit is relaxed to continue.

*Controls that prove the isolation, in every capture run, before any rehearsal page is opened or session created:*
1. **Local first.** Test listeners on loopback, for HTTP, WebSocket and UDP, count what reaches them. The rehearsal's own process connects to each once, to show that it counts. With DevTools interception off, the browser then tries them by `127.0.0.1`, `localhost` and `[::1]` (where the machine has it): page navigation, `fetch`, WebSocket, a worker, and WebRTC for UDP. The listeners must count nothing more, and the guard must count each HTTP and WebSocket attempt.
2. **Reserved addresses, only if step 1 passes.** The same attempts are made to documentation addresses (`192.0.2.0/24`, `2001:db8::/32`) and `.invalid` names. No real external address is ever used.
3. **With interception on,** the attempts are repeated, together with a service-worker registration from a blank control page that the relay supplies and that is never captured. A form post to Gates, `/flight-deck/auth/login` and a private page are also tried. The relay or the guard must record each refusal, and the rehearsal's server must receive none of them.

An attempt that fails without being recorded by the relay or the guard proves nothing, and counts as a failed control. For UDP, which the guard cannot see, the proof is that the listener counts nothing.

*The database and the application:*
- Rows may be changed only after `rehearsal-capture.mjs` confirms that the database is the one this run created: its data directory is inside this run's temporary folder, and its loopback address, port, name and TLS match. The S3 test server must be on loopback, and the Cognito settings must be the rehearsal's fixed fictitious ones. Any inherited `FLIGHT_DECK_*` variable that the rehearsal does not set itself is refused.
- **Captures run at one point:** after the check that a scheduled call is accepted at once, and before the protective log is made unreachable. By then 44 of the 46 checks are recorded. Health needs the log, so captures cannot come after the last two.
- The gate, operator and session rows are saved before the first change. They are restored after the last capture, and after any failure, and compared field by field. The protective head, the restore fence, the audit and worker-run counts and the objects in the test log must also be unchanged. The script then waits out the gate cache before the last two checks run. If the restoration cannot be confirmed, the run fails.
- **The fixture helper does not trust its caller.** It takes no arguments, and accepts only three fixed requests over a private channel from the process that started it: a fresh session, a stale session, and the one test record. Before it loads any application code, and again before each request, it makes its own checks, and refuses if any fails:
  - **the run:** a random marker made by this run is the same in the run's temporary folder, in the database (as a database comment, not an application row) and in the S3 test server. It also carries a fingerprint of the session secret the run generated, which must match the one the helper was given;
  - **the database:** the running server itself reports that its data directory is that temporary folder; the address, port, name and TLS are the expected ones;
  - **the identities:** the only operators are the two fictitious founders, by their exact `.invalid` addresses, and the only relationship is the rehearsal's test person;
  - **the log:** the endpoint is `http` on loopback and is the marked S3 test server;
  - **the settings:** Cognito and AWS values are the rehearsal's fixed fictitious ones. Any other `FLIGHT_DECK_*` or `AWS_*` value, including a role, is refused.
- The helper can create sessions only for the second fictitious founder, and sign only the one test record. Started by itself, it exits with code 2 without loading application code or connecting to anything. The marker is removed with the other fixtures.
- Rows are changed directly in the throwaway database, never through the operator or gate actions, so no protective event is written.
- Each page's text and HTML, before its image is taken, and each results file and manifest, before it is written, is searched for every secret and token of the run. A match fails the run, and that image or file is not written.

**Scope (decision 63): exactly four implementation files**

| File | Boundary | Change |
| --- | --- | --- |
| `scripts/flight-deck/rehearse-production.mjs` | Protected; exception `paths` | `REHEARSAL_OUT`, `--capture`, and one call at the point above. The existing checks are not edited |
| `scripts/flight-deck/rehearsal-capture.mjs` | New; protected; exception `paths` | The argument and output rules, the relay, the network guard and its controls, the browser, the matrix, the saved rows and the manifest. Run by itself, it does nothing |
| `scripts/flight-deck/rehearsal-capture-fixtures.ts` | New; protected; exception `paths` | The two steps that need the application's own code: `createSession`, and `signGate` for the one test record, behind its own checks above. The alternative is a second copy of the signing code. It is separate from `rehearse-approve-gate.ts`, on which the 46 checks depend |
| `scripts/test/flight-deck-rehearsal-capture.test.mjs` | New; protected; exception `paths` | The negative tests below |

**The implementation must not modify:**
- anything under `src/`, including Gates, sign-in, Health, authorization, sessions, cookies, the gate rule, security headers and `src/proxy.ts`;
- `rehearse-approve-gate.ts`, `fake-s3.mjs`, `flight-deck-browser.mjs`, `flight-deck-capture.mjs`, the census or `e2e.mjs`;
- the R1 and R3 (decision 61), R2 (decision 60) and R4 and R5 (decision 62) wording and behaviour;
- `package.json`, workflows, dependencies, committed evidence, deployment, staging or settings.

**Acceptance criteria for the R12 PR**

*Negative tests, without a production build or live services:*
- **Output:** each of these is refused, and nothing is written: an empty value; a relative path; a `..` segment; a directory that is not empty; a file; the repository, a folder inside it, a folder that contains it, another worktree and the Git directory; `docs/flight-deck/screens`; and a symbolic link or junction, as the directory or as a parent. While the directory is held, replacing it or its parent fails or is detected. If the hold is removed and a link is put in place of the directory or a parent, between any two steps of a write, no file, not even an empty one, is created outside the recorded directory or in any checkout, and no existing file changes. A single stray file fails this criterion. A volume that fails the hold's proof is refused.
- **Arguments:** the actual script is started with an unknown argument, a misspelled `--capture`, `--capture` without `REHEARSAL_OUT`, and an empty `REHEARSAL_OUT`, in a disposable copy with and without the build marker the script looks for (`.next/BUILD_ID`). Each exits with code 2, creates no temporary folder, and leaves the protected file's content and modification time unchanged.
- **Requests:** another host, a host that only begins or ends like the right one, another port, `http`, a user name in the URL, a query string, an encoded or `..` path, a page the state does not need, each forbidden path above, and every method other than `GET` are refused before they reach the server.
- **Session:** the cookie goes only to the current state's page request, never to a static file or a refused request. A planted secret in the output is caught.
- **Guard:** it refuses and counts plain requests, tunnels and WebSocket upgrades, and opens no connection. Outside that one test of the controls, a browser start without it, or with any address exempted, is refused.
- **Fixture helper:** it is refused when started by itself; with any argument; with an unknown request; with a missing or different marker in any one of the three places; with a different session secret; with a database, log or identity that is not the rehearsal's; and with a real-looking AWS, Cognito or role setting. In each case no application code is loaded and nothing is signed or created. The test record gives `notice-changed` and can never give a valid result, for either gate.
- **Database:** a database that is not this run's is refused before any row changes. After a failure injected in the middle of the matrix, the rows are restored exactly. This uses a throwaway PostgreSQL started by the test.
- **Completeness:** a missing image, a wrong status and a wrong gate state each give a nonzero exit.

*In the browser:* every control above passes in every capture run, and the PR includes the counts from the listeners, the relay, the guard and the rehearsal's server. The test file also runs step 1 once with only the usual loopback exemption put back, so that everything else still goes to the guard. Step 1 must then fail, which shows that the controls can detect a gap.

*Rehearsal, after a production build of the exact head:*
- With `REHEARSAL_OUT` and without `--capture`: all 46 existing checks pass, with the same names, and no browser starts. The protected file is not touched.
- The default output is run, not only read: in a disposable copy of the repository at the exact head, `npm run rehearse:flight-deck` with no argument and no `REHEARSAL_OUT` passes the same 46 checks, starts no browser, and changes one tracked file only, `docs/flight-deck/screens/production-rehearsal.json`, in its existing format. The original checkout is unchanged.
- With `--capture`: the same 46 checks pass, together with the capture checks, and all 48 images and the manifest are present.
- After the last two runs, `git status` is unchanged and no process or temporary folder of the run remains.
- The reviewers look at every image and compare it with its manifest entry.

*Verification, at the exact head SHA:*
- The scope diff shows the four files and no others, and every existing check in `rehearse-production.mjs` is unchanged.
- Boundary enforcement passes, and the boundary and census self-tests pass (132 of 132).
- The required checks pass on Linux. Any Windows unit-test failure is explained against the base. Lint reports no new warning.
- No image, manifest or generated results file is committed.

**The exception.** It names the one branch and the four paths above, with no wildcards and no structural exception, and leaves the existing exceptions unchanged. A `phase-4/*` branch is enforced on paths, so it is needed even though no presentation file changes. The checker reads exceptions from the merge base, so it has no effect until it is on `main`.

**Known limits**
- **Not yet prototyped or proved:** the browser guard and relay, and the confinement of output on each platform. This entry sets what they must achieve; it does not show that they can. If either fails, the implementation stops and returns to the founder.
- **Linux CI will not run the new test file.** CI runs named test files, and the lists are in `package.json` and the workflow, which are outside this scope. The tests are run by hand at the exact head and reported in the PR. Adding them to CI needs its own authorization.
- The controls show that the request types they try do not get past the guard. They are not a proof about every possible kind of traffic, and nothing is recorded at the operating-system level.
- The output and helper checks protect against mistakes, substituted folders and use outside the rehearsal. They are not a defence against a hostile program running with the user's own rights, which could change the files afterwards. This does not excuse a file created outside the verified directory.
- The manifest records the build ID, but the script cannot prove that the build came from the recorded commit. The build is made immediately before the run, and reviewers confirm it.
- **Not captured; source review only:** Gates as seen by a signed-in person who is not a founder; an unknown sign-in time; Gates' messages after a submission; a valid public-form approval and its form, which cannot exist while the notice is a draft; and Health's row for a deactivated operator.
- The images are a visual baseline for deciding P9 and R8. They do not accept either one, and they are not an accessibility result, a real Cognito or MFA sign-in, staging evidence, manual task 7 or Gate G4.
- Dates and operator ids differ between runs, so later comparisons are made by eye, not pixel by pixel.

P9, R8, R9, R10 and every other finding stay separate. Gate G4 stays closed.

## 2026-12-26 — Milestone 3.0 Phase 4: show sign-in freshness as a precondition, not an approval, on Gates (P9 and part of R8), proposed

**Verdict. Proposed; pending founder acceptance.** The founder approved preparing this draft on December 26, 2026 at 19:09 (Houston time), and nothing more. Nothing is implemented. **Three separate steps come first:** the founder accepts this draft at its exact head; its merge into `main` is authorized; the implementation is then authorized separately. P9 was accepted in principle in the PR 4.6 review (`docs/design/phase-4/pr-4-6/semantic-review.md` §5, §7), to be verified once Gates could be captured. R8 is in the Gate G4 preflight (`docs/design/phase-4/pr-4-7/g4-preflight.md` §3.3) and was never authorized. Where the preflight's wording differs from this entry, this entry's is the one proposed.

**R8 has three parts. This entry proposes two:** the freshness line and the button's tone. **The third, showing the approver's name, is deferred.** Accepting this entry does not authorize it (see "Deferred: the approver's name").

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 64 | **On Gates, show a recent sign-in as a precondition with its expiry time, not as a completed approval, and give the button the default tone when the sign-in is not recent (R8, in part). Set the sign-in line as a state line and the withheld reasons in the withheld form (P9).** The approver stays as six characters of the id, as today. The wording, scope and acceptance criteria follow this table. Implementation only on the branch `phase-4/p9-r8-gates-presentation`, under the exception for decision 64 in `scripts/test/flight-deck-boundary.exceptions.json` | **Proposed: pending founder acceptance** | "✓ Fresh enough to approve" has the same form as "✓ Approved by …" below it, so a precondition looks like an approval. It also never says when it lapses. A filled button that leads to sign-in looks like the approval itself | P9 and these two parts of R8 only: presentation, not authorization, with no new data read. Does not authorize the approver's name, R6, R7, R9, R10, R11 or any other finding, staging, real data, settings, deployment or Gate G4. The implementation PR is separate, and its merge requires the founder's review of its exact head.<br><br>**For the founder to decide:** whether two states that the capture tool cannot make, an unknown sign-in time and a viewer who is not a founder, may be accepted on rendered HTML, without an image (see "Evidence") |

**What the source establishes (read at `be0de1d`)**

- A sign-in is recent if no more than `APPROVAL_FRESHNESS_MS` (10 minutes) has passed since the session's `authTime`; exactly 10 minutes still counts. The page works this out once, when it loads.
- `approveGate` applies the same limit again on submit, with its other checks. If the time is too old or missing, nothing is recorded and the founder is sent to `/flight-deck/auth/login?reauth=1`.
- `authTime` is the identity provider's `auth_time`, in whole seconds. It can be missing, and then approval is refused.
- **The application does not verify the second factor itself.** The user pool enforces it before issuing a token (`oidc.ts`). The page knows when the founder last signed in, not how. The preflight's "You signed in with your second factor at …" is therefore not used.
- `verifyGate` gives seven invalid reasons. For a valid approval it returns the signed approval, which holds an id and no name.
- **Gates is outside recovery isolation.** It must work before the console opens, so it does not use `requirePage`. While recovery is locked, every other private page redirects to Recovery, but Gates is still served.

**What the baseline images show, and what they do not**

The one baseline is the R12 capture (decision 63) at `550ddc720393d8bb03352cfa544ce78f6af93f26`, whose tree, `52d0fa990a9fefe00ed7ef3886cde97871feab98`, is the tree of merged `main` at `be0de1dc3851d966c2d9f3a4c04b3cbe4fa1134b` (PR #42). The first run stopped after 24 of 48 images, when the relay's connection to the local server timed out; it exited 1, and its rows were restored. It is not used. An unchanged second run exited 0: 52 of 52 checks, 64 isolation controls and 48 of 48 images. For this draft, all 48 files were matched to the manifest's hashes, and all 40 Gates images were looked at.

- **Shown,** in both themes at 1440 and 390 px:
  - "✓ Fresh enough to approve" in the same form as the console's "✓ Approved by …", and also above "Not approved" and "Not valid" gates;
  - the same filled button for "Approve" and for "Sign in again, then approve";
  - all seven invalid reasons, "Not approved", and both withheld reasons that a founder sees.
- **Not shown; known from source only:** an unknown sign-in time; Gates for an operator or reviewer, including "Only a founder can approve launch gates."; Gates while recovery is locked; the messages after a submission; a page left open past the 10 minutes; the public form's own approval form, and a valid public-form approval, which cannot exist while the notice is a draft.
- The sessions and approval are synthetic. The images are not evidence of a real Cognito sign-in, a second factor, accessibility, staging or Gate G4.

**Proposed wording and form (decision 64)**

*1. The sign-in line,* for a founder only, as today. One paragraph in the existing `fd-state` form, with no badge, tone or glyph. Times use the page's existing format, for example "2026-12-26 17:07 UTC".

| Sign-in time | Proposed text |
| --- | --- |
| Recent | "You last proved your identity {time}. Fresh enough to approve when this page loaded. For approval, this sign-in counts as recent until {time + 10 minutes}. This is a precondition, not an approval: the server checks it again when you submit." |
| Not recent | "You last proved your identity {time}. For approval, this sign-in counted as recent until {time + 10 minutes}." Then the existing link, unchanged: "Sign in again to approve (required within 10 minutes)" |
| Unknown | "This session does not record when you last proved your identity, so it cannot be used to approve." Then the same link. No time is shown or estimated |

- The expiry is `authTime` plus the exported `APPROVAL_FRESHNESS_MS`, never a second copy of the number and never counted from when the page loaded. `isFreshAuth` alone decides whether the sign-in is recent.
- It is a fixed time, written by the server, with no countdown or script. Every sentence stays true on a page left open.
- The format drops seconds, so the time shown is never later than the real limit, and less than a minute earlier.

*2. Each gate's status: unchanged,* in words, tones, glyphs and form.

| State | Text |
| --- | --- |
| Valid approval | "Approved by {last six characters of the id} on {time}" |
| No row | "Not approved" |
| `unsigned` | "Not valid: recorded without a verified approval (for example from the old admin script); it opens nothing" |
| `bad-signature` | "Not valid: its signature does not verify; it opens nothing" |
| `approver-inactive` | "Not valid: its approver is no longer an active operator" |
| `approver-not-founder` | "Not valid: its approver is no longer a founder" |
| `subject-mismatch` | "Not valid: its approver's identity no longer matches" |
| `notice-changed` | "Not valid: the privacy notice has changed since it was approved" |
| `wrong-gate` | "Not valid: it is filed under the wrong gate" |

*3. Withheld reasons.* The words and conditions are unchanged. All three take the existing `fd-withheld` form: "Only a founder can approve launch gates.", "Approve the console first." and "Not available: the privacy notice (…) is still a draft. The reviewed notice must be in place first."

*4. The approval form.* It keeps its enclosure (`fd-panel`), statement, required checkbox, fields and order. The button is filled only when the sign-in is recent; otherwise, including when the time is unknown, it has the default outline. Its words, and so its accessible name, are unchanged: "Approve", or "Sign in again, then approve". It is not disabled, and it submits as today.

**Scope (decision 64): exactly one implementation file**

| File | Boundary | Change |
| --- | --- | --- |
| `src/app/flight-deck/gates/page.tsx` | Mixed, an authorization screen; exception `structural` | Parts 1, 3 and 4 above |

`fd-state` and `fd-withheld` already exist, so no stylesheet changes. P9 alone would need no exception. The two parts of R8 do: they change text, conditions and an import.

**The implementation must not modify:**
- the data the page reads, or who approved as it is shown;
- `gates/actions.ts`, `gates.ts`, the 10-minute limit, or any check, signature, statement or recorded field;
- sign-in, re-authentication, the callback, sessions, identity, roles, the runtime, recovery or `src/proxy.ts`;
- which controls, links and reasons appear, for whom and when;
- `messages.ts`, shared components, any stylesheet, Health, sign-in or any public page;
- the rehearsal, its 46 checks, the capture tool, E2E, the census, the boundary checker or any test;
- `docs/flight-deck/manual-tests.md`, workflows, dependencies, committed evidence, deployment, staging or settings.

**Evidence: no protected tooling changes**

- The capture tool requires the words "Fresh enough to approve" in every Gates state with a recent sign-in, and their absence in the stale one. The proposed text keeps them, so **the same unmodified tool makes the images before and after.** If the wording changes in review and drops them, the tool must change too, which is outside this decision.
- The tool cannot make an unknown sign-in time or a session that is not a founder's. **These two are proposed for acceptance on rendered HTML, not images:** the real page, `gates.ts` and in-memory identity store, with only the request's runtime and the action import replaced, run from a script outside the repository. The script and its output go with the PR's evidence.
- **A prototype of this design was rendered that way for this draft,** in a throwaway copy, for 81 combinations of role, sign-in time and gate state, and met the rendered-HTML criteria below. That shows the wording and scope can work together. It is not the implementation, a production build, a browser, a real session or a manual test, and it does not replace any criterion below.
- **Not proposed; each needs its own decision:**
  - *A committed render test.* Smallest scope: one new file under `scripts/test/`, run by hand, as in decision 63. Running it in CI would also change `package.json` or the workflow.
  - *Images of the two states.* Smallest scope: three protected files, `rehearsal-capture.mjs`, `rehearsal-capture-fixtures.ts` and their test, because the helper accepts only three fixed requests and the matrix is fixed at 48.

**Acceptance criteria for the P9/R8 PR**

*Images, before and after:*
- After a production build of the exact head, `--capture` with a new `REHEARSAL_OUT` gives 52 of 52 checks and 48 of 48 images. A failed run is reported, not hidden, and is repeated without changes.
- The baseline is the capture above. It stands only if nothing but `docs/` and the exceptions file differs between `be0de1d` and the PR's merge base. Otherwise a new baseline is made at the merge base.
- The reviewers compare all 48 pairs by eye, in both themes and at both widths:

| Images | Expected difference |
| --- | --- |
| `gates-approved`, `gates-wrong-gate`, `gates-notice-changed` (12) | The sign-in line; the withheld form of the draft-notice line |
| `gates-absent`, `gates-unsigned`, `gates-bad-signature`, `gates-approver-inactive`, `gates-approver-not-founder`, `gates-subject-mismatch` (24) | The sign-in line; the withheld form of "Approve the console first."; the button still filled |
| `gates-stale` (4) | The sign-in line, with the same link; the withheld form of "Approve the console first."; the button outlined |
| `sign-in`, `health` (8) | None |

- Dates and ids differ between runs. The approver is six characters in every image, before and after, and no name appears in its place.
- In every Gates image, ✓ appears only on a valid approval, nothing is cut off or overflows, and the enclosure is unchanged.

*Rendered HTML, each of the three roles with a recent, old and unknown sign-in, for all nine gate states (81 combinations), before and after:*
- Both gate sections are identical, apart from the withheld class and the button's tone. Forms, fields, hidden values, buttons, links, headings and their order are identical.
- The page makes the same identity reads, the same number of times. No name, address or provider subject appears in the page's content.
- The done tone appears only on a valid approval. The filled button appears only for a founder with a recent sign-in.
- An operator and a reviewer see "Only a founder can approve launch gates.", and no sign-in line or form.
- At exactly 10 minutes the sign-in counts as recent; one millisecond later it does not.
- The unknown state shows no time, and never says that the sign-in is or was recent.

*Unchanged behaviour:*
- The existing unit tests for `approveGate` and `verifyGate` pass unedited: a stale sign-in, a wrong key, an altered record, and an approver who is not or is no longer a founder are refused.
- All 46 existing rehearsal checks pass with the same names.
- E2E passes on both stores, with the same 83 checks as the last recorded runs (decision 62; `e2e.mjs` has not changed since). Gates is still 404 in the local demo, for every role.
- The census matches the baseline exactly on both stores. It records Gates only as a 404, so it proves that nothing else changed, not that Gates is right.
- The public site has no shared file in this change, so the scope diff is its evidence. The rehearsal's check that `/pilot` stays closed also passes.

*Verification, at the exact head SHA:*
- The scope diff shows the one file and no others.
- Boundary enforcement passes, and the boundary and census self-tests pass (132 of 132). Two of them search this page's source for `{fresh ? "Approve" : "Sign in again, then approve"}` and `minLength={8}`, so each must still occur there exactly once.
- The required checks pass on Linux. Any Windows unit-test failure is explained against the base. Lint reports no new warning.
- **There is no axe evidence for Gates, before or after,** and the PR says so: E2E runs axe in the local demo, where Gates is 404. Nothing is reported as an accessibility result, a real sign-in, staging acceptance or a completed manual task.
- No image, manifest or results file is committed.

**The exception.** It names the one branch and the one structural file, with no protected path and no wildcard, and leaves the existing exceptions unchanged. The checker reads exceptions from the merge base, so it has no effect until it is on `main`. For a file in `structural`, the checker suppresses **every** finding, including a changed permission check, data read or action. It would not catch an approver's name added here.

**Independent scope checklist.** The reviewers therefore compare `gates/page.tsx` with its merge base themselves, and confirm each point:
1. The only import change is `APPROVAL_FRESHNESS_MS`, added to the existing import from `gates.ts`.
2. There is no new or changed read: no `findOperator`, `listOperators`, `operatorDirectory`, `checkRecovery` or store call is added.
3. "Approved by" still shows `check.approval.operatorId.slice(-6)`.
4. The sign-in line has the three texts above. The expiry is computed only from `actor.authTime` and `APPROVAL_FRESHNESS_MS`, and the choice between the texts uses only `actor.authTime` and the existing `fresh`.
5. The button's `tone` depends only on `fresh`. Its words are unchanged.
6. The only other changes are `className` on the sign-in line and the three withheld reasons.
7. The runtime guard, session check, gate reads, `REASON`, the conditions that show each control, the form, action binding, hidden fields, validation and links are byte-identical.

**Deferred: the approver's name (the third part of R8)**

*Not part of decision 64.* It needs its own decision number, exact text, exception and founder authorization. "Yes" to this entry is not that authorization.

*Why it is deferred.* Six characters do not tell a person who approved, so the finding stands. But showing a name is a disclosure, not only presentation:
- It needs a new identity read, because `verifyGate` returns no name.
- Gates is outside recovery isolation, so it would show a person's name from a copy that has not been checked against the protective log.
- Closing that gap is not a presentation change. `checkRecovery`, and `recovered` and `requirePage`, which call it, can store a recovery lock and write an audit event. A page must not do that just to choose a label.

*No existing read-only check gives the same assurance (read at `be0de1d`).* Every caller that asks whether recovery is verified uses `checkRecovery`. The stored lock (`settings().recoveryLock`) can be read without writing, but it misses a restored copy not yet detected and a log that cannot be reached. The other reads it uses (the head, the fence and the log) are separate; combining them on this page would duplicate the safety rule. A read-only form of the check would be a change to protected recovery code, with its own review.

*The alternative, if the founder wants it.* A later decision could show "Approved by {name} on {time}" for a valid approval. The founder would have to authorize these disclosures explicitly:
- **to every active, signed-in operator, whatever their role,** since Gates is shown to all of them. While the console is open and recovery is verified, Health already shows them every operator's name and address;
- **while the console is closed but a public-form approval is still valid,** when Health is not available and Gates is. This cannot happen while the notice is a draft;
- **from an unverified recovery copy,** while every other private page is withheld. The approver's standing may itself be out of date there.

*Conditions for that proposal:*
- One `findOperator` call for each valid approval, and none for an invalid one. Not `operatorDirectory()`, which the preflight suggested: it reads every operator's record, with addresses and provider subjects, to show one name.
- **The second read can disagree with the first.** The operator may be deactivated, demoted or rebound between `verifyGate` and the lookup. The name is shown only if the returned record has the signed approval's operator id, is active, is a founder, and has the signed approval's provider subject. If any of these fails, the read fails, or the name is blank, today's six characters are shown.
- **The lookup never changes the gate's status.** `verifyGate` alone decides whether the row is valid, and which controls appear. A mismatch changes the label only.
- The name is what the operator record says now, not part of the signed approval, and two people could share one. The signed id remains the record.

**Known limits, left unchanged**
- On a page left open past the limit, the button stays filled and still says "Approve". The time shown has passed, and submitting leads to sign-in, not to an approval.
- After signing in again, the founder must return to Gates if the console is open, because sign-in then lands on Now, and must tick the statement again. Nothing is approved by signing in.
- If the provider sends no sign-in time again, the state stays unknown and approval stays refused.
- "Fresh enough to approve" also appears when there is nothing to approve, as today. It describes the sign-in's age only. Submitting can still be refused for another reason.
- While recovery is locked, Gates still shows each gate's status, and six characters of an id, from the unverified copy, as today.
- The page's introduction still says "a founder who has just signed in with their second factor". That is the rule the pool enforces; this change does not test it.
- Health's "Launch gates" section still shows the approver's full id and says that gates are recorded with the gate script. Both are outside this decision.

**Manual task 7** (approve a launch gate, with a real Cognito sign-in and second factor) remains a separately authorized staging task. This change neither performs it nor prepares staging for it. The rest of R8, R6, R7, R9, R10, R11 and every other finding stay separate. Gate G4 stays closed.

## 2026-12-27 — Milestone 3.0 Phase 4: say what a waiting lift is, and what confirming it does, on Health (R9), proposed

**Verdict. Proposed; pending founder acceptance.** The founder approved preparing this draft on December 27, 2026 at 01:23 (Houston time), and nothing more. Nothing is implemented. **Three separate steps come first:** the founder accepts this draft at its exact head; its merge into `main` is authorized; the implementation is then authorized separately. R9 is in the PR 4.6 review (`docs/design/phase-4/pr-4-6/semantic-review.md` §4.1, §6) and the Gate G4 preflight (`docs/design/phase-4/pr-4-7/g4-preflight.md` §3.3). Where the preflight's proposal differs from this entry, this entry's is the one proposed.

**This closes only part of R9.** The preflight asked for whose opt-out it is, its scope, and when it was recorded. This entry shows the scope, basis and date. It does not show whose it is, or who recorded it: both are deferred, with reasons below.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 65 | **On Health, give each suppression waiting for a lift confirmation its own enclosure, with its state, scope, basis, date and exact id, and say before the button what confirming does and does not do (R9, in part).** Only data the page already reads is used. The wording, scope and acceptance criteria follow this table. Implementation only on the branch `phase-4/r9-lift-context`, under the exception for decision 65 in `scripts/test/flight-deck-boundary.exceptions.json` | **Proposed: pending founder acceptance** | A founder now sees only an opaque id and "Confirm lift again", repeated for each row. The scope, basis and date are lower on the same page, but nothing there carries the id. Confirming reduces protection, so its meaning belongs before the button | Text and grouping only. Every control, its binding and its authorization stay as they are. Does not authorize a name, a recorder, R6, R7, R10, R11 or any other finding, staging, real data, settings, deployment or Gate G4. The implementation PR is separate, and its merge requires the founder's review of its exact head.<br><br>**For the founder to decide:** (1) whether the button may stay on a row that is already lifted or has no record, as today, with text that says so; (2) whether evidence from a script outside the repository is enough, or a committed test is wanted (see "Evidence") |

**What the source establishes (read at `beba5f6`)**

- **What a row is.** An open task whose key is `lift-confirm:` and a suppression id. Recovery or a ledger replay opens it on finding a recorded lift for a suppression that is still in force in this database. It is not a request from anyone. The recorded lift may never have taken effect, because the log is written before the database commits.
- **Id to row is exact.** The id is the suppression's primary key, so it matches one record or none. Task keys are unique, so a suppression has at most one such task. Health already loads every suppression, lifted or not, and shows its scope, basis and date to all three roles.
- **`effectiveAt` is when this suppression took effect.** Replay keeps the original time. It is not the date of the lift, the recovery or any request.
- **The date does not show a later opt-out.** If the person opts out again with the same scope while the suppression is in force, no record or log event is added, and the lift still waits.
- **`basis` is the stored reason for the suppression,** not for the lift: `unsubscribe`, `withdrawal`, `founder-hold`, `bounce` or `complaint`. A founder's hold and a bounce are not requests by the person.
- **What confirming does.** For a suppression in force, `confirmLiftAction` lifts that one, which writes a new protective event, and closes its task. It restores no permission and changes no stage, case, approval or other suppression.
- **A row can outlive its reason.** "Lift (only if they asked)" in the lower panel lifts the suppression but leaves the task open. Confirming then changes no suppression, writes no protective event and only closes the task.
- **A missing record** is not produced by any action found. Confirming one is refused ("That record no longer exists.") and nothing changes.
- The tasks and the suppressions are two reads, a moment apart. The text describes the second one. The action reads again on submit.

**Proposed wording and form (decision 65)**

*1. Above the rows, once,* in place of "Lifted opt-outs back in force after a recovery (a founder must confirm each lift again, only if the person asked):". The same for every role:

> When recovery finds a recorded lift for a suppression that is still in force, it leaves that suppression in place and opens a reminder for a founder. A row here is not evidence that anyone has asked again, and it does not show whose suppression it is.
>
> A founder confirms a lift only with reliable, still-available evidence of the exact suppression and the person's request to lift it, and no later opt-out or instruction to keep protection in place. A later opt-out may not change the date shown. Do not recover erased information to make this decision. If anything is uncertain, leave the suppression in force.

*2. Each row,* in its own enclosure (the existing `fd-attest`, now around each decision instead of around the list), in this order: the state line, the exact id, the consequence (the existing `fd-consequence`), then the control.

| Record for that exact id | State line | Consequence |
| --- | --- | --- |
| In force | "{n} of {total}: in force · scope {scope} · basis {basis} · took effect {time}" | "Confirming lifts this suppression only, and records a new protective event. It does not authorize contact: any other suppression still applies, and so does every other check." |
| Already lifted | "{n} of {total}: already lifted {time} · scope {scope} · basis {basis} · took effect {time}" | "Confirming changes no suppression. It only closes this reminder." |
| None | "{n} of {total}: no suppression record found" | "Its state, scope, basis and date cannot be shown. Do not confirm it." |

- Scope and basis are the stored codes, as in the lower panel, so the two can be compared. Times use the page's existing `when` format, to the minute.
- **Two rows can read the same** apart from their number and id. The page does not guess between them, and the text says to leave a suppression in force when unsure.
- Each enclosure is a `role="group"` named by its state line, so two identical buttons can be told apart by their group.
- **The control is unchanged:** the same form, hidden id and words, "Confirm lift again", for the same viewers. An operator and a reviewer see the same rows without it, as today.
- No badge, tone, glyph or stylesheet is added.

**Deferred: whose it is, and who recorded it**

*Not part of decision 65.* Either would need its own decision, exact text, exception and founder authorization.

*A current relationship's name.* The preflight suggested it, "only if one exists and has not been erased". The page could look it up inside a read it already makes, and every role can already open relationships. It is still not proposed:
- **It can name the wrong record.** A relationship matches a suppression only by its present address key. After an erasure, a new record with the same address matches the old suppression. After an address change, the right person does not match.
- **It would join what the console keeps apart.** Suppressions are kept as keyed hashes so that they survive an erasure without the person. A name beside one links them again.
- **Its absence would mislead.** "No current relationship record" could mean an erasure, an address change or a missing record. It must not be read as proof of erasure.

*Who recorded it.* Not reliable: after a ledger replay, a restored suppression carries the id of the person who ran the replay, not of the one who recorded the opt-out. Neither person is the one who asked. When the lift was recorded, and by whom, is in the protective log, which this page does not read for it.

*Also not shown:* an address, any part of the keyed hash beside a waiting row, an erased id, or any statement that a person was or was not erased.

**Scope (decision 65): exactly one implementation file**

| File | Boundary | Change |
| --- | --- | --- |
| `src/app/flight-deck/health/page.tsx` | Mixed; exception `structural` | The block that lists waiting lifts, as above |

**The implementation must not modify:**
- the two store reads, their order, or anything else the page reads;
- which controls appear, for whom, their action, hidden fields or words;
- `confirmLiftAction`, `liftSuppressionAction`, the suppression rules, recovery, replay, the ledger, tasks, roles or any check;
- the lower "Suppressed recipients" panel, or any other section of Health;
- `messages.ts`, the alert in `worker.ts`, shared components, any stylesheet, any other page or the public site;
- E2E, the census, the rehearsal and its capture tool, the boundary checker or any test;
- `docs/flight-deck/manual-tests.md`, workflows, dependencies, committed evidence, outbound behaviour, deployment, staging or settings.

**Evidence**

- **The original.** PR 4.6 captured this state as `health.pending-lift.founder`: a copy of the store, a later lift, the older copy put back, then a founder's verification. Two of its images are committed in `docs/design/phase-4/pr-4-6/`. Its script was kept outside the repository and is not on the machine used for this draft, so the state was made again with a new script.
- **The R12 capture does not show this state.** Its `health` images have no waiting lift. This entry does not extend R12.
- **What was run for this draft,** in a throwaway copy of `beba5f6`, on the local demo's file store with synthetic data. A person opted out of outreach; a copy was taken; both suppressions were lifted and the other person erased; the copy was put back; a founder verified. Both suppressions were in force, with two waiting rows, before anything was confirmed. All 19 checks passed. They cover today's page and a prototype of this design, with two rows, one row, an already lifted row, a missing record and all three roles. Only the missing record needed the disposable store file to be edited. The prototype used the earlier draft wording; the refined instructions above still need to be rendered and tested at the implementation head.
- Five in-memory checks of the unmodified domain code also passed. They show the recorder and relationship problems above, and the risks under "Known limits".
- **This is not the implementation, a production build, PostgreSQL or a manual test.** It replaces no criterion below. Bases other than `withdrawal`, and two rows that read the same, were not rendered.
- **Not proposed: a committed test.** Its smallest scope is one new protected file, `scripts/test/flight-deck-lift-context.test.mjs`, run by hand and named in an exception's `paths`. Running it in CI would also change `package.json` or the workflow.

**Acceptance criteria for the R9 PR**

*In the local demo, before and after, on one disposable synthetic store (file store):*
- The state is made as above, by ordinary demo actions. Before any confirmation, both suppressions are in force in the store and both tasks are open. The operator cannot verify the recovery.
- Images of Health with **two waiting rows that differ in scope and date**, for a founder, in both themes at 1440 and 390 px; with **one row**; for an operator and a reviewer; and for the already lifted and missing states. The reviewers look at every image. Outside this block, nothing differs.
- One of the two people has been erased and the other has not. **Their rows differ only in the facts listed above,** and nothing in this block says or suggests which is which.
- Each row's scope, basis and time equal the stored record with that exact id.
- The forms, hidden ids, their order and the button's words are identical before and after. An operator and a reviewer have none.
- Confirming one row lifts that suppression only, writes one protective event and closes one task. The other stays in force, and the person still has no permission to be contacted.
- Confirming an already lifted row writes no protective event. Confirming a missing one is refused, and nothing changes.
- A repeated opt-out after the recovery leaves the row and its date as they were.
- axe reports no new violation, nothing overflows at 320 px, and each enclosure is a named group in the accessibility tree.

*Rendered HTML, from the real page, for the three roles:*
- every scope with every basis, in force and already lifted; a missing record; and two rows with the same scope, basis and minute;
- no name, address or part of a keyed hash in the block, and no mention of erasure;
- with no waiting lift, the page is identical before and after;
- the page makes the same reads, the same number of times.

*Unchanged behaviour:*
- The existing unit tests pass unedited, including those that show a lift is never replayed.
- E2E passes on both stores with the same 83 checks, and the census matches the baseline exactly on both. Neither contains a waiting lift, so they prove only that nothing else changed.
- The rehearsal's 46 existing checks pass with the same names, with `REHEARSAL_OUT` outside the repository.

*Verification, at the exact head SHA:*
- The scope diff shows the one file and no others.
- Boundary enforcement passes, and the boundary and census self-tests pass (132 of 132).
- The required checks pass on Linux. Any Windows unit-test failure is explained against the base. Lint reports no new warning.
- No image, script or results file is committed.

**Manual task 6** ("Any lift-confirmation rows are understandable") **is a separate task for a person, and is not performed by this change.** Images, rendered HTML, axe and the accessibility tree are not a screen-reader result. When it is run, with two waiting rows, the tester should be able to say, without help:
- what is in force now, and which row each button belongs to;
- what confirming does, and that it does not permit contact;
- that a row does not mean anyone asked again;
- what to do if they cannot identify the exact suppression and current request without recovering erased information, or if a later opt-out or instruction to keep protection in place is uncertain.

**The exception.** It names the one branch and the one structural file, with no protected path and no wildcard, and leaves the existing exceptions unchanged. Without it, the checker rejects the prototype. The checker reads exceptions from the merge base, so it has no effect until it is on `main`. For a file in `structural`, the checker suppresses **every** finding, including a changed permission check, data read or action anywhere in Health.

**Independent scope checklist.** The reviewers therefore compare `health/page.tsx` with its merge base themselves, and confirm each point:
1. No import is added, removed or changed.
2. No read is added or changed. `pendingLifts` and the block that builds `d` are byte-identical.
3. Each row finds its record in `d.suppressions` by exact id only. Nothing is matched by address key, scope, basis or date.
4. From that record, only `liftedAt`, `scope`, `basis` and `effectiveAt` are used. `emailKey`, `createdBy`, relationships and erasures are not.
5. The confirm form is unchanged: `can(actor, "settings")`, `confirmLiftAction`, `returnTo`, `suppressionId` and "Confirm lift again". No state hides, disables or adds a control.
6. The texts are exactly those above, for every role.
7. Everything outside the `pendingLifts.length` block is byte-identical, including the lower panel.

**Known limits, left unchanged**
- **The page may not be enough to decide.** If reliable, still-available evidence does not identify the request and exact suppression, the founder should leave the suppression in force and the row open. That is the intended outcome.
- **Confirming can remove the only protection.** If a person is erased with "Keep an opt-out record" while their all-contact suppression waits here, that same suppression is the record kept, and confirming its lift ends it. The page cannot detect this. The text requires evidence that no later instruction to retain protection supersedes the lift, and explicitly forbids recovering erased information. This is guidance, not an enforced safeguard; the risk must remain open for a separate governance decision before G4.
- The button stays on already lifted and missing rows. Hiding it would change which controls appear, so it needs its own decision.
- After an already lifted row is confirmed, the notice still says "Lift confirmed and recorded in the protective log.", although nothing new was recorded.
- The alert at the top of Health, and the task on Now, still say that a lifted opt-out is back in force, even after it was lifted from the lower panel.
- The lower panel still shows no id, and its own "Lift (only if they asked)" button is unchanged.
- The rule that the person must have asked also applies to a founder's hold or a bounce, as today.

The rest of R9, R6, R7, R10, R11 and every other finding stay separate. Gate G4 stays closed.

## 2026-12-29 — Milestone 3.0 Phase 4: when a person is erased and their opt-out is kept, keep it as a record no earlier lift can end, proposed

**Verdict. Proposed; pending founder acceptance.** The founder approved preparing this draft on December 29, 2026 at 07:09 (Houston time), and nothing more. Nothing is implemented. **Three separate steps come first:** the founder accepts this draft at its exact head; its merge into `main` is authorized; the implementation is then authorized separately. The risk is recorded under "Known limits" in the entry for decision 65, which left it open for a separate decision before Gate G4.

**This closes one path, not every path.** It protects an opt-out kept during an erasure made after the change. It does not protect a repeated ordinary opt-out, or an erasure made before the change (see "Remaining hazards").

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 66 | **When a founder erases a person and keeps the opt-out, always create a new all-contact suppression with its own id, even if an equivalent one is already in force. Its protective event is written before the erasure's, and the database commits both changes together or neither.** The required behaviour, failure cases, scope and acceptance criteria follow this table. Implementation only on the branch `phase-4/retained-opt-out-safeguard`, under the exception for decision 66 in `scripts/test/flight-deck-boundary.exceptions.json` | **Proposed: pending founder acceptance** | Today the erasure reuses the suppression already in force. A lift of that suppression, including one that recovery left waiting from before the erasure, then ends the only protection the person has. A lift acts on one id, so a record with a new id is out of its reach | Does not change who may lift, erase or recover, what a lift does, any page or wording, the schema, or the log format. Does not authorize real data, settings, staging, deployment or Gate G4. The implementation PR is separate, and its merge requires the founder's review of its exact head.<br><br>**For the founder to decide:** (1) whether to accept that more erasures will share an exact time with a suppression (see "Privacy"); (2) whether to adopt the precondition for real data that follows "Remaining hazards", which includes a separate decision on repeated ordinary opt-outs |

**What the source establishes (read at `6b2d21f`)**

- **Erasure reuses.** With "Keep an opt-out record", `eraseProspectRecord` calls `applySuppression` with scope `all`. If an all-contact suppression is in force for that address key, `applySuppression` returns it and adds nothing. The log then receives the erasure event only.
- **The erasure event does not say whether an opt-out was kept,** or which one.
- **Both lift buttons use the same function.** "Confirm lift again" and "Lift (only if they asked)" each call `liftSuppression` with one suppression id. The first also closes the reminder. The second needs no reminder, so the flaw does not depend on a recovery.
- **Whether a suppression blocks contact is decided by address key, not id.** Any all-contact suppression in force for the key blocks everything. One surviving record is therefore enough.
- **Two records for one key are already allowed.** Neither store has a unique rule on the key or the scope.
- **The log already orders the two events.** `deriveProtective` lists new suppressions before erasures, and both are written before the commit. No change is needed there.
- **Recovery replays an erasure as "do not keep".** The kept opt-out returns only through its own event. Today, in the reuse case, there is no such event.
- **Ledger replay treats a recorded lift in two ways.** If the copy has that suppression in force, it stays in force and a reminder is opened. **If the copy has no such record, it is added as already lifted, with the lift time from the ledger, and no reminder is opened.** Recovery from the log differs: it adds the suppression in force, then asks a founder about the lift.

**What was reproduced for this draft**

In throwaway copies of `6b2d21f` outside the repository, with synthetic data, on the memory store, the local file store with its file log, and embedded PostgreSQL:

1. A person opted out of all contact; a copy was taken; the opt-out was lifted; the copy was put back and verified. The old suppression was in force again, with a reminder waiting.
2. The person was erased with the opt-out kept. No suppression was added, and only the erasure was logged.
3. The old suppression was lifted, once by each route. **No suppression was left.** The same address then submitted the form again: a reply was allowed and an acknowledgement was queued.
4. The order decided the result. A lift before the erasure left the person protected; a lift after it did not.

The same script was run against a two-line prototype of this design. The old lift, by either route and in either order, left the new record in force. Each run passed 58 of 58 cases, with different expected results for the two versions. Six of the 58 apply only to the prototype, and check nothing on the unmodified code. On the prototype, the 89 existing tests in four Flight Deck test files, the 28 existing PostgreSQL tests and the type check also passed, unedited.

**Not shown by this:** the server actions and pages in a browser, E2E, the census, the production rehearsal, a real S3 log or a provider's restore. The script called the functions that the two actions call. Two conditions were read in the source but not run: a ledger replay on a copy that has neither the old nor the retained record, and a failed first log write when no opt-out was in force. In the ledger case that was run, recovery had first put the old suppression back in force. The prototype is not the implementation and replaces no criterion below.

**Required behaviour (decision 66)**

1. An erasure that keeps the opt-out, for a person with an address, always adds one new suppression: a new id, scope `all`, basis `withdrawal`, in force from the time of the erasure. It does so whether or not other suppressions are in force.
2. Every existing suppression, and every waiting reminder, stays exactly as it is. None is lifted, closed, merged or relabelled.
3. The database commits the new suppression and the erasure together, or neither. **The log is not atomic in the same way:** its two events are separate durable writes, made one after the other before the commit, the suppression's first. If either write fails, the database commits nothing, but an event already written stays in the log.
4. Lifting any other suppression, by either route, before, during or after the erasure, leaves the new one in force.
5. Replay never creates a retained record of its own. It restores the one recorded, under its recorded id, once. Recovery from the log restores it in force. A ledger replay adds a missing record in the state the ledger gives: in force, or already lifted.
6. An erasure without "Keep an opt-out record" adds no suppression, as today.
7. Every other opt-out keeps today's behaviour, including reuse. This covers the relationship page, opt-out cases, stage changes, recovery and ledger replay.
8. **A later lift of the retained record needs its own evidence.** The founder needs reliable, still-available evidence that the person asked, after the erasure, for that exact record to be lifted. A reminder for an earlier record, an earlier request, a new form submission or a new relationship is not such evidence. If the exact record is uncertain, it stays in force. This is guidance, as in decision 65; the software does not check evidence.

*Expected form:* an optional last argument to `applySuppression` that skips the search for an existing record, passed only by `eraseProspectRecord`, and only when the opt-out is kept. The default is today's behaviour.

**Failure cases (decision 66)**

These rows were run on the prototype only with an earlier all-contact suppression involved, in most cases with its lift waiting. They are not evidence for a person with no earlier opt-out.

| What happens | Log | Database | After recovery |
| --- | --- | --- | --- |
| The first event cannot be written | Nothing new | Unchanged: the person is not erased, and **no opt-out is recorded** | Nothing to replay. An earlier suppression, if any, stays as it was. **If there was none, the person has no opt-out.** The founder must try again. If the write timed out but did arrive, the next row applies |
| The first event is written, the second is not | The new opt-out only | Unchanged, and locked as behind the log | The new opt-out is in force. **The person is not erased,** because no erasure was logged. Erasing again adds a second new record |
| A crash after both events, before the commit | Both | Unchanged, and locked | Both are applied under their logged ids |
| Another writer changes the person after both events are written (PostgreSQL) | Both | Rolled back, and locked | As above |
| Recovery stops between the two events | Both | The opt-out is in force, the person is still present, and the database is still locked | The next run applies the erasure |
| The erasure is submitted twice | One pair | One new record and one tombstone | The second submission is refused: "That record no longer exists." |
| The erasure and an old lift run at the same time | Either order | The new record is in force | The same |

In rows 2 to 4 the founder sees an error, and the notice may say that nothing was changed, although the log holds events that recovery will apply. That is how every protective action behaves today.

**A failed erasure is not a kept opt-out.** In row 1, contact is refused only while the log cannot be reached. Once it can, a person with no earlier suppression may be contacted, as before the attempt. The founder must treat the erasure and the opt-out as not done, and try again until both succeed. In rows 2 to 5, contact is refused while the database is behind the log, and the new opt-out is in force after recovery.

**Privacy (decision 66)**

- No new field, link, address or hash value is stored. The new record repeats the keyed hash that the earlier one already holds. The erasure and the suppression do not name each other.
- **They do share an exact time, and are next to each other in the log.** Someone who can read the database or the log could infer that they belong together, and so connect an erased relationship's opaque id to a keyed hash. This already happens for every kept erasure when no all-contact suppression is in force. It would now also happen when one is. Writing both in one transaction makes this unavoidable. An ordinary opt-out already leaves a similar trace: its audit entry names the relationship at the same time as the suppression.
- If the founder does not accept this, decision 66 should not be implemented in this form.
- A person may now have two or more suppression records after an erasure. How long each is kept remains a question for counsel (`docs/flight-deck/privacy-launch-gates.md` §3).

**Alternatives considered**

- *Close the waiting reminder at erasure.* Not enough: the lower button still ends the old record, and an older copy brings the reminder back.
- *Refuse a lift if an erasure came later.* Without a link, the software cannot tell whose erasure it was. It would block every lift, or need the link this decision avoids.
- *Mark the kept record.* This needs a schema and log change, and records that the person was erased.
- *Add a new record for every opt-out.* This would also fix the repeated opt-out below, but it changes ordinary opt-outs. It needs its own decision.

**Scope (decision 66): exactly four implementation files**

| File | Boundary | Change |
| --- | --- | --- |
| `src/lib/flightDeck/permissions.ts` | Protected; exception `paths` | The optional argument to `applySuppression` |
| `src/lib/flightDeck/prospects.ts` | Protected; exception `paths` | The one call in `eraseProspectRecord` |
| `src/lib/flightDeck/protective.test.ts` | Protected; exception `paths` | New tests for the memory and file stores; existing tests unedited |
| `src/lib/flightDeck/postgres/recovery.test.ts` | Protected; exception `paths` | New tests for PostgreSQL; existing tests unedited |

CI already runs both test files.

**The implementation must not modify:**
- `liftSuppression`, `contactEligibility`, `activeSuppressions`, the scope rules, or who may lift, erase, recover or replay;
- `recovery.ts`, `ledger.ts`, `protective.ts`, either store, migrations, types or schemas;
- server actions, any page, message or stylesheet, including the R9 text (decision 65), the lower panel and the public site;
- E2E, the census, the rehearsal, the boundary checker or any other test;
- workflows, dependencies, documents, committed evidence, deployment, staging, data or settings.

**Acceptance criteria for the implementation PR**

*Tests, on the memory store, the file store with its file log, and PostgreSQL:*
- **The flaw.** The sequence under "What was reproduced" is run with each lift. The new record stays in force, the same address stays blocked, and no acknowledgement is queued. The test fails on the base.
- **Events.** A kept erasure with an equivalent suppression in force logs exactly two events, the opt-out first, with a new id. The field names of both events are unchanged. The chain verifies.
- **Restore.** From a copy older than everything, the person is not brought back, the old suppression waits for confirmation, and the retained one is in force. A second recovery changes nothing. The old lift can still be confirmed, and leaves the retained record in force.
- **Failures.** Every row of the table above, with the state before and after recovery. The conflicting writer is tested on PostgreSQL.
- **First write fails, no earlier opt-out.** The founder's request fails with an error. The person is still present, with no suppression, no erasure and no new event. Once the log can be reached, they are not treated as opted out. A second attempt erases them and leaves one retained record.
- **Concurrency.** Several submissions of one erasure give one record and one tombstone. An erasure and an old lift at the same time leave the new record in force, whichever is first.
- **Ledger, old record in force in the copy.** The copy has no log. The ledger shows the old suppression as lifted and the retained one in force. Replaying it twice restores the retained record once, adds no other suppression, and leaves the old lift waiting.
- **Ledger, neither record in the copy.** Again with no log, and the same ledger replayed twice: the old suppression is added as already lifted, with its recorded time and no reminder. The retained record is added once, **in force**. The person is erased, and the same address is still blocked.
- **Same address again.** A new relationship with that address is still blocked. A second kept erasure adds another record. Each record needs its own lift.
- **Its own lift.** Lifting the retained record works, by its id only. After recovery from the log, that lift waits for confirmation, under that id.
- **No change elsewhere.** An erasure without keeping adds no suppression. An operator and a reviewer are refused. A repeated ordinary opt-out still adds nothing: this test records the remaining hazard and does not approve it.

*In the local demo, on the file store and on PostgreSQL, by ordinary actions in a browser:*
- The flaw is shown on the base and the protection on the implementation, once with "Confirm lift again" and once with the lower button. The scripts and results stay outside the repository.

*Unchanged behaviour, and verification at the exact head SHA:*
- All existing unit and PostgreSQL tests pass, unedited.
- E2E passes on both stores with the same 83 checks, and the census matches the baseline exactly on both.
- The rehearsal's 46 checks pass with the same names, with `REHEARSAL_OUT` outside the repository.
- The scope diff shows the four files and no others. Boundary enforcement passes, and the boundary and census self-tests pass (132 of 132).
- The required checks pass on Linux. Any Windows unit-test failure is explained against the base. Lint reports no new warning.

**The exception.** It names the one branch and the four paths, with no wildcard and no structural exception, and leaves the existing exceptions unchanged. All four files are protected, so the checker rejects the change without it. The checker reads exceptions from the merge base, so it has no effect until it is on `main`.

**Remaining hazards, not fixed by decision 66**

- **A repeated ordinary opt-out is still lost.** If a person opts out again while an old suppression waits for a lift, no record or event is added. Confirming the old lift then ends their protection. This was reproduced on all three stores, before and after the prototype. It also applies to a retained record if its own lift is waiting. **It needs its own decision before any real data or G4.** Until then the text from decision 65 is the only safeguard.
- **Erasures made before the change stay exposed.** Their logs, copies and ledgers do not show which suppression was the one kept, and the audit entry does not name it. They cannot be classified or repaired by software, and replaying them under the new code does not add a record.
- **A ledger alone can restore an older erasure with no protection.** If the reused suppression was later lifted, and the copy has no record of it, ledger replay adds it as already lifted. No reminder is opened, and unless another suppression exists, nothing is in force. If the ledger shows it in force, it returns in force, but a lift can still end it. Decision 66 does not change `ledger.ts` and fixes neither case.
- **The lower panel does not show ids.** The old and retained records can look the same there, down to the day. The retained record is safe from a lift of the old id, but not from a founder who presses the wrong row's button. When unsure, lift neither.
- **Only the current address is kept.** If the address was changed before the erasure, the earlier address still depends on its earlier suppression. If the relationship has no address, nothing is kept, although the audit entry says "suppression-kept".
- **The ledger alone can miss it.** If the log is lost, a retained record made after the last ledger export must be entered again by hand, as for any opt-out today.
- **The basis is always `withdrawal`,** as today, even where the earlier suppression was a founder's hold or a complaint. The earlier record keeps its own basis.
- **A clock that is behind can add an extra record.** If recovery runs on a machine whose clock is earlier than a logged opt-out, replay adds one more suppression that is not in the log. This happens today, for any opt-out. It adds protection, but the extra record needs its own lift.
- The "active" count on Health counts records, not people, so it rises by one for each kept erasure.

**Precondition for real data and Gate G4 (decision 66)**

The intended workflow is synthetic-only until G4. That is a rule for our work, not proof of what any external system holds: none was inspected for this draft. **All of the following come before any real data is entered and before G4:**

1. Decision 66 is implemented, merged and running in the environment that will hold real data.
2. The separate decision on repeated ordinary opt-outs is made, and whatever it requires is in place.
3. **After both,** a new real database and a new durable log are created, and both are verified to be empty before first use.
4. No older snapshot, ledger, log or other data is imported into them, and the application is not rolled back to code from before steps 1 and 2. Running older code brings the flaw back for erasures made while it runs.

An exception to step 4 needs its own governance decision first, and that decision must fail closed: every all-contact suppression from older code is treated as possibly the only one kept, and is not lifted because of a reminder. This entry authorizes none of these steps, and no inspection, provisioning, data or settings change.

Decision 65 and every other finding stay as they are. Gate G4 stays closed.

## 2026-12-30 — Milestone 3.0 Phase 4: when a person opts out again, keep that opt-out as a record no earlier lift can end, proposed

**Verdict. Proposed; pending founder acceptance.** The founder approved preparing this draft on December 30, 2026 at 14:04 (Houston time), and nothing more. Nothing is implemented. **Three separate steps come first:** the founder accepts this draft at its exact head; its merge into `main` is authorized; the implementation is then authorized separately. The risk is the first one under "Remaining hazards" in the entry for decision 66, which requires this decision before any real data or Gate G4.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 67 | **Every time a founder or operator records an opt-out, add a new suppression with its own id and its own protective event, even if one with the same scope is already in force.** This covers the relationship page, an opt-out case, and a stage change to Withdrawn or Suppressed. Recovery and ledger replay stay as they are. The required behaviour, failure cases, scope and acceptance criteria follow this table. Implementation only on the branch `phase-4/repeated-opt-out-safeguard`, under the exception for decision 67 in `scripts/test/flight-deck-boundary.exceptions.json` | **Proposed: pending founder acceptance** | Today a second opt-out reuses the suppression already in force, and neither a record nor a log event is added. Lifting the old one then ends the new decision too. A lift acts on one id, so a record with a new id is out of its reach | Once implemented, replaces point 7 of decision 66 for these actions only; the rest of decision 66 stands. Does not change who may record, lift, erase or recover, what a lift does, any page or wording, the schema, or the log format. Does not authorize real data, settings, staging, deployment or Gate G4. The implementation PR is separate, and its merge requires the founder's review of its exact head.<br><br>**For the founder to decide:** the four questions that follow this table. **To note with them:** two limits on lifting, on holds and on records that look the same |

**For the founder to decide (decision 67)**

1. **Does a hold also get its own record?** A stage change to "Suppressed" is TIRO's own decision, not the person's. *Recommended: yes.* It uses the same code, and today a hold is lost in the same way.
2. **Is it acceptable that submitting one form twice adds two records, each needing its own lift?** The software cannot tell a repeated click from a second decision. *Recommended: yes.* The error is on the side of protection. Avoiding it needs a new hidden field and stored data (see "Alternatives").
3. **May one request from the person support lifting several records?** *Recommended: yes,* under the conditions in point 7 of "Required behaviour". This is about the person's own opt-outs; for a hold, see below. The alternative is one request per record.
4. **Is it acceptable that the log will show that the same address opted out again, and when?** See "Privacy". If not, decision 67 should not be implemented in this form.

**To note with these questions: two limits on lifting**

- **A person's request does not by itself end a hold.** A hold is TIRO's decision and is not evidence of what the person wants, and a later request from the person does not automatically override it. Before lifting one, the founder must establish that the reason for the hold is resolved, **and** have a later request or other evidence that fits every exact id and scope to be lifted. The software records no reason for a hold and checks none of this. If a separate policy for lifting holds is needed, holds stay in force until that decision is made.
- **Two records that look the same are never guessed between.** The lower panel on Health shows no id. If the founder cannot tell which exact record a row is, neither is lifted. If this is still so before real data is used, a separate decision on that page must come first.

This entry changes no code, page or authority for either point.

**What records an opt-out (read at `500cf20`)**

| Action | Scope and basis | If that scope is already in force: today | Proposed |
| --- | --- | --- | --- |
| Relationship page, "Record opt-out". Not shown once the stage is Withdrawn or Suppressed | All contact or outreach (`withdrawal`); updates only (`unsubscribe`) | Reused | Own record |
| Opening an opt-out case. Available at every stage, so it is the way to record a repeat after an all-contact opt-out | The same three | Reused | Own record |
| Stage change to Withdrawn | All, `withdrawal` | Reused | Own record |
| Stage change to Suppressed (a hold) | All, `founder-hold` | Reused | Own record (question 1) |
| Erasure with "Keep an opt-out record" | All, `withdrawal` | Own record (decision 66) | Unchanged |
| Recovery from the log, and ledger replay | As recorded | Restore the recorded id, then reuse it to stop drafts and jobs | Unchanged: they must not add records |

- The first four all go through one function, `withdraw`, and one call in it. Through the console, a founder or an operator can use them; a reviewer cannot.
- **The change applies to every authorized call of `withdraw`, whoever makes it.** The `system` role also has `manage-suppression`, and two existing tests call `withdraw` as `SYSTEM`. No automatic production code does so today. If future code did, each call would add its own record. **This entry does not authorize such a caller,** and changes no role's capabilities.
- **Nothing automatic records an opt-out.** No code moves a stage to Withdrawn or Suppressed by itself. `bounce` and `complaint` exist only as names for a basis: no code creates such a suppression. A complaint or deletion case holds outreach while it is open and adds no suppression.
- **The public form records no opt-out and no request to lift one.** Someone who writes again after opting out gets a review task, as today.
- Two opt-outs with different scopes already make two records. Only the same scope is reused.

**What was reproduced for this draft**

In throwaway copies of `500cf20` outside the repository, with synthetic data, on the memory store, the local file store with its file log, and embedded PostgreSQL. Each of the first four actions was run, for every scope it offers, with both lift buttons on Health. On the unmodified code:

1. **The repeat is lost.** An old opt-out was in force with its lift waiting after a recovery. The person opted out again: no record and no event. Either button then left nothing in force.
2. **No reminder is needed.** With no recovery at all, a lift made on a request older than the repeat ended both.
3. **A hold can swallow the person's own opt-out.** A hold was set, then the person opted out. Only the hold was on record, and lifting it left nothing.
4. **A record kept under decision 66 is exposed too.** Its own lift was waiting, a new relationship with that address opted out, and the old lift left nothing.
5. **It crosses relationships.** One person's address was changed, and a second relationship then used the old address and opted out. A lift meant for the first removed the second's opt-out.
6. **A restore loses it without a trace.** The repeat was made after a backup. With the backup back, nothing showed that a decision was missing. After the old lift, the person wrote again and one message was handed to the test provider.

**How much this allows depends on the scope.** After an outreach opt-out, follow-ups became allowed at once. After an all-contact one, the relationship's Withdrawn stage still blocked contact. Contact became possible after a restore from before the repeat, or after an erasure without "Keep" when the address wrote again. For updates only, contact stayed blocked for lack of permission.

The same script was run against a one-line prototype of this design. The repeat stayed in force in every case above, and no message went out. Unmodified code and prototype each passed 103 of 103 cases, with different expected results.

On the prototype, the existing tests in four Flight Deck test files and both PostgreSQL files passed, unedited, **except the tests named "REMAINING HAZARD"**. Those assert today's flaw, and fail once on each store.

**Not shown by this:** the server actions and pages in a browser, E2E, the census, the production rehearsal, a real S3 log or a provider's restore. The script called the functions that the actions call. **An event that arrives although its write is reported as failed was not run for a repeated opt-out;** that row of the failure table is read from the source, and from decision 66's tests of the same case for an erasure. A failed write with no earlier opt-out was not run in this script either; an existing test covers it. The prototype is not the implementation and replaces no criterion below.

**Required behaviour (decision 67)**

1. Each of the first four actions, for a person with an address, adds one new suppression: a new id, the scope and basis of that action, in force from that moment. It does so whether or not others are in force.
2. Its protective event is written before the commit. The database commits the suppression and the rest of the action together, or neither.
3. Every existing suppression, and every waiting reminder, stays exactly as it is. None is lifted, closed, merged or relabelled.
4. Lifting any other suppression, by either button, before, during or after the opt-out, or after a restore, leaves the new one in force for its own scope.
5. Replay restores the recorded id, once, and creates no record of its own.
6. Decision 66 is unchanged: a kept erasure always adds its own record, and a lift ends only the exact id it names.
7. **Lifting needs evidence for each record.** Only a founder can lift, one exact id at a time, as today. For the person's own opt-outs, the request must be later than that record and cover its scope. One request may support several lifts if it is later than all of them and covers each scope. **A request made before the latest opt-out supports no lift.** A reminder, a new form submission, a new relationship or a lift of another record is never evidence. If the exact record or the order of events is uncertain, it stays in force. This is guidance; the software does not check evidence.
8. **Lifting a hold needs more.** Both conditions under "two limits on lifting" must be met. This too is guidance.

*Expected form:* `withdraw` passes the option that decision 66 added to `applySuppression` (`separateRecord`). The default stays as it is, because replay depends on it.

**Failure cases (decision 67)**

| What happens | Log | Database | After recovery, or next |
| --- | --- | --- | --- |
| The event cannot be written | Nothing new | Unchanged: no suppression, case, stage, permission or task change | The opt-out is **not recorded**. Try again until it succeeds. What protects the person meanwhile is described below |
| The event is written, but the write is reported as failed (for example, it timed out) | The new opt-out | Rolled back, and locked as behind the log | Recovery adds that exact record, once, under its logged id. Trying again after recovery adds another, independent record. The founder sees an error, although the log holds the opt-out |
| A crash after the event, before the commit | The new opt-out | Unchanged, and locked as behind the log | The new opt-out is in force. **The case, the stage and the permission change are not brought back:** the log does not hold them. Recording it again adds another record |
| Another writer changes the person after the event is written (PostgreSQL) | The new opt-out | Rolled back, and locked | As for a crash |
| The same form is submitted several times | One event each | One record each; an opt-out case also opens each time, as today. A repeated stage change is refused | Each is in force and needs its own lift |
| The opt-out and an old lift run at the same time | Either order | The new record is in force | The same |
| A backup from before the opt-out is restored | Holds it | Locked until recovery | In force under its logged id |
| Recovery stops partway | Holds it | Still locked | The next run finishes, and adds nothing twice |
| Only a ledger is left | None | In force, if the ledger was made after the opt-out | **If the ledger is older, the opt-out is missing** and must be entered again by hand, as today |

**A failed first opt-out is not an opt-out.** In row 1, what protects the person depends on what was already in force:
- *No earlier suppression:* the person is **not opted out**. Once the log can be reached, they may be contacted as before. This is so today for any first opt-out.
- *An earlier suppression:* it still blocks its own scope, and only that. The new decision is not recorded, so lifting the earlier one would leave nothing for it.

In both cases the founder must treat the opt-out as not done, and try again until it succeeds.

Rows 1 to 4 are new for a repeat. Today it writes no event, so it cannot fail in this way, and it is not protected either. While the log cannot be reached, the console already refuses to record anything.

**Privacy (decision 67)**

- No new field, link, address or hash value is stored. The new record repeats the keyed hash that the earlier one holds.
- **The log and the ledger will show that one keyed hash opted out more than once, and when.** Today only the database shows it, in the audit trail and in cases, by relationship id.
- As with any opt-out today, the record and an audit entry naming the relationship share an exact time.
- Records grow with each opt-out recorded, not with each visit or page view. In the test, a record was about 350 bytes and its event about 500. Nothing removes them: how long each is kept remains a question for counsel (`docs/flight-deck/privacy-launch-gates.md` §3).

**Alternatives considered**

The first three were run on all three stores.

| Alternative | Result |
| --- | --- |
| Add a record only when a lift reminder is waiting | Not enough. Without a reminder, a lift on an older request still ends both, and a hold still swallows the person's opt-out |
| Reuse the old record and close its reminder | Not enough. Both buttons can still end the old record |
| Make a separate record the default for every caller | Unsafe. Replay then adds records that are not in the log: four for two logged opt-outs |
| Treat a repeat within a short time as the same click | Not run. It guesses at intent from a clock, and a real second decision could be dropped |
| Give each form a one-time token | Not run. It would stop only an exact resubmission, and needs a new form field and stored data. It can be added later by its own decision |
| Refuse a lift if a later opt-out exists | Not run. It still needs a record of the later opt-out, and changes what a lift does |

**Scope (decision 67): exactly four implementation files**

| File | Boundary | Change |
| --- | --- | --- |
| `src/lib/flightDeck/prospects.ts` | Protected; exception `paths` | The one call in `withdraw` |
| `src/lib/flightDeck/permissions.ts` | Protected; exception `paths` | Comment only: it says that only an erasure passes the option |
| `src/lib/flightDeck/protective.test.ts` | Protected; exception `paths` | New tests for the memory and file stores. The "REMAINING HAZARD" test is replaced; every other existing test is unedited |
| `src/lib/flightDeck/postgres/recovery.test.ts` | Protected; exception `paths` | The same for PostgreSQL |

**The implementation must not modify:**
- any code in `permissions.ts`, including the default of `applySuppression`, `liftSuppression`, `contactEligibility` and the scope rules;
- the erasure code from decision 66, or any of its tests other than "REMAINING HAZARD";
- `access.ts`, `cases.ts`, `recovery.ts`, `ledger.ts`, `protective.ts`, `intake.ts`, either store, migrations, types or schemas;
- server actions, who calls `withdraw`, any page, message or stylesheet, including the R9 text (decision 65), and the public site;
- E2E, the census, the rehearsal, the boundary checker or any other test;
- workflows, dependencies, documents, committed evidence, deployment, staging, data or settings.

**Acceptance criteria for the implementation PR**

*Tests, on the memory store, the file store with its file log, and PostgreSQL. For each one marked †, at least one test must fail on the base:*
- **Every action.†** The relationship page and an opt-out case with each of the three scopes, and a stage change to Withdrawn and to Suppressed. Each is run while an equivalent suppression is in force with its lift waiting, once with each lift button. The new record has the right scope and basis and stays in force; the old record and its reminder are untouched until that lift.
- **No reminder.†** The same without a recovery, by the lower button.
- **Hold, then opt-out.†** Lifting the hold leaves the person's opt-out in force.
- **A decision 66 record.†** Its own lift waits; a new relationship opts out; that lift, by each button, leaves the new record in force. A later kept erasure still adds its own.
- **Two relationships, one address.†** As in point 5 of "What was reproduced". An unrelated address gains no record.
- **Contact.†** A follow-up stays blocked after an outreach repeat. After a restore from before an all-contact repeat, and after an erasure without keeping, the same address stays blocked and nothing is handed to the provider.
- **Events.†** Exactly one event for each opt-out, with unchanged field names. The chain verifies.
- **Restore.†** From a copy older than everything: the old lift waits, the repeat is in force under its logged id, and a second recovery changes nothing.
- **Failures and concurrency.†** Every row of the table above. On PostgreSQL, the opt-out also commits inside the lift, and the lift inside the opt-out.
- **The write arrives but is reported as failed.†** Its own test, on each of the three stores, for a repeat. The request fails; the database is unchanged and locked; the log holds one new event. Recovery adds that exact id once, and a second recovery adds nothing. A second attempt adds an independent record. The old lift leaves both in force.
- **The write fails, with and without an earlier suppression.** On each of the three stores. With none: an error, no suppression, no event, and the person is not treated as opted out once the log can be reached. With one: it stays as it was and blocks its own scope only. In both, a second attempt adds one record.
- **Ledger.†** Replayed twice, with the old record in the copy and with neither: the repeat is in force, once. An older ledger does not restore it; this records a limit and does not approve it.
- **Repeats and lifts.†** Several submissions in a row and at once give one record each. Each needs its own lift, by its own id. After recovery, a lift of the new record waits under that id.
- **No change elsewhere.** A reviewer is refused, and every role's capabilities are unchanged. The existing tests that call `withdraw` as `SYSTEM` pass unedited, and no production caller is added. A person without an address gets no record. Replay adds none. An erasure without keeping lifts nothing. Different scopes behave as today.

*In the local demo, on the file store and on PostgreSQL, by ordinary actions in a browser:*
- The flaw is shown on the base and the protection on the implementation, with each lift button, once for an outreach repeat from the relationship page and once for an all-contact repeat from a case. The scripts and results stay outside the repository.

*Unchanged behaviour, and verification at the exact head SHA:*
- Every other existing unit and PostgreSQL test passes, unedited, including all other tests from decision 66.
- E2E passes on both stores with the same 83 checks. The census, taken from a warmed server, matches the baseline exactly on both. Neither contains a repeated opt-out, so they prove only that nothing else changed.
- The rehearsal's 46 checks pass with the same names, with `REHEARSAL_OUT` outside the repository.
- The scope diff shows the four files and no others, and only comment lines change in `permissions.ts`. Boundary enforcement passes, and the boundary and census self-tests pass (132 of 132).
- The required checks pass on Linux. Any Windows unit-test failure is explained against the base. Lint reports no new warning.

**The exception.** It names the one branch and the four paths, with no wildcard and no structural exception, and leaves the existing exceptions unchanged. All four files are protected, so the checker rejects the change without it. The checker reads exceptions from the merge base, so it has no effect until it is on `main`. It permits any change within those files, so reviewers must check the limits above themselves.

**Remaining hazards, not fixed by decision 67**

- **Opt-outs repeated before the change stay lost.** The log and the ledger do not contain them. The database's audit trail and cases may show that one happened, but not in a copy restored from before it. Software cannot reliably repair this, and this decision adds no repair.
- **A narrower repeat protects only its own scope.** If an all-contact opt-out is lifted after a later "updates only" one, only updates stay blocked. The founder must weigh the later request before lifting.
- **The pages were not designed for several records.** The lower panel shows a day and no id, so two records can look the same. The relationship page may read "Opted out: outreach, outreach", and the "active" count on Health counts records, not people. This does not weaken protection, but a founder may be unable to tell which record a row is. It is never guessed: neither is lifted. If this is unresolved, a separate decision on the page is required before real data is used.
- **A person without an address gets no suppression,** as today, although the notice says that one was recorded.
- **Bounces and complaints are undecided.** No code records them today. A policy for automatic ones needs its own decision before any such code is added: through `withdraw`, each event would add a record, without limit; through `applySuppression` directly, it would reuse one.
- **Nothing on the page explains how to lift a hold.** The button says "only if they asked", which is not enough for one, and no reason for the hold is stored. The limit above is guidance only.
- The other hazards listed under decision 66 stay open.

**Precondition for real data and Gate G4 (decisions 66 and 67)**

The four steps in decision 66 stand unchanged. Accepting this draft does not complete its step 2: **decision 67 must also be implemented, merged and running** in the environment that will hold real data. The founder must also be able to tell any two records apart before lifting, or a separate decision on the page comes first. Only then are a new real database and a new durable log created, and verified to be empty before first use. No older snapshot, ledger, log or other data is imported, and the application is not rolled back to code from before decisions 66 and 67. Older code would lose repeats again while it runs, and moving forward would not bring them back. No external system was inspected for this draft, and this entry authorizes none of these steps.

Decisions 65 and 66 and every other finding stay as they are, except for point 7 of decision 66 as stated above. Gate G4 stays closed.

## 2027-01-01 — Milestone 3.0 Phase 4: show which exact record each "Lift" button acts on, on Health, proposed

**Verdict. Proposed; pending founder acceptance.** Steward Sean authorized preparing this draft on January 1, 2027, and nothing more. Nothing is implemented. **Three separate steps come first:** the founder accepts this draft at its exact head; its merge into `main` is authorized; the implementation is then authorized separately. The entry for decision 67 requires a separate decision on this page before real data is used, if two records still cannot be told apart. This is that decision.

| # | Decision | Status | Rationale | Conditions and open questions |
| --- | --- | --- | --- | --- |
| 68 | **In "Suppressed recipients" on Health, show each record's existing exact id with its state, scope, basis and time, and make that id part of the accessible name of its "Lift (only if they asked)" button.** Only data the page already reads is used. The wording, scope and acceptance criteria follow this table. Implementation only on the branch `phase-4/suppression-row-identity`, under the exception for decision 68 in `scripts/test/flight-deck-boundary.exceptions.json` | **Proposed: pending founder acceptance** | Since decision 67, one person can have several records with the same scope and day. Their rows read the same, and so do their buttons, although each button already posts its own exact id. The reminder higher on the page shows the exact id, but no row below can be matched to it | Presentation only. Every control, its visible words, its posted id, its action and its authorization stay as they are. Does not change what a lift does, decisions 65 to 67, recovery or approval. Does not authorize real data, settings, staging, deployment or Gate G4. The implementation PR is separate, and its merge requires the founder's review of its exact head.<br><br>**For the founder to decide:** the five questions that follow this table |

**For the founder to decide (decision 68)**

1. **May all three roles see the exact id here?** *Recommended: yes.* All three already see these rows, and the reminder above already shows them exact ids. Only a founder gets a button, as today. The alternative is to show it to founders only.
2. **Is it acceptable that the id stands beside the start of the keyed hash?** See "Privacy". *Recommended: yes.* The alternative is to remove the start of the hash from these rows. That discloses less, but takes away the only sign that two records share an address.
3. **Should the button's accessible name include the id?** *Recommended: yes.* The alternative is to name only the row, as decision 65 did for the reminder. In a screen reader's list of buttons, every "Lift" would then still sound the same.
4. **Should the page carry the short instruction below?** *Recommended: yes.* An exact id can look like proof. The alternative is the id alone, with the rule kept only in this document.
5. **Must a person pass the screen-reader test before the implementation is merged?** *Recommended: yes.* The alternative is to merge first and require it before real data. Until it is done, nobody may say that this is accessible.

**What the source establishes (read at `ae7bcb5`)**

- **The target is already exact.** Each form in the panel posts the record's own id to `liftSuppressionAction`, which lifts that one record. The defect is only in what a person can see and hear.
- **A row shows** the first 12 characters of the keyed hash, the scope, the basis and the day it took effect, and the day it was lifted, if it was. Two records made by decision 67 on one day differ in none of these.
- **The id is the record's primary key:** `sup_` and 16 random characters. It is made once, never changes, and is restored by recovery and by ledger replay. It says nothing about a person.
- **The page already holds it.** It reads every suppression whole, so no new read is needed. The rows are sorted by time. That order is not an identity.
- **Who sees what.** A founder, an operator and a reviewer see the same rows. Only a founder (`settings`) gets the button, and the action checks this again.
- **During a recovery lock** Health is not served, and the action is refused.
- **One record can appear twice:** in the reminder and in this panel. The reminder uses element ids that start with `lift-`.

**What was reproduced for this draft**

On the unmodified code, in a throwaway copy outside the repository, on the local demo's file store with synthetic data and a headless browser. All 18 checks passed:

1. One person opted out of outreach twice, by ordinary actions. The store held two records with different ids. **Their two rows were identical, character for character.**
2. **All four Lift buttons had the same name and no description** in Chrome's accessibility tree. Tab reached each one, and nothing on the focused button told them apart.
3. Each form held its own exact id. Lifting one by that id left the other in force, wrote one protective event, and permitted no contact.
4. An operator and a reviewer saw the same rows without a button. A hand-made post of the form was refused for both.
5. After an older copy was put back, Health led to Recovery and the form was refused, for a founder and an operator. After the founder verified, the reminder showed the exact id of the waiting lift, and the two rows below were still identical.

The ids were also in the page source that the demo server sent to an operator and a reviewer, although nothing showed them. A production build was not checked for this.

A separate static page, with invented ids and the markup proposed below, gave each button the name "Lift (only if they asked)" and then its exact id in Chrome, with no repeated element id. **This is not the implementation, and no screen reader was used.** It replaces no criterion below.

**Proposed wording and form (decision 68)**

*1. Above the rows, once,* after the existing sentence about keyed hashes, which stays. The same for every role:

> Each row is one record. Its exact id says which record it is. It is not evidence that anyone asked to lift it.
>
> A founder lifts a record only with reliable, still-available evidence tied to that exact record, and a later request that covers its scope, with no later opt-out or instruction to keep protection in place. Assess each record separately, even if one request covers several. A hold also needs its reason resolved. Never choose a row by its order, its date or the start of its hash, and do not recover erased information. If anything is uncertain, leave the record in force. Lifting ends that record only. It does not authorize contact.

*2. Each row,* in this order: the state line, the exact id, then the control.

| Record | State line | Control |
| --- | --- | --- |
| In force | "{first 12}… · in force · scope {scope} · basis {basis} · took effect {time}" | As today: founders only |
| Lifted | "{first 12}… · lifted {time} · scope {scope} · basis {basis} · took effect {time}" | None, as today |

- **The id is shown whole,** in the existing `fd-hash` style, and never shortened. Times use the page's existing `when` format, to the minute. Scope and basis are the stored codes. The reminder uses the same forms, so the two can be compared.
- **The button's visible words do not change.** Its accessible name is those words followed by the visible id: "Lift (only if they asked) {id}". It is built with `aria-labelledby` from the button itself and the id on the page, so that what is heard and what is seen cannot differ.
- Each row is a `role="group"` named by its state line, as in the reminder.
- New element ids start with `suppression-`, so that they cannot clash with `lift-` when one record appears in both places.
- No row number is added. A number changes when a record is added; the id does not.
- No badge, tone, glyph, stylesheet, link, copy button or confirmation step is added.

**Identity is not evidence (decision 68)**

This adds no rule. It restates decision 67, points 7 and 8, for a page that now names the record.

1. The id answers "which record?". It never answers "may it be lifted?".
2. The evidence must be tied to that exact record. For a person's own opt-out, the request must be later than the record and cover its scope. It never overrides a later opt-out, and it does not by itself end a hold.
3. **One request may support lifting several records,** but only if it is later than all of them and covers the scope of each. Each exact id is assessed and lifted on its own. That one record qualifies says nothing about the next.
4. **A request made between two opt-outs supports lifting neither.** It is earlier than the latest one.
5. A hold needs its reason resolved, **and** a later request or other evidence that fits that exact id and scope.
6. A record is never chosen by its place in the list, its date, its scope or the start of its hash. If the exact record is uncertain, it stays in force.
7. A correct lift ends one record. Any other still applies, and so does every other check. It is not permission to contact anyone.

The software checks none of this, as today.

**Privacy (decision 68)**

- No new data is read or stored. The panel shows no name, address, full keyed hash or recorder. The Retention queue beside it already shows names of people who opted out, as today.
- **Two things become visible in this panel:** the exact id, and the time to the minute instead of the day.
- **The id makes existing information easier to join.** The same id now stands beside the start of the keyed hash here and in the reminder, where decision 65 left the hash out. Activity already shows every role the last six characters of a suppression's id, with the time and who recorded it. Someone in the console could follow that to the nearby entry for a relationship. They could already try this by time. The id makes it reliable.
- If the founder does not accept this, question 2 or question 1 should be answered differently, or decision 68 should not be implemented in this form.

**Alternatives considered**

| Alternative | Result |
| --- | --- |
| Leave the panel as it is | Nobody can tell the records apart, so neither may be lifted, and decision 67 blocks real data |
| Show the id, but leave the button's name alone | Helps a person who sees the row. In a list of buttons, all still sound the same |
| Show only part of the id | Two records could match, and the text would differ from the reminder |
| Number the rows, or show seconds | A number changes, and two records can share a time. Neither is an identity |
| Show the name or the recorder | Deferred by decision 65, for reasons that still hold |
| Ask for confirmation before a lift | May be useful, but changes behaviour. It needs its own decision |

**Scope (decision 68): exactly one implementation file**

| File | Boundary | Change |
| --- | --- | --- |
| `src/app/flight-deck/health/page.tsx` | Mixed; exception `structural` | The contents of the "Suppressed recipients" section, as above |

**The implementation must not modify:**
- the block that lists waiting lifts (decision 65), or any other section of Health;
- the store reads, their order, or anything else the page reads; the section's title, its count or the order of the rows;
- which controls appear, for whom, their action, hidden fields or visible words;
- `liftSuppressionAction`, `confirmLiftAction`, `permissions.ts`, `prospects.ts`, recovery, replay, the ledger, roles, approvals or any check;
- `messages.ts`, shared components, any stylesheet, any other page or the public site;
- E2E, the census and its committed baseline, the rehearsal, the boundary checker or any test;
- `docs/flight-deck/manual-tests.md`, workflows, dependencies, committed evidence, deployment, staging, data or settings.

**Acceptance criteria for the implementation PR**

*The deciding scenario, with synthetic data.* Two records, X and Y, are in force, with the same start of hash, scope, basis and day. The tester gets a card: "There is reliable evidence for exact id X. There is none for Y." **The card is a given.** The scenario tests whether the right record can be found, not whether evidence is enough.
- Before pressing anything, the tester says which button belongs to X and which to Y: once by sight, once with the keyboard only, and once with a real screen reader (see "The screen-reader test").
- The tester lifts X. X is lifted and Y is still in force. There is one new protective event, and it names X.
- Outreach to that person is still blocked, and no permission is added or restored.
- With a card that names neither record, the tester lifts nothing.

*Rendered pages in the local demo, before and after, on one disposable store:*
- Rows with the same scope and with different scopes, on the same day, in the same minute and on different days; in force and lifted; each basis (`bounce` and `complaint` only by editing the disposable store, because no action creates them).
- Each row's id, state, scope, basis and times equal the stored record with that id. The id beside each button equals the id that its form posts.
- The rows, their order, the forms, the hidden fields and the buttons' visible words are the same before and after.
- An operator and a reviewer see the same rows and no button. A hand-made post by either is refused, and nothing changes.
- During a recovery lock, Health leads to Recovery and the action is refused, for a founder and an operator.
- With a waiting lift for X, the reminder's HTML is byte-identical before and after. The ids in both places match, and no element id is repeated.
- No name, address, recorder or full keyed hash is in the panel.
- The reviewers look at images in both themes, at 1440 and 390 px. Outside the panel, nothing differs.

*Names, structure and keyboard, in the browser:*
- The computed name of each Lift button is its visible words, then its exact id. All are different. Each row is a named group.
- Tab reaches each Lift button once, in the order of the rows, with visible focus. Enter and Space each lift only that record.
- axe reports no new violation. At 320 px and at 400% zoom nothing overflows, and the whole id can be read.

**These are automated checks. They are not a screen-reader result.**

**The screen-reader test (not performed).** It needs a person, at the exact head, with synthetic data and the deciding scenario. It uses at least one desktop screen reader, preferably with someone who uses one every day. A phone is also needed before real data, as in `docs/flight-deck/manual-tests.md` §2. Without help, the tester should be able to:
- find the button for X by moving through the rows, and again from the screen reader's own list of buttons;
- check the id one character at a time. It is random and mixes upper and lower case, which a screen reader may not say by itself. **Whether two ids can be told apart by ear in practice is the main open question;**
- say what state and scope the record has, that the id is not evidence, and that a lift does not permit contact;
- after lifting X, find that X is lifted and Y is not.

Record who tested, the date, the device, the versions, what was announced and where the tester got stuck. If the tester cannot tell X from Y, the criterion fails and the form is reconsidered. **This is separate from manual task 6,** which covers the recovery result and the reminder. Neither stands in for the other, and neither has been performed.

*Unchanged behaviour, and verification at the exact head SHA:*
- All existing unit and PostgreSQL tests pass, unedited.
- E2E passes on both stores with the same 83 checks, and the rehearsal's 46 checks pass with the same names, with `REHEARSAL_OUT` outside the repository.
- **The census changes in exactly one place, on both stores.** It records accessible names. For a founder on Health, the Lift button's label changes from "Lift (only if they asked)" to "Lift (only if they asked) <sup#1>". Any other difference from the base, taken on the same machine, fails. The committed baseline is not edited, so later comparisons with it will show this one known difference.
- The scope diff shows the one file and no others. Boundary enforcement passes, and the boundary and census self-tests pass (132 of 132).
- The required checks pass on Linux. Any Windows unit-test failure, or a test that fails by chance, is explained against the base and not edited. Lint reports no new warning.
- No image, script or results file is committed.

**The exception.** It names the one branch and the one structural file, with no protected path and no wildcard, and leaves the existing exceptions unchanged. The checker reads exceptions from the merge base, so it has no effect until it is on `main`. For a file in `structural`, the checker suppresses **every** finding, including a changed permission check, data read or action anywhere in Health.

**Independent scope checklist.** The reviewers therefore compare `health/page.tsx` with its merge base themselves, and confirm each point:
1. No import and no read is added, removed or changed.
2. Everything outside the contents of the "Suppressed recipients" section is byte-identical, including the reminder.
3. From each record, only `id`, the first 12 characters of `emailKey`, `scope`, `basis`, `effectiveAt` and `liftedAt` are used.
4. The form is unchanged: `!s.liftedAt && can(actor, "settings")`, `liftSuppressionAction`, `returnTo`, `id` and "Lift (only if they asked)". On the button, only `id` and `aria-labelledby` are new.
5. The accessible name points to the same element that shows the id.
6. No row is matched, merged, hidden, marked or reordered because it resembles another.
7. The texts are exactly those above, for every role.

**Known limits, left unchanged**
- **Showing the id does not make a lift right.** A founder can still lift the wrong record, or lift without evidence. One press lifts it, with no confirmation step and no undo.
- **Nothing ties the person's request to an id.** The notice after an opt-out does not show the id of the new record. The founder must link the two from reliable evidence. If that is not possible, the record stays in force.
- The notice after a lift says only that the change was saved. The row then shows that exact id as lifted.
- The button says "only if they asked" on a hold as well, where a request is not enough. Only the instruction above the rows says so.
- A lift from this panel still leaves a waiting reminder open, as decision 65 records.
- Lifted rows stay in the list, and nothing limits its length. A long list takes longer to hear.
- The relationship page still does not tell several records apart. It has no lift button.

**Precondition for real data and Gate G4.** The steps in decisions 66 and 67 stand unchanged. Accepting this draft does not meet decision 67's condition that the founder can tell any two records apart. That needs this change implemented, merged and running in the environment that will hold real data, **and** the screen-reader test passed. This entry authorizes none of these steps.

Decisions 65, 66 and 67, manual task 6 and every other finding stay as they are. Gate G4 stays closed.
