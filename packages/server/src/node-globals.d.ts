/**
 * Runtime-facing variant of the Node.js {@link process} shim used by the server entry point. The
 * bundler intentionally avoids bundling the Node type hierarchy, so we provide the handful of
 * fields referenced at runtime to keep TypeScript compilation strict.
 */
declare const process: {
  /** Environment variables captured at startup. */
  env: Record<string, string | undefined>;
  /** Raw command line arguments forwarded to the process. */
  argv: string[];
  /** Terminates the process with the provided exit code. */
  exit: (code?: number) => never;
};

// TODO - (info) Derive this definition from a central declaration once we add a CLI package.
