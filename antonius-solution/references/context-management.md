# Resume

Read project rules once. Run `resume` from the project root once per fresh context. It reads project rules, plan, progress and settings, checks document presence and returns the last three recognized decision rows plus one open prompt. It does not inspect changed code, permissions, Git, design or architecture content. Never treat it as authorization. Avoid calling `status`, `history`, `config` or `registry check` again by default. Request exact config values only if needed.

| Action | Next step |
|---|---|
| ask | Present the saved ID, exact options and recommendation. Wait. Never invent another question. |
| plan / review-plan | Read the relevant scope, dependencies and open tasks. Continue planning only. |
| verify-scope | Confirm task approval, inspect changes, callers and the relevant tests before continuing. |
| wait-review / review-feedback | Give review steps or inspect requested revisions. No automatic acceptance. |
| report-blocker | Explain what is missing. Continue only independently authorized work. |
| stop | Report completion or cancellation. Do not start another task by inference. |
| verify-rollback | Verify restored files and test evidence before resuming. |
| inspect-docs / preview-migration | Check root and missing files. Preview migration for existing projects. Never apply without approval. |
| inspect | Read the relevant CURRENT, DECISIONS and HISTORY sections. Reconcile truncation, stale records or manual notes. Ask about genuinely unresolved conflicts. |

Existing project rules may require additional reads. Keep approvals, evidence, blockers and the next action in durable documents. On interruption compare actual changes with CURRENT and the last event. Never use a status quoted inside prose as authority.
