# Decisions

During brainstorming keep decisions in chat. When planning is authorized, carry over explicitly confirmed choices with dates and scope. Never create a decision record for an unanswered suggestion. An open question may be saved as Pending. Keep confirmed decisions distinct from approval to code.

## Ask
One consequential question per turn. Use D-01, D-02 and so on, assigned before asking. Preserve existing IDs. Describe a real workflow or example. Show two viable options with a benefit and cost each. Include C if there is a meaningful third path. Recommend a letter and explain why. Identify concrete downstream impact when relevant. No filler option, long recap or full roadmap per question.

For initialized projects in Planning, use the installed CLI from the target root. Pass text as literal arguments, never evaluate user text as shell. Use one short line per field (140 characters maximum, no pipes, angle brackets or backslashes).

```text
decision ask D-03 "ใครยืนยันผลต่างจากการตรวจนับ" B "ตรวจสอบย้อนหลังได้" "ผู้ตรวจปรับเอง เร็วแต่ขาดการทวน" "คนที่สองอนุมัติ มีคนทวนแต่ต้องรอ"
```

Display the returned pending question and its option letters in order. Keep its revision with the tool result, not in the user-facing question. The recommendation is not a selection.

## Answer
Accept a single letter only after the user has seen the exact pending question in this conversation. Case is immaterial. For a new session re-show it first. If scope, conditions or options changed, clarify the difference. Never convert a conditional reply into a bare approval.

```text
decision answer D-03 b REVISION --confirm
```

Use the **shown** revision. Never retry a stale answer with a new revision. Report the confirmed ID and choice in Thai. Ask the next unresolved question only. No duplicate progress entry for the same event. Update affected design, scope and technical rules separately.

## Exceptions
For legacy, custom or complex decisions, review the relevant plan rows and record manually when authorized. Keep scope, actual user rationale if given, date and links to replaced IDs. Never overwrite confirmed history. For a changed rule retain the old row, add a superseding decision and check dependent tasks. Reconcile any mismatched receipts, multiple open choices or interrupted saves before proceeding. Do not rewrite user data simply to enable the CLI.
