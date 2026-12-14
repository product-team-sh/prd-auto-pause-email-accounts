# agent.md: Auto-pause email accounts on Deliverability Score

Machine-oriented spec for AI coding agents. Human PRD: `./index.html`. Clickable prototype: `./prototype/`.

## 0. How to use this file

- Precedence: PRD requirements > this file > prototype behaviour. Exact UI copy: this file and the prototype agree; if they differ, this file wins.
- Keywords: MUST, MUST NOT, SHOULD as in RFC 2119.
- Code pointers were verified on `main` of each repo on 14 Dec 2026 (commits listed in §8). They are starting points, not prescriptions. Re-verify before editing; prefer function names over line numbers.
- Items marked `BLOCKING` in §10 are unknowns. Do not guess them. Stop and ask.

## 1. Scope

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
| Deliverability Score | Warm-up deliverability rate from TrulyInbox, 0 to 100, or null without warm-up data | edge `deliverabilityRate`, fetched live from TrulyInbox per list request and only when the account is TrulyInbox-integrated (`isTiIntegrated`). Not stored anywhere today |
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
| A2 | More than half of monitored, active accounts are below the limit in this check | Pause none. Record a mass-drop event. Show S6. Notify owner and admins |
| A3 | Account active, score < limit, not in skip state (A6) | Pause with reason auto-pause (S2) |
| A4 | Account auto-paused, score >= limit on 3 consecutive days | Resume (S3). Resume each sequence whose current pause reason is this account's pause |
| A5 | Account auto-paused, score >= limit but < 3 days | Keep paused (S2a, show resume date) |
| A6 | User turned it on anyway while score < limit (S4) | Skip until score >= limit; then clear skip so a later drop pauses it again |

Turning the rule on (UI): if any accounts are below the limit, confirm first, then apply A3 to them immediately. The A2 guard does not apply to this confirmed first run.
Turning the rule off (UI): user chooses keep paused (accounts go to S8, never auto-resumed) or turn on now (accounts resume, no line).
Limit change: takes effect at the next check.

## 5. States and exact copy

Placeholders: `{score}`, `{limit}` integers; `{date}` format `14 Dec`; `{n}` integer. Line under the row on Email Accounts and in the sender list.

| State | When | Copy |
|---|---|---|
| S1 | Healthy | (no line) |
| S2 | Auto-paused, score < limit | `Auto-paused at {score}%. Resumes after 3 days at {limit}% or above.` |
| S2a | Auto-paused, score >= limit | `Auto-paused. Resumes on {date} if the score stays at {limit}% or above.` |
| S3 | Resumed by the rule, shown 7 days (assumed) | `Auto-resumed on {date}.` |
| S4 | Turned on by user below limit, rule on | `Turned on by you. Auto-pause skips it until the score reaches {limit}%.` |
| S5 | Null score, rule on | `No warm-up data, so auto-pause skips it.` |
| S6 | Mass-drop guard fired (page alert, not row) | `Nothing was paused on {date}: {dropped} of {monitored} scores dropped at once, which may be a data issue.` + link `Show the {dropped}` |
| S7 | Paused by the user | `Paused by you.` |
| S8 | Rule turned off with keep paused | `Paused while auto-pause was on.` |
| Other | Paused for another reason | unchanged from today |

Sender list only: append `{n} prospects are waiting.` after the S2, S2a or S7 line when n > 0 (paused senders only; S4 is sending).

## 6. UI surfaces and copy

### 6.1 Settings > Admin Settings, new section "Auto-pause"

- Row: switch + `When an email account's Deliverability Score drops below [input] %, pause it until the score recovers` + info icon.
- Info tooltip (use `AdminSettingToggle` prop `tooltipOnInfoIcon`): `Uses the warm-up Deliverability Score. Email accounts without warm-up data are not covered. A paused email account resumes after 3 days at or above the limit.`
- Nothing else under the row, no paused count, except the mass-drop alert when A2 fires: warning alert `Nothing was paused on {date}: {dropped} of {monitored} scores dropped at once, which may be a data issue.` + link `View in Email Accounts`.
- Limit change: success toast via `toaster.success` (Theme.New), copy `Auto-pause limit updated. It applies from the next check.`; when rule off: `Auto-pause limit updated.`
- Turn-on dialog (only if n > 0 below limit): title `Turn on auto-pause?`; body `{n} email accounts are below {limit}% and pause now.` + list of email and score + `Each resumes after 3 days at {limit}% or above.`; buttons `Cancel`, `Turn on and pause {n}`. Singular: `1 email account is below {limit}% and pauses now.`
- Turn-off dialog (only if n > 0 auto-paused): title `Turn off auto-pause?`; body `{n} email accounts are auto-paused.`; radio 1 (default) `Keep them paused until you turn them on`; radio 2 `Turn them on now` with sub-line `Their scores are below {limit}%, so more emails may land in spam.` (singular `Its score is below {limit}%, so more emails may land in spam.`); buttons `Cancel`, `Turn off`.
- Permissions: same as other Admin Settings switches.

### 6.2 Email Accounts page

- Info strip at top, same component and style as `FlexiReplacementBanner` (light blue strip, 12px text, icon, one underlined link). Visible only when rule on, n > 0 auto-paused, and no mass-drop alert. Copy: `{n} email accounts are auto-paused because their Deliverability Score is below {limit}%.` + link `View them` (applies the Auto-paused filter). Singular: `1 email account is auto-paused because its Deliverability Score is below {limit}%.` + `View it`.
- Row lines per §5.
- Status filter adds option `Auto-paused`.
- Mass drop: one warning alert above the table (S6), never per-row lines.

### 6.3 Turning on a low-score email account (row switch)

- Only when rule on and score < limit. Title `Turn on {email}?`; body `Its Deliverability Score is {score}%, so more of its emails may land in spam.`; buttons `Keep paused`, `Turn on anyway`.
- `Turn on anyway` -> account active, state S4, rule A6.
- Every other turn-on: instant, existing toast `Email Account enabled successfully.`
- Turning any account off by hand -> S7.

### 6.4 Sequence > Settings > Email Accounts (sender list)

- Add column `Deliverability Score` before `Setup Score`; value `{score}%` or `-`. The sequence email accounts endpoint in edge does not return `deliverabilityRate` today; add it.
- Row lines per §5 plus waiting count.
- If the sequence is paused because its only active sender auto-paused: alert above the list `This sequence is paused because its only email account is auto-paused. Both resume together, or add another to send now.`
- If any sender is paused, render all senders; do not collapse behind `See more email accounts`.

### 6.5 Public API and MCP

- Every API response and MCP tool returning an email account (list, single, sequence email accounts, stats) MUST include the Deliverability Score as field `deliverabilityScore`: same value as the app column at that moment, integer percent, `null` without warm-up data, never `0` as a stand-in.
- MCP tools are generated from the OpenAPI spec plus overlays in `saleshandy-mcp-server-v2` (`spec/agent-openapi.*.json`, `spec/overlays/email-accounts.overlay.yaml`). The overlay today describes only `healthScore`. Add the new field and describe it as "Deliverability Score, from warm-up" so assistants use it for deliverability questions.
- Update the public API docs with the same description.

## 7. Notifications and webhooks

- On auto-pause and auto-resume: email to the account owner and admins.
- Fire the existing `email-account-paused` webhook on auto-pause; add a resume webhook.

## 8. Code map (verified on main, 14 Dec 2026)

| Repo @ commit | Where | What is there today |
|---|---|---|
| saleshandy-edge @ 1002e61994 | `src/settings/email-accounts/services/email-account.service.ts` | `afterPauseEmailAccount` (user pause), `pauseEmailAccountsByEmailAccountIds` (plan downgrade): pause, history, webhook, analytics. Also returns `deliverabilityRate` live from TrulyInbox in the list response |
| saleshandy-edge | `src/sequence/enums/sequence-pause-reasons.ts` | `SequencePauseReason` 1 to 14 (`EmailAccountPaused = 13`). Only the latest reason is stored per sequence; it does not record which email account |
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
| saleshandy-open-api-gateway @ db14e4c (canonical; `saleshandy-open-api-gateway-v2` is stale, Oct) | `src/modules/email-account/`, `src/common/types/emailAccount.type.ts`, `src/common/dtos/email-accounts.dto.ts`, `src/common/dtos/create-webhook.dto.ts` | Public API email account shape (no Deliverability Score); webhook event allowlist |
| saleshandy-mcp-server-v2 @ fbb18fd | `spec/overlays/email-accounts.overlay.yaml` | MCP email account description; mentions `healthScore` only. Paused status code is 3 |

Note: `src/components/settings/components/safety-settings/` exists in webui but is not routed in Settings. Do not build there.

## 9. Acceptance criteria (test each)

| ID | Given / when | Then |
|---|---|---|
| R-1 | Turn on, 3 below 80% | Dialog lists 3; confirm pauses exactly those; Cancel changes nothing |
| R-2 | Turn on, none below | Turns on, no dialog |
| R-3 | Turn off, keep paused | Accounts stay paused, S8 |
| R-4 | Turn off, turn on now | Accounts active, no line |
| R-5 | Limit 80 to 70 while on | Toast; applies at next check |
| R-6 | Limit outside 1 to 99 | Not saved |
| R-7 | Non-admin | Cannot change the rule |
| R-8 | Each state S2 to S8 | Exact copy with real values |
| R-9 | Click `View them` | Exactly the N auto-paused accounts |
| R-10 | Filter Auto-paused | Only accounts paused by this rule |
| R-11 | Mass drop 30 of 50 | One alert; nothing paused; no row lines |
| R-12 | Paused for another reason | Row unchanged; rule does not act |
| R-13 | Turn on, below limit, rule on | Dialog with real score |
| R-14 | Keep paused | Nothing changes |
| R-15 | Turn on anyway | Active; S4; skipped while below limit |
| R-16 | Score reaches limit, then drops | Paused again (S2) |
| R-17 | At/above limit or rule off | Instant turn-on, no dialog |
| R-18 | 2 of 5 senders auto-paused | Lines shown; sequence sends from other 3 |
| R-19 | Only sender auto-paused | Sequence paused with alert; resumes with sender unless user paused it |
| R-20 | 4 to 10 senders, one paused | List fully expanded |
| R-21 | Hover or focus info icon | Tooltip shows |
| R-22 | Account at 62% in app | API and MCP return 62 |
| R-23 | No warm-up data | API and MCP return null |
| R-24 | Score changes | Next call returns new value |
| R-25 | MCP asked to check deliverability | Answers with Deliverability Score |
| X-1 | Any auto-pause path | No email account removed from a sequence; no prospect reassigned (release blocker) |

## 10. Unknowns

| ID | Question | Status |
|---|---|---|
| Q1 | Does warm-up keep running while outreach is paused? If not, A4 can never fire | BLOCKING |
| Q2 | What window does the TrulyInbox score cover: recent or all history? | BLOCKING |
| Q3 | Default limit from the real spread of scores | Use 80 until answered |
| Q4 | Score refresh cadence; check cadence; minimum warm-up sample before acting | Assume daily check; ask |
| Q5 | In multi-sender sequences, do prospects tied to a paused account wait? | Verify in scheduler code before building waiting counts |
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
