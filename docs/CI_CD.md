# Development and delivery rules

Work locally on one issue per feature/*, task/*, bugfix/* or hotfix/* branch.
Open a PR to `dev`. Only the lead, @deswandhi, merges to `dev` and `main`. Approval
must cover the current head commit. Lead-authored PRs use an audited owner exception.

1. A merge to `dev` runs all checks, builds one candidate and deploys it to the dev
   environment, where it is observed for at least 48 hours. Newer merges wait for a
   clean observation to finish.
2. Create `release/<name>` at the observed `dev` commit and open a PR to `main`. The
   lead approves after the observation. Use a merge commit, not squash.
3. A merge to `main` promotes the same image digests. Any other content on `main`,
   including a hotfix, needs a new observed candidate. Direct pushes never qualify.

Never commit production secrets, .env files, personal cloud keys or customer data.
VITE_* and NEXT_PUBLIC_* variables are public browser configuration.
Source publication requires full-history secret and confidentiality review.

## Activation status

Publishing and dev deployment start with the first merge to `dev` after the Delivery
workflow is added. Production deployment is not active until the host broker is
installed. A main push is not evidence of a live deployment.

GitHub Free private repositories do not have native protected branches. A separate
production authorization gate must enforce lead review before production delivery.
Source CI must never execute pull requests on the production self-hosted runner.
