/**
 * Bare-bones declaration for the Vitest globals used across legacy suites. The project started
 * without full type coverage, so we maintain a lightweight shim until the shared test tooling is
 * replaced with Vitest's native types.
 */
declare module 'vitest' {
  type TestHandler = () => void | Promise<void>;

  interface MockFn<TArgs extends unknown[] = unknown[], TReturn = unknown> {
    (...args: TArgs): TReturn;
    mock: {
      calls: TArgs[];
      results: { value: unknown }[];
    };
    mockReturnValue(value: TReturn): MockFn<TArgs, TReturn>;
  }

  interface Vi {
    fn<TArgs extends unknown[] = unknown[], TReturn = unknown>(
      implementation?: (...args: TArgs) => TReturn,
    ): MockFn<TArgs, TReturn>;
    spyOn<T extends object, K extends keyof T>(object: T, method: K): MockFn;
    mock: Vi['fn'];
  }

  interface Matchers<T> {
    toBe(expected: T): void;
    toEqual(expected: T): void;
    toBeCloseTo(expected: number, precision?: number): void;
    toHaveLength(expected: number): void;
    toBeGreaterThan(expected: number): void;
    toBeGreaterThanOrEqual(expected: number): void;
    toBeNull(): void;
    toBeDefined(): void;
    toBeUndefined(): void;
    toContain(expected: unknown): void;
    toThrow(expected?: string | RegExp): void;
    toThrowError(expected?: unknown): void;
    toBeInstanceOf(expected: object): void;
    toMatchObject(expected: Partial<T>): void;
    toHaveBeenCalled(): void;
    toHaveBeenCalledOnce(): void;
    toHaveBeenCalledTimes(expected: number): void;
    toHaveBeenCalledWith(...args: unknown[]): void;
    not: Matchers<T>;
  }

  interface Expect {
    <T>(actual: T): Matchers<T>;
    any(constructor: StringConstructor): string;
    any(constructor: NumberConstructor): number;
    any(constructor: BooleanConstructor): boolean;
    any<T>(constructor: new (...args: unknown[]) => T): T;
    stringContaining(expected: string): string;
    objectContaining<T extends object>(expected: Partial<T>): T;
  }

  export const expect: Expect;
  export const vi: Vi;
  export function describe(name: string, handler: TestHandler): void;
  export function it(name: string, handler: TestHandler, timeout?: number): void;
  export function beforeEach(handler: TestHandler): void;
  export function afterAll(handler: TestHandler): void;
  export function afterEach(handler: TestHandler): void;
}

// TODO - (info) Drop this shim once Vitest's global types compile cleanly under the workspace tsconfig.
