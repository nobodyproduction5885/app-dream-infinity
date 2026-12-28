# Dream Infinity · Current scope

Explore connections between entries in a personal dream journal using a local client and server.

Use fictional entries for evaluation. The server defaults to loopback. Confirm where journal data persists before entering anything personal.

## Validation boundaries

Start with the [source instructions](../README.md) and the [example or implementation](../packages/server/src/config.ts). Compare the observed result with the expected behavior before relying on it.

Run `python scripts/check-public-source.py` with Python 3.10 or later for an offline link and inventory check. It does not install dependencies, start a service or validate application behavior.

## Roadmap and limits

The status labels below come from source or project notes. A TODO records an idea without a delivery date or commitment.

- **Source TODO** · (info) Derive this definition from a central declaration once we add a CLI package. [Source](../packages/server/src/node-globals.d.ts)
- **Source TODO** · (info) Swap to Fastify's official `@fastify/cors` plugin once migration plans settle. [Source](../packages/server/src/types/fastify-cors.d.ts)
- **Source TODO** · (info) Fold this shim into a shared test typing package once multiple services need it. [Source](../packages/server/src/types/globals.d.ts)
- **Source TODO** · (info) Replace with the official `uuid` types once pnpm workspaces converge on a shared depset. [Source](../packages/server/src/types/uuid.d.ts)

## Test references

- [`tests/api-client.test.ts`](../tests/api-client.test.ts)
- [`tests/cors.test.ts`](../tests/cors.test.ts)
- [`tests/coverage-runtime.test.ts`](../tests/coverage-runtime.test.ts)

## Reporting results

Record the commit, operating system, tool versions, exact command and observed output. Distinguish source checks from interactive use, installation and release qualification. Mark checks that require unavailable inputs as unverified.

## Validating a journal entry

Use an isolated journal with a fictional title, a brief description and a partial set of tags. A vector such as `{"Water": 2}` may omit other categories. Reject unknown categories and non-numeric values. Keep raw request details out of shared logs. Recheck native dependency tooling before packaging the server.
