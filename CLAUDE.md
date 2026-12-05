# Working with Claude here

## Branches: sandbox, dev, main

Netlify charges 15 credits for every production deploy and nothing for
branch or preview deploys. About 590 pushes a month to `main` cost roughly
8,900 credits against 3,000 included, so `main` only moves in batches.

- **`main` is prod.** It is the only branch that makes a production deploy.
  Do not push or merge to it except to release (below).
- **`dev` is the integrated staging branch.** Land finished work here: push
  to `dev` or open PRs into it. It gets a free branch deploy to test on.
- **`sandbox` is for experiments.** Free branch deploy, may be reset to `dev`
  at any time. Nothing on it ships until it is merged into `dev`.
- **Release by merging `dev` into `main`**, one batch about once or twice a
  day. Before releasing, check other threads for ready work in this repo so
  it ships in one deploy.
- **Urgent fix?** When Eli says it is urgent or production is broken, merge
  `dev` (or the fix) to `main` right away and say so. Otherwise it waits for
  the batch.
- **Never push a lone tweak, docs change or fix-up to `main`.**
- **Unless the request says otherwise.** An explicit instruction beats this
  default.
- Netlify needs branch deploys on for `dev` and `sandbox` (Site configuration,
  then Build and deploy, then Branches and deploy contexts). Previews and
  branch deploys cost 0 credits.
