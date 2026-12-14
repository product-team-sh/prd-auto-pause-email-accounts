# agent.md: Auto-pause email accounts on Deliverability Score

Machine-oriented spec for AI coding agents. Human PRD: `./index.html`. Clickable prototype: `./prototype/`.

## 0. How to use this file

- Self-contained: this file restates every PRD requirement and acceptance criterion; you do not need the PRD to build. If this file, the PRD and the prototype ever disagree, stop and ask. For exact UI copy, this file wins over the prototype.
- Keywords: MUST, MUST NOT, SHOULD as in RFC 2119.
- Code pointers were verified on `main` of each repo on 14 Dec 2026 (commits listed in §8). They are starting points, not prescriptions. Re-verify before editing; prefer function names over line numbers.
- Items marked `BLOCKING` in §10 are unknowns. Do not guess them. Stop and ask.

## 1. Scope

Frontend: saleshandy-webui only for v1. saleshandy-app (V3) has an email-accounts route but its main is inactive since 27 Aug 2026; do not build there.

Build:
1. Account-level rule "Auto-pause", off by default. When an email account's Deliverability Score is below the limit, pause its outreach. Resume automatically after recovery.
2. State lines on the Email Accounts page and in each sequence's sender list.
3. Confirmation dialogs and an info strip as specified.
4. Return the Deliverability Score in the public API and MCP.

Out of scope (MUST NOT build): per-email-account limits; triggers other than the Deliverability Score; removing email accounts from sequences; controlling auto-pause through the API or MCP; new notification channels beyond email and webhook.

## 2. Glossary (product term -> code)

| Product term | Meaning | Code |
|---|---|---|
| Email account | A connected sender mailbox. UI MUST say "email account", never "mailbox" | `email_accounts`, `EmailAccount` |
| Deliverability Score | (Not the `deliverabilityRate` that edge `email-account.repository.ts` computes from `warmup_email_history` for the warm-up list; ignore that one.) Warm-up deliverability rate from TrulyInbox, 0 to 100, or null without warm-up data | edge `deliverabilityRate`, fetched live from TrulyInbox per list request and only when the account is TrulyInbox-integrated (`isTiIntegrated`). Not stored anywhere today |
| Limit | Account-level threshold, integer 1 to 99, default 80 (assumed) | new account setting |
| Auto-paused | Paused by this rule | new pause reason |
| Paused | Existing email account pause | edge `afterPauseEmailAccount`, `pauseEmailAccountsByEmailAccountIds` |
| Monitored | Email account with a non-null Deliverability Score | |
| Check | One evaluation pass of the rule over an account's email accounts | cadence: `BLOCKING` Q4 |

## 3. Invariants

- MUST pause, MUST NOT remove an email account from any sequence.
- MUST NOT move a prospect to a different email account. Prospects whose Step 1 went from a paused account wait for it.
- MUST NOT act on an email account already paused for any other reason.
- MUST only auto-resume an email account whose current pause reason is auto-pause.
- MUST NOT pause an email account with a null score.
- A sequence pauses only when the paused account was its last active sender (existing behaviour; reuse it).

## 4. Rules (evaluate in this order on each check)

Data requirement: A2 to A5 need each monitored account's score per check, kept for at least 3 days. Today the score is never stored (see §2), so the check job MUST fetch scores in bulk from TrulyInbox and keep a daily history. Storage design is yours.

| ID | Condition | Action |
|---|---|---|
| A1 | Rule off | Do nothing |
| A2 | Account has 4 or more monitored accounts AND more than half of them would newly pause in this check (active, score < limit, not A6) | Pause none of the new ones. Accounts already auto-paused stay paused. Record a mass-drop event. Show S6. Notify owner and admins. Hold only once: if the same accounts are still below the limit at the next check, pause them (A3) and send the normal digest. The guard does not apply to the confirmed first run or to a limit change by the user |
| A3 | Account active, score < limit, not in skip state (A6) | Pause with reason auto-pause (S2) |
| A4 | Account auto-paused, score >= limit on 3 consecutive daily checks | Resume (S3). Resume each sequence whose current pause reason is the new sequence reason (§6.4) for this account |
| A5 | Account auto-paused, score >= limit but fewer than 3 checks | Keep paused (S2a, show resume date) |
| A6 | User turned it on anyway while score < limit (S4), from any entry point | Skip until score >= limit; then clear skip so a later drop pauses it again |
| A7 | Account auto-paused and its score is null (warm-up off or no data) | Stay paused; show S2b; never auto-resume while null |
| A8 | The Saleshandy account loses its TrulyInbox integration while the rule is on | Treat as turning the rule off with keep paused: auto-paused accounts go to S8; stop checks; the section is hidden |
| A9 | Next check after a hold (A2) | Held accounts still below the limit pause (A3) regardless of the guard; accounts newly below go through A2 as normal |

Turning the rule on (UI): if any accounts are below the limit, confirm first, then apply A3 to them immediately. The A2 guard does not apply to this confirmed first run, and it sends no digest email (the user just confirmed it in the app).
Turning the rule off (UI): user chooses keep paused (accounts go to S8, never auto-resumed) or turn on now (accounts resume, no line).
Limit change: takes effect at the next check.

Counting "3 consecutive daily checks" (fixed, not a setting): one check per day. A check that does not run, or returns a null score, neither counts nor resets the streak. A check with score < limit resets it. A limit change by the user restarts every streak from that check. S2a `{date}` = the date of the third qualifying check if the streak continues.

Score storage: store each TrulyInbox-linked account's score every day whether the rule is on or off. Until an account's first check, surfaces show the live TrulyInbox read.

One number everywhere: the Email Accounts column, row lines, the 6.3 dialog, the sender list and the API/MCP all show the score from the latest daily check (stored), not a live TrulyInbox read. A TrulyInbox error or empty payload during a check is a missed check (keep the previous stored score; neither counts nor resets the streak), never a null score, so S2b and S5 are not triggered by an outage.

Rounding: round the TrulyInbox score to the nearest whole number before comparing with the limit, storing, showing or returning it. A real 0 is `0%`, not `-` (webui shows `-` for 0 today; fix).

Other entry points: every in-app turn-on (row switch, the notification `Enable` action (`src/shared/design-system/components/atoms/notification/notification.tsx`), the account detail toggle in `update-email-account.tsx`) shows the same 6.3 dialog when the score is below the limit and the rule is on. The public API `POST /v1/email-accounts/status` has no dialog: turning on below the limit -> S4 silently. `/v2` (the MCP) has no status route, so the MCP cannot pause or turn on email accounts; do not add one in this feature. The notification `Enable` action lives in webui `src/shared/design-system/components/atoms/notification/notification.tsx`. Pausing through the API -> S7. Turning on, by any entry point, an auto-paused account that was a sequence's only active sender also resumes that sequence if its current reason is the new auto-pause reason.

Side effects of auto-pause = side effects of today's manual pause (`afterPauseEmailAccount`): the account's scheduled Unified Inbox emails are failed and it is removed as an Inbox Radar test sender. Sequence steps are not failed; prospects wait.

Accounts already paused before launch have no stored reason: show no line for them (treat as `Other`). `Paused by you.` (S7) only for pauses made after launch.

## 5. States and exact copy

Placeholders: `{score}`, `{limit}` integers; `{date}` format `14 Dec`; `{n}` integer. Line under the row on Email Accounts and in the sender list.

| State | When | Copy |
|---|---|---|
| S1 | Healthy | (no line) |
| S2 | Auto-paused, score < limit | `Auto-paused at {score}%. Resumes after 3 days at {limit}% or above.` |
| S2a | Auto-paused, score >= limit | `Auto-paused. Resumes on {date} if the score stays at {limit}% or above.` |
| S2b | Auto-paused, score now null (A7) | `Auto-paused. No warm-up data now, so it won't resume on its own.` |
| S3 | Resumed by the rule, shown 7 days (assumed) | `Auto-resumed on {date}.` |
| S4 | Turned on by user below limit, rule on | `Turned on by you. Auto-pause skips it until the score reaches {limit}%.` |
| S5 | Null score, rule on | `No warm-up data, so auto-pause skips it.` |
| S6 | Mass-drop guard fired (page alert, not row). Clears at the next check. During the hold, already auto-paused rows keep their lines; the info strip is hidden. `Show the {dropped}` filters to exactly the held accounts | `Nothing was paused on {date}: {dropped} of {monitored} scores dropped at once, which may be a data issue.` + link `Show the {dropped}` |
| S7 | Paused by the user | `Paused by you.` |
| S8 | Rule turned off with keep paused | `Paused while auto-pause was on.` |
| Other | Paused for another reason | unchanged from today |

Sender list only: append `{n} prospects are waiting.` after the S2, S2a, S2b or S7 line when n > 0 (paused senders only; S4 is sending). n = prospects in this sequence whose Step 1 was sent from this email account and who still have steps left.

## 6. UI surfaces and copy

### 6.1 Settings > Admin Settings, new section "Auto-pause"

- Row: switch + `When an email account's Deliverability Score drops below the limit, pause it until the score recovers` (no inline input, no row info icon).
- Under it, copy production `smart-reverification-settings` exactly (webui `src/components/settings/components/admin-settings/components/smart-reverification-settings/`, classes and `_smart-reverification-settings.scss`): container, divider, one field, then a primary `Save` button (disabled until the value changes or while it is invalid). Field: label `Deliverability Score limit` + info icon, number input 1 to 99, unit `%`. Error under the field with the alert icon: `Enter 1 to 99.` The field is editable whether the rule is on or off. The resume period is fixed at 3 days; there is no days field.
- Info tooltip (production `OverlayTooltip`, max-width 12.875rem): `Email accounts below this warm-up Deliverability Score pause, and resume after 3 days at or above it. Email accounts without warm-up data are not covered.`
- Nothing else under the row, no paused count, except the mass-drop alert when A2 fires: warning alert `Nothing was paused on {date}: {dropped} of {monitored} scores dropped at once, which may be a data issue.` + link `View in Email Accounts`.
- Save: success toast via `toaster.success` (Theme.New). Rule on and the new limit puts n > 0 active accounts below it: `Auto-pause limit updated. {n} email accounts will pause at the next check.` (singular `1 email account will pause at the next check.`). Rule on, n = 0: `Auto-pause limit updated. It applies from the next check.` Rule off: `Auto-pause limit updated.` No dialog.
- Turn-on dialog (only if n > 0 below limit): title `Turn on auto-pause?`; body `{n} email accounts are below {limit}% and pause now.` + list of email and score + `Each resumes after 3 days at {limit}% or above.`; buttons `Cancel`, `Turn on and pause {n}`. Singular: `1 email account is below {limit}% and pauses now.` and `It resumes after 3 days at {limit}% or above.`
- Turn-off dialog (only if n > 0 auto-paused): title `Turn off auto-pause?`; body `{n} email accounts are auto-paused.`; radio 1 (default) `Keep them paused until you turn them on`; radio 2 `Turn them on now` with sub-line `Their scores are below {limit}%, so more emails may land in spam.` (singular `Its score is below {limit}%, so more emails may land in spam.`); buttons `Cancel`, `Turn off`.
- Permissions: same as other Admin Settings switches.
- Hide the whole Auto-pause section when the account is not TrulyInbox-integrated (`isTiIntegrated` false); those accounts see no scores.

### 6.2 Email Accounts page

- Info strip at top, same component and style as `FlexiReplacementBanner` (light blue strip, 12px text, icon, one underlined link). Visible only when rule on, n > 0 auto-paused, and no mass-drop alert. Copy: `{n} email accounts are auto-paused because their Deliverability Score is below {limit}%.` + link `View them` (applies the Auto-paused filter). Singular: `1 email account is auto-paused because its Deliverability Score is below {limit}%.` + `View it`.
- Row lines per §5.
- Visibility: members and agency client users see the row lines and the info strip for the email accounts they can see; the strip's `{n}` counts only those, so it matches `View them`. The S6 alert's `{dropped}` and `{monitored}` count only their visible accounts; no alert if none of theirs dropped.
- Status filter adds option `Auto-paused`. The existing `Paused` option includes auto-paused accounts.
- Mass drop: one warning alert above the table (S6), never per-row lines.

### 6.3 Turning on a low-score email account (row switch)

- Only when rule on and score < limit. Title `Turn on {email}?`; body `Its Deliverability Score is {score}%, so more of its emails may land in spam.`; buttons `Keep paused`, `Turn on anyway`.
- `Turn on anyway` -> account active, state S4, rule A6.
- Every other turn-on: instant, existing toast `Email Account enabled successfully.`
- Turning any account off by hand -> S7.

### 6.4 Sequence > Settings > Email Accounts (sender list)

- Add column `Deliverability Score` before `Setup Score`; value `{score}%` or `-`. Neither edge sender endpoint returns `deliverabilityRate` today; add it to both: `GET /sequences/:sequenceId/connected-email-accounts` (webui) and `GET /sequences/:sequenceId/all-connected-email-accounts` (public v2).
- Row lines per §5 plus waiting count.
- When a sequence's last active sender is auto-paused, pause the sequence with a NEW `SequencePauseReason` value `EmailAccountAutoPaused = 16` (15 is already `InboxScoreLimitReached` in background-jobs and webui; edge's enum stops at 14, so add 15 and 16 there and webui copy for 16). The sequence resumes as soon as any of its senders is active again (auto-resume or user turn-on) while its current reason is still 16. Adding a new sender does not resume it; the user resumes it.
- Sequence pause message for reason 16 (wherever production shows `sequencePauseMessages`: sequence header switch tooltip, subsequence header, sequence list): `Paused because none of its email accounts are sending.`
- If the sequence is paused because its only active sender auto-paused: alert above the list `This sequence is paused because none of its email accounts are sending. It resumes when one is back, or add another email account and resume it.`
- If any sender is paused, render all senders; do not collapse behind `See more email accounts`. Today the list loads 10 at a time from the server, shows the first 3 when there are 4 or more, and `See more email accounts` reveals or loads the rest. When any sender is paused: show all loaded senders (no collapse to 3), and have the server return paused senders first so they are in the first batch. `See more` stays for further batches beyond 10.

### 6.5 Public API and MCP

- Every API response and MCP tool returning an email account MUST include the Deliverability Score as field `deliverabilityScore` (gateway: list `POST /v1/email-accounts`, stats `POST /analytics/emailaccount/stats`, and the sequence email accounts response; there is no single-account GET): same value as the app column at that moment, integer percent (rounded), `null` without warm-up data, never `0` as a stand-in.
- Path to the MCP: `saleshandy-mcp-server-v2` keeps only `/v2/` operations (`spec/agent-spec.builder.ts`). `/v2` is served by `saleshandy-open-api-gateway-v2`, a thin forward proxy to edge (`route-map.production.json`: `POST /v2/email-accounts` -> edge `/email-account/fetch`; `POST /v2/analytics/emailaccount/stats` -> edge `/reports/email-account-stats-open-api`). So add `deliverabilityScore` in those edge responses and the v2 sender endpoint, then in the v2 gateway OpenAPI (`openapi.production.json`, `openapi-overrides.json`). Public v1 (`saleshandy-open-api-gateway`) needs it in its own types too.
- MCP tools are generated from the OpenAPI spec plus overlays in `saleshandy-mcp-server-v2` (`spec/agent-openapi.*.json`, `spec/overlays/email-accounts.overlay.yaml`). The overlay today describes only `healthScore`. Add the new field and describe it as "Deliverability Score, from warm-up" so assistants use it for deliverability questions.
- Update the public API docs (`saleshandy-api-docs`, `content/api-reference/email-accounts.mdx`) with the same description.

## 7. Notifications and webhooks

- In-app: one bell notification per check (`{n} email accounts auto-paused`, link to Email Accounts) replaces today's per-account bell notification and per-account `email-account-paused` email (background-jobs) for auto-pauses. User and other pauses keep today's notifications.
- Email: a check that both pauses and resumes sends one email with two sections. One digest per check per Saleshandy account (not one per email account), to the account owner and admins, never to agency client users. Draft copy (pending Hitesh's review):
  - Pause. Subject `{n} email accounts auto-paused` (singular `1 email account auto-paused`). Body: `Auto-pause paused {n} email accounts because their Deliverability Score dropped below {limit}%.` + list `{email}: {score}%` + `Each resumes after 3 days at {limit}% or above. Warm-up keeps running.` + `Scheduled Unified Inbox emails from these accounts were not sent.` Button `View in Email Accounts`.
  - Resume. Subject `{n} email accounts resumed`. Body: `Auto-pause resumed {n} email accounts. Their Deliverability Score has been at {limit}% or above for 3 days.` + list. Button `View in Email Accounts`.
  - Mass drop. Subject `Auto-pause held: {dropped} of {monitored} scores dropped at once`. Body: `{dropped} of your {monitored} email accounts dropped below {limit}% in one check, which may be a data issue, so nothing was paused. If they are still below {limit}% at the next check, they pause then.` Button `Check the scores`.
- The mass-drop guard counts all monitored email accounts of the Saleshandy account, agency client email accounts included.
- Webhooks: add top-level `reason` to the payload, for every pause: `manual` (user in app or API), `inbox-radar`, `plan-downgrade`, `sending-failures`, `auto-pause`. Reconnecting a disconnected account (status 0 -> 1) is a connect, not a resume: it does not fire `email-account-resumed`. Reconnecting restores the state the account had before it disconnected: an account that was auto-paused stays auto-paused (S2 or S2a). If auto-resume finds the connection broken, behave like today's activate in `updateEmailAccountStatus` (the account becomes disconnected, existing disconnected line and webhook, no `email-account-resumed`). Auto-pause fires existing `email-account-paused` with `reason: "auto-pause"` and `emailAccount.disconnectLog: "AutoPaused"`. New `email-account-resumed` (same payload shape) fires on every resume: `reason: "auto-pause"` when the rule resumed it, `reason: "manual"` when a user or API call did. Add the new event to the gateway webhook allowlist (`src/common/dtos/create-webhook.dto.ts`) and in edge to `src/webhook/enums/webhook.ts`, `src/webhook/constant/webhook-test-data.ts`, `webhook-test-data-for-slack.ts`. The existing payload carries `emailAccount.disconnectLog` (from the pause note) and `disconnectedAt`.

## 8. Code map (verified on main, 14 Dec 2026)

| Repo @ commit | Where | What is there today |
|---|---|---|
| saleshandy-edge @ ef1572cfcb | `src/settings/email-accounts/services/email-account.service.ts` | `afterPauseEmailAccount` (user pause): pause, history, webhook, analytics. `pauseEmailAccountsByEmailAccountIds` exists but has no caller on main; plan downgrade goes through `subscription-downgrader.service.ts` `disconnectAndPauseEmailAccounts` -> `disconnectEmailAccountOrPauseSequencesAsync`. Also returns `deliverabilityRate` live from TrulyInbox in the list response |
| saleshandy-edge | `src/sequence/enums/sequence-pause-reasons.ts` | Edge `SequencePauseReason` 1 to 14 (background-jobs and webui also have 15) (`EmailAccountPaused = 13`). Only the latest reason is stored per sequence; it does not record which email account |
| saleshandy-edge | `src/settings/email-accounts/entities/email-account.entity.ts` | Only `status` (1 active, 0 disconnected, 3 paused). No pause reason column: the auto-pause reason must be stored |
| saleshandy-edge | `src/settings/email-accounts/services/email-account-sync-trulyinbox.service.ts` | TrulyInbox client; source of warm-up details |
| saleshandy-edge | `email-account.service.ts` `updateEmailAccountStatus`, `afterConnectEmailAccount`; `src/sequence/services/sequence.service.ts` `pauseSequencesByEmailAccountId` | Resume path and sequence pause. No code resumes sequences when an email account resumes today |
| saleshandy-edge | `src/unibox/repositories/unified-scheduled.repository.ts` `makeScheduleEmailFailed` | Existing pause fails scheduled Unified Inbox emails of that account (not sequence steps) |
| saleshandy-edge | `src/sh-account/enums/sh-account-settings.ts` (`ShAccountSettingsCode`), `src/sh-account/entities/sh-account-settings.entity.ts` | Account settings storage used by Admin Settings |
| saleshandy-email-sender @ cb592d4 | `src/sequence/services/sequence.service.ts` `getSequencesToBePaused` | Pauses only sequences where this was the only active sender |
| saleshandy-email-sender | `src/app.service.ts` `shouldDisconnectEmailAccount`, `handleEmailFailures` | Existing failure-based disconnect or pause. Do not change |
| saleshandy-background-jobs @ b87e8ab564 | `src/inbox-analyzer/services/dequeue-analyser-task.service.ts` `manageEmailAccountThreshold` | Inbox Radar placement pause: closest existing threshold-to-pause flow. Has its own `pauseEmailAccountsByEmailAccountIds` with a different signature from edge's |
| saleshandy-webui @ d5e7c27367e | `src/components/settings/components/admin-settings/` (`admin-settings.tsx`, `components/admin-setting-toggle/`) | Admin Settings sections, `AdminSettingToggle` with `tooltipOnInfoIcon`, success toast |
| saleshandy-webui | `src/components/email-accounts/components/flexi-replacement-banner.tsx` | Pattern for the info strip |
| saleshandy-webui | `.../email-accounts-table/utils/get-email-accounts-columns.tsx` | Email Accounts columns incl. Deliverability Score |
| saleshandy-webui | `.../sequence-email-accounts-list/helper/sequence-email-account-column.tsx` | Sender list columns |
| saleshandy-open-api-gateway-v2 @ ba62c59 (3 Dec) | `route-map.production.json`, `openapi.production.json`, `openapi-overrides.json` | Public `/v2`, forward proxy to edge; the MCP's only source |
| saleshandy-open-api-gateway @ db14e4c (public v1). Its `emailAccount.type.ts` status description omits 3 (paused); fix it | `src/modules/email-account/`, `src/common/types/emailAccount.type.ts`, `src/common/dtos/email-accounts.dto.ts`, `src/common/dtos/create-webhook.dto.ts` | Public API email account shape (no Deliverability Score); webhook event allowlist |
| saleshandy-mcp-server-v2 @ fbb18fd | `spec/overlays/email-accounts.overlay.yaml` | MCP email account description; mentions `healthScore` only. Paused status code is 3 |

Note: `src/components/settings/components/safety-settings/` exists in webui but is not routed in Settings. Do not build there.

## 9. Acceptance criteria (test each)

| ID | Given / when | Then |
|---|---|---|
| R-1 | Turn on, 3 below 80% | Dialog lists 3; confirm pauses exactly those; Cancel changes nothing |
| R-2 | Turn on, none below | Turns on, no dialog |
| R-3 | Turn off, keep paused | Accounts stay paused, S8 |
| R-4 | Turn off, turn on now | Accounts active, no line |
| R-5 | Limit 80 to 70, Save | Toast; applies at next check |
| R-6 | Limit outside 1 to 99 | Error under the field; Save disabled |
| R-7 | Non-admin | Cannot change the rule |
| R-8 | Each state S2 to S8 | Exact copy with real values |
| R-9 | Click `View them` | Exactly the N auto-paused accounts |
| R-10 | Filter Auto-paused | Only accounts paused by this rule |
| R-11 | Mass drop 30 of 50 | One alert; nothing newly paused; no new row lines for held accounts (already auto-paused rows keep theirs) |
| R-12 | Paused for another reason | Row unchanged; rule does not act |
| R-13 | Turn on, below limit, rule on | Dialog with real score |
| R-14 | Keep paused | Nothing changes |
| R-15 | Turn on anyway | Active; S4; skipped while below limit |
| R-16 | Score reaches limit, then drops | Paused again (S2) |
| R-17 | At/above limit or rule off | Instant turn-on, no dialog |
| R-18 | 2 of 5 senders auto-paused | Lines shown; sequence sends from other 3 |
| R-19 | Only sender auto-paused | Sequence paused with alert; resumes with sender unless user paused it |
| R-20 | 4 to 10 senders, one paused | List fully expanded |
| R-21 | Hover or focus the info icon | Tooltip shows |
| R-22 | Account at 62% in app | API and MCP return 62 |
| R-23 | No warm-up data | API and MCP return null |
| R-24 | Score changes | Next call returns new value |
| R-25 | MCP asked to check deliverability | Answers with Deliverability Score |
| R-26 | Account paused before launch | No line under the row |
| R-27 | Account not TrulyInbox-integrated | Auto-pause section hidden |
| R-28 | Limit raised, 4 active accounts now below it | Toast says 4 will pause at the next check; no dialog |
| R-29 | 3 monitored accounts, 2 drop | Guard does not apply (fewer than 4); both pause |
| R-30 | Check pauses 3 accounts | One digest email to owner and admins |
| R-31 | Auto-resume | `email-account-resumed` webhook with `reason: "auto-pause"` |
| R-32 | Only sender auto-pauses, then resumes | Sequence paused with the new reason; resumes on A4 unless the user changed it |
| R-33 | Turned on via API status call below the limit, rule on | S4; skipped until the score reaches the limit |
| R-34 | Paused via API | S7 |
| R-35 | Only sender auto-paused, user turns it on | Sequence resumes too |
| R-36 | Mass drop held, same accounts still below next check | They pause; normal digest |
| R-37 | Auto-paused account score becomes null | S2b; never auto-resumes |
| R-38 | Limit changed mid-streak | Streak restarts from that check |
| R-39 | TrulyInbox score 61.6 | Shown, compared and returned as 62 |
| R-40 | Sequence with 12 senders, 1 paused | Paused sender on page 1 |
| R-41 | Manual resume | `email-account-resumed` with `reason: "manual"` |
| R-42 | TrulyInbox returns an error during a check | Missed check: stored score kept, no S2b/S5, streak unchanged |
| R-43 | Column, row line, dialog and API for one account | Same number (latest daily check) |
| R-44 | First switch-on pauses 3 | No digest email |
| R-45 | Turn on from the notification Enable action, below limit | 6.3 dialog shows |
| R-46 | Reconnect a disconnected account | No `email-account-resumed` webhook |
| R-47 | Client user who sees 2 of 3 auto-paused accounts | Strip says 2; View them shows 2 |
| R-48 | TrulyInbox integration removed while the rule is on | Auto-paused accounts show S8; checks stop; section hidden |
| R-49 | Sequence with 2 senders, both paused, one resumes | Sequence resumes |
| R-50 | New account before its first check | Shows the live score, not `-` |
| R-51 | Auto-paused account disconnected, then reconnected | Still auto-paused |
| R-52 | Check pauses 2 and resumes 1 | One email, two sections; one bell notification |
| X-1 | Any auto-pause path | No email account removed from a sequence; no prospect reassigned (release blocker) |

## 10. Unknowns

Edge cases found after the third review round are listed here with a recommended default, marked `DEFAULT (pending review)`. Build to the default.

| ID | Question | Status |
|---|---|---|
| Q1 | Does warm-up keep running while outreach is paused? If not, A4 can never fire | BLOCKING |
| Q2 | What window does the TrulyInbox score cover: recent or all history? | BLOCKING |
| Q3 | Default limit from the real spread of scores | Use 80 until answered |
| Q4 | Score refresh cadence; check cadence; minimum warm-up sample before acting | Assume daily check; ask |
| Q5 | In multi-sender sequences, do prospects tied to a paused account wait? | Expected yes (pause does not fail sequence steps); verify in scheduler code before building waiting counts |
| Q6 | Does a paused account count toward the plan's connected email account limit? | Keep counting, as manual pauses do |

## 11. Analytics events

`Auto-pause Turned On`, `Auto-pause Turned Off` (limit, accounts paused, off choice); `Email Account Auto-Paused` (score, limit); `Email Account Auto-Resumed` (days paused); `Email Account Turned On Anyway` (score, limit); `Auto-pause Mass Drop Held` (monitored, dropped). No email content or prospect data.

## 12. Prototype map

| File | Shows |
|---|---|
| `prototype/index.html` + `admin.js`, `tpl-admin.js` | Admin Settings row, info tooltip, turn-on and turn-off dialogs, limit toast |
| `prototype/accounts.html` + `accounts.js` | Info strip, row lines, filter, low-score turn-on dialog, mass-drop alert |
| `prototype/sequence.html` (+ `#b2`) + `sequence.js` | Sender list, waiting counts, only-sender alert |
| `prototype/ap-state.js` | Reference state machine: `line()`, `enableRule`, `disableRule`, `turnOn`, `advance`, `massDrop` |

Demo control (bottom right of the prototype) resets state, triggers the mass drop and advances time. It is not part of the product.
