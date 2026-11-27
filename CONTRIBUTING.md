# Contributing

Bug reports, fixes and ideas are welcome. Report security problems privately, as described in [SECURITY.md](SECURITY.md), not in a public issue.

## Set up

You need Node.js 22 or newer and Python 3.

```bash
npm ci
npm test
```

## Make a change

1. Edit the source, never the built files. The table under [Verify it yourself](README.md#verify-it-yourself) shows which is which.
2. Rebuild:

   ```bash
   npm run build:vendor
   npm run build:all
   ```

3. Run `npm test`.
4. Commit the source and the rebuilt files together. CI fails if they differ.
5. Open a pull request that says what changed and how you checked it.

## Rules

- Never commit a key, a recovery phrase or an `.env` file.
- A contract change needs tests. Vaults that are already deployed do not change.
- Do not describe something as finished, tested or audited unless it is.
