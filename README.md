# Dream Infinity

**Side project** · Source under review

Explore connections between entries in a personal dream journal using a local client and server.

[Current scope](docs/STATUS.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

## Try a small example

Start with [`packages/server/src/config.ts`](packages/server/src/config.ts).

Use two fictional entries. Inspect stored fields and test backup and deletion in a separate workspace. Keep the UI and API bound to loopback.

## Scope and data

Use fictional entries for evaluation. The server defaults to loopback. Confirm where journal data persists before entering anything personal.

Use fictional inputs in a separate workspace. Keep credentials, personal data, exports and backups outside the checkout.

## Check the source

Use Node 24.18 or a compatible later 24.x release and `pnpm@9.0.0`. See [package scripts](package.json) for the full command list. Start in a clean checkout at the repository root.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm -r run build
```

The workspace build checks the client and server packages. The `coverage` runner is absent from this checkout. Record test results by package and leave the overall coverage percentage unreported until the runner is available.

These checks cover selected components. See [validation boundaries](docs/STATUS.md) before using the results to assess a release.

## License

[Source-available evaluation](LICENSE) applies to the original project material. Third-party components retain their own terms.
