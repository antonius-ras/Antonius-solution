# Antonius-solution development

This is the source repository for a distributed skill. Edit the package in `antonius-solution/`. Never run project initialization, migration or registry writes on the distribution itself. The five documents here describe development of the package. The files under `assets/templates` are for downstream projects.

Read `docs/Main_Progress.md` and the relevant plan first. Keep changes project-local and dependency-free on Node 20+. Use Thai for user-facing explanations. Prefer the existing modules and test file. Run `node --test antonius-solution/scripts/tests/cli.test.mjs`. Generate disposable fixtures only under `scripts/tests/.run-*/` inside the package. Keep unrelated files, credentials and user edits out of commits. Preserve customer prose and IDs across upgrades. Never infer scope, acceptance, Git authorization or performance from a model answer.
