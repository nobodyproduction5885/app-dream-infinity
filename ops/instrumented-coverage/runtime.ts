interface CoverageFileState {
  file: string;
  functionCount: number;
  hits: number[];
}

export function createCoverageRegistry() {
  const files = new Map<string, { functionCount: number; hits: Set<number> }>();

  function registerFile(file: string, functionCount: number): string {
    const normalizedFile = file.replaceAll('\\', '/');
    const current = files.get(normalizedFile) ?? { functionCount: 0, hits: new Set<number>() };
    current.functionCount = Math.max(current.functionCount, functionCount);
    files.set(normalizedFile, current);
    return normalizedFile;
  }

  function recordFunctionHit(file: string, functionId: number): void {
    const current = files.get(file);
    if (current) {
      current.hits.add(functionId);
    }
  }

  function snapshot(): CoverageFileState[] {
    return [...files.entries()]
      .map(([file, state]) => ({
        file,
        functionCount: state.functionCount,
        hits: [...state.hits].sort((a, b) => a - b),
      }))
      .sort((a, b) => a.file.localeCompare(b.file));
  }

  return {
    registerFile,
    recordFunctionHit,
    snapshot,
  };
}

const registry = createCoverageRegistry();

export const registerFile = registry.registerFile;
export const recordFunctionHit = registry.recordFunctionHit;
export const snapshotCoverage = registry.snapshot;
