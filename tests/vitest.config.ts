import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';
import { defineConfig } from 'vitest/config';
import 'vitest/coverage';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

/** Resolves workspace-relative paths to keep Vitest aliases concise. */
const resolveFromRoot = (...segments: string[]) => path.resolve(repoRoot, ...segments);
const useInstrumentedCoverage = process.env.USE_INSTRUMENTED_COVERAGE === '1';

function normalizeId(id: string): string {
  const [raw] = id.split('?');
  const clean = raw ?? id;
  return clean.replace(/\0.*$/u, '');
}

function shouldInstrument(id: string): boolean {
  const normalized = normalizeId(id);
  if (!normalized.endsWith('.ts') || normalized.endsWith('.d.ts')) {
    return false;
  }
  return /\/packages\/(core|server|shared)\/src\//u.test(normalized);
}

function instrumentModule(sourceText: string, filePath: string): string {
  if (sourceText.includes('@coverage/runtime')) {
    return sourceText;
  }

  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.ESNext,
    true,
    ts.ScriptKind.TS,
  );

  let functionCount = 0;
  let registerIdentifier: ts.Identifier | undefined;
  let hitIdentifier: ts.Identifier | undefined;
  let fileIdIdentifier: ts.Identifier | undefined;

  const transformer: ts.TransformerFactory<ts.SourceFile> = (context) => {
    const { factory } = context;
    registerIdentifier = registerIdentifier ?? factory.createUniqueName('__registerCoverage');
    hitIdentifier = hitIdentifier ?? factory.createUniqueName('__recordCoverageHit');
    fileIdIdentifier = fileIdIdentifier ?? factory.createUniqueName('__coverageFileId');

    const visitor: ts.Visitor = (node) => {
      if (
        (ts.isFunctionDeclaration(node) ||
          ts.isMethodDeclaration(node) ||
          ts.isGetAccessorDeclaration(node) ||
          ts.isSetAccessorDeclaration(node) ||
          ts.isFunctionExpression(node) ||
          ts.isArrowFunction(node)) &&
        node.body
      ) {
        const currentId = functionCount;
        functionCount += 1;

        const hitCall = factory.createExpressionStatement(
          factory.createCallExpression(hitIdentifier!, undefined, [
            fileIdIdentifier!,
            factory.createNumericLiteral(currentId),
          ]),
        );

        let body = node.body;
        if (ts.isBlock(body)) {
          body = factory.updateBlock(body, [hitCall, ...body.statements]);
        } else {
          const returnStatement = factory.createReturnStatement(body);
          body = factory.createBlock([hitCall, returnStatement], true);
        }

        if (ts.isFunctionDeclaration(node)) {
          return factory.updateFunctionDeclaration(
            node,
            node.modifiers,
            node.asteriskToken,
            node.name,
            node.typeParameters,
            node.parameters,
            node.type,
            body,
          );
        }

        if (ts.isMethodDeclaration(node)) {
          return factory.updateMethodDeclaration(
            node,
            node.modifiers,
            node.asteriskToken,
            node.name,
            node.questionToken,
            node.typeParameters,
            node.parameters,
            node.type,
            body,
          );
        }

        if (ts.isGetAccessorDeclaration(node)) {
          return factory.updateGetAccessorDeclaration(
            node,
            node.modifiers,
            node.name,
            node.parameters,
            node.type,
            body,
          );
        }

        if (ts.isSetAccessorDeclaration(node)) {
          return factory.updateSetAccessorDeclaration(
            node,
            node.modifiers,
            node.name,
            node.parameters,
            body,
          );
        }

        if (ts.isFunctionExpression(node)) {
          return factory.updateFunctionExpression(
            node,
            node.modifiers,
            node.asteriskToken,
            node.name,
            node.typeParameters,
            node.parameters,
            node.type,
            body,
          );
        }

        if (ts.isArrowFunction(node)) {
          return factory.updateArrowFunction(
            node,
            node.modifiers,
            node.typeParameters,
            node.parameters,
            node.type,
            node.equalsGreaterThanToken,
            body,
          );
        }
      }

      return ts.visitEachChild(node, visitor, context);
    };

    return (node) => ts.visitEachChild(node, visitor, context);
  };

  const result = ts.transform(sourceFile, [transformer]);
  const [transformedFile] = result.transformed;
  result.dispose();

  if (!transformedFile) {
    return sourceText;
  }

  const factory = ts.factory;
  const relativePath = path.relative(repoRoot, filePath);

  const importDecl = factory.createImportDeclaration(
    undefined,
    factory.createImportClause(
      false,
      undefined,
      factory.createNamedImports([
        factory.createImportSpecifier(
          false,
          factory.createIdentifier('registerFile'),
          registerIdentifier!,
        ),
        factory.createImportSpecifier(
          false,
          factory.createIdentifier('recordFunctionHit'),
          hitIdentifier!,
        ),
      ]),
    ),
    factory.createStringLiteral('@coverage/runtime'),
    undefined,
  );

  const registerStatement = factory.createVariableStatement(
    undefined,
    factory.createVariableDeclarationList(
      [
        factory.createVariableDeclaration(
          fileIdIdentifier!,
          undefined,
          undefined,
          factory.createCallExpression(registerIdentifier!, undefined, [
            factory.createStringLiteral(relativePath),
            factory.createNumericLiteral(functionCount),
          ]),
        ),
      ],
      ts.NodeFlags.Const,
    ),
  );

  const updatedStatements = factory.createNodeArray([
    importDecl,
    registerStatement,
    ...transformedFile.statements,
  ]);

  const updatedSourceFile = factory.updateSourceFile(transformedFile, updatedStatements);
  const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed });
  return printer.printFile(updatedSourceFile);
}

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: useInstrumentedCoverage
      ? [resolveFromRoot('tests/instrumented-coverage-setup.ts')]
      : [],
    coverage: {
      provider: 'v8',
      reportsDirectory: resolveFromRoot('coverage'),
      reporter: ['text', 'json-summary', 'lcov'],
      include: [
        'packages/core/src/**/*.ts',
        'packages/server/src/**/*.ts',
        'packages/shared/src/**/*.ts',
      ],
      exclude: ['**/*.d.ts', 'packages/**/src/**/__tests__/**', 'packages/server/src/index.ts'],
      thresholds: {
        lines: 85,
        statements: 85,
        functions: 85,
        branches: 80,
      },
    },
  },
  plugins: useInstrumentedCoverage
    ? [
        {
          name: 'workspace-coverage-instrumentation',
          enforce: 'pre',
          transform(code: string, id: string) {
            const normalized = normalizeId(id);
            if (!shouldInstrument(normalized)) {
              return null;
            }
            return { code: instrumentModule(code, normalized), map: null };
          },
        },
      ]
    : [],
  // # agent-safe-task: keep workspace aliases in sync with package entrypoints.
  resolve: {
    // TODO - (info) Hoist aliases into a shared helper once other tools need the mapping.
    alias: [
      { find: '@vitest/coverage-v8', replacement: 'vitest/dist/coverage.js' },
      {
        find: '@coverage/runtime',
        replacement: resolveFromRoot('ops/instrumented-coverage/runtime.ts'),
      },
      { find: '@infinity/shared', replacement: resolveFromRoot('packages/shared/src/index.ts') },
      {
        find: /^@infinity\/shared\/(.*)$/u,
        replacement: resolveFromRoot('packages/shared/src/$1'),
      },
      { find: '@infinity/core', replacement: resolveFromRoot('packages/core/src/index.ts') },
      { find: /^@infinity\/core\/(.*)$/u, replacement: resolveFromRoot('packages/core/src/$1') },
      {
        find: '@infinity/embedding',
        replacement: resolveFromRoot('packages/embedding/src/index.ts'),
      },
      {
        find: /^@infinity\/embedding\/(.*)$/u,
        replacement: resolveFromRoot('packages/embedding/src/$1'),
      },
      { find: '@infinity/server', replacement: resolveFromRoot('packages/server/src/index.ts') },
      {
        find: /^@infinity\/server\/(.*)$/u,
        replacement: resolveFromRoot('packages/server/src/$1'),
      },
      {
        find: '@infinity/datasets',
        replacement: resolveFromRoot('packages/datasets/src/index.ts'),
      },
      {
        find: /^@infinity\/datasets\/(.*)$/u,
        replacement: resolveFromRoot('packages/datasets/src/$1'),
      },
    ],
  },
});
