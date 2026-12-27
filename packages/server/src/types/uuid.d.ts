/**
 * Local declaration for the `uuid` package. The project only relies on the v4 factory at runtime,
 * so we keep the surface lean to avoid pulling in heavy transitive typings when running inside the
 * test container.
 */
declare module 'uuid' {
  /** Generates a random RFC4122 version 4 identifier. */
  export function v4(): string;
}

// TODO - (info) Replace with the official `uuid` types once pnpm workspaces converge on a shared depset.
