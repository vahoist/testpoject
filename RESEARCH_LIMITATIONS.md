# Research and GitHub workflow limitations

Date: 2026-12-18

## Verification limits

- The research browser could not open the live UkraineAlarm Swagger page or Siren JSON endpoint. I used the maintained generated API client documentation and wrapper repository for documented capabilities and limits. Actual endpoint uptime, response headers/CORS, and terms should be checked from a deployment.
- I could not inspect repository Settings, Pages configuration, Actions run results, or the production site's runtime status.
- The `gh` GitHub CLI is not installed, and no GitHub PR integration is connected in this environment. Git over SSH is configured, so the branch and commit were pushed successfully. The browser tool cannot open the authenticated GitHub compare/PR page, so I could not create the PR or merge it. The repository's PR creation link is https://github.com/vahoist/testpoject/compare/master...research-github-pages-and-data-source-review?expand=1 .
- The workspace's initial filesystem policy exposed `.git` as read-only. The requested branch creation required Git metadata writes and succeeded after the approved escalation. The active branch is `research-github-pages-and-data-source-review`.

## Work not verified

No local test/build, browser/device test, source outage test, Pages deployment, PR, or merge is claimed as complete. PR creation and merge are blocked by the missing authenticated GitHub UI/API capability, not by the repository branch. The research/docs change should be reviewed and tested through the repository's normal GitHub Actions PR checks once the PR is created using the link above.
