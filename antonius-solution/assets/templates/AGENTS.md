# Project instructions · Antonius-solution 1.1.0
- Use Thai for discussion and decisions. Write English code and section labels with Thai rationale. Operate only inside this project. Do not create external test projects.
- Start with docs/Main_Progress.md → CURRENT. Consult docs/Main_Plan.md for scope and approvals, docs/Main_Design.md for behavior and UI, docs/Main_Architecture.md for boundaries, commands, permissions and reusable code. Verify against current files. Ask about unresolved requirements before implementing them. Do not rewrite decisions to fit an implementation.
- Plan first. Use approved foundations and complete vertical feature slices. Reuse before creating. Separate responsibilities. Preserve unrelated edits. Avoid new dependencies, infrastructure and behavior without approval.
- Extend file-based tests. Run safe development checks and local API tests only within approved resources. Reuse running services. Do not manually operate a browser. Hand off UX/UI and final acceptance to the user.
- Keep secrets out of reports. No automatic Git changes, deployments or destructive database operations. Respect existing permissions.
- Maintain all affected docs. Record meaningful changes, tests, blockers and next action. Ready for Review until user acceptance. With no skill available maintain docs manually. For conflicting or missing state, inspect first and ask only about unresolved choices.
- Never silently change the skill version or replace project-specific rules.
- Use status and config on entry. When helpers are available use checkpoint on start, progress for meaningful steps and finish at a task boundary. Inspect unresolved dependencies. Do not assume another contributor's uncommitted changes are part of this task.
