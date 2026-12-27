/**
 * Minimal ambient declaration for the Node.js {@link process} global used inside our server
 * integration tests. Vitest executes in an esm-only sandbox which does not expose the usual
 * type definitions, so we stub the properties we rely on without dragging in the entire `@types`
 * surface.
 */
declare const process: {
  /** Mapping of environment variables available to the process. */
  env: Record<string, string | undefined>;
  /** Terminates the process with the provided exit code. */
  exit: (code?: number) => never;
};

// TODO - (info) Fold this shim into a shared test typing package once multiple services need it.
