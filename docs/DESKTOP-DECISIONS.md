# The desktop job: decisions

Every call made without asking, newest last. The job is docs/DESKTOP-PROMPT.md, where it is now docs/DESKTOP-PROGRESS.md. Clients are never named here and no amount of theirs is written down.

## Part 1

1. No picture came with the prompt, so the text is the whole design.
2. The password is read from ADMIN_PASSWORD on every sign in and a missing, empty or blank one is a 500 that names the variable, the same way a missing SESSION_SECRET is. It is asked before the limiter, so nothing is counted against anyone while it is missing.
3. security-test signs in with a password it makes up on each run, and fails if any tracked file sets one again. The old value is still in the git history of a repository GitHub lists as public. Rewriting history is not something this job does on its own: the value must never be used again, and the repository should be made private.
