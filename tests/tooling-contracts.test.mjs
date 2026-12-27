import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolvePnpmInvocation } from '../ops/scripts/pnpm-invocation.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function readPackageJson(relativePath) {
  const contents = await readFile(path.join(repoRoot, relativePath), 'utf8');
  return JSON.parse(contents);
}

describe('tooling contracts', () => {
  it('runs typechecking across workspace projects', async () => {
    const rootPackage = await readPackageJson('package.json');

    expect(rootPackage.scripts.typecheck).toBe('pnpm -r --parallel run typecheck');
  });

  it('declares the React type packages required by the UI build', async () => {
    const uiPackage = await readPackageJson('packages/ui/package.json');

    expect(uiPackage.devDependencies).toMatchObject({
      '@types/react': '18.2.79',
      '@types/react-dom': '18.2.25',
    });
  });

  it('does not override the official React types with local shims', () => {
    expect(existsSync(path.join(repoRoot, 'packages/ui/types/react.d.ts'))).toBe(false);
    expect(existsSync(path.join(repoRoot, 'packages/ui/types/react-dom.d.ts'))).toBe(false);
  });

  it('keeps the UI TypeScript config stable under Next.js builds', async () => {
    const uiTsconfig = JSON.parse(
      await readFile(path.join(repoRoot, 'packages/ui/tsconfig.json'), 'utf8'),
    );

    expect(uiTsconfig.compilerOptions).toMatchObject({
      incremental: true,
      isolatedModules: true,
      plugins: [{ name: 'next' }],
    });
    expect(uiTsconfig.include).toContain('.next/types/**/*.ts');
    expect(uiTsconfig.exclude).toContain('node_modules');
  });

  it('labels the document as a private local journal', async () => {
    const layout = await readFile(path.join(repoRoot, 'packages/ui/app/layout.tsx'), 'utf8');

    expect(layout.includes('Dream Network')).toBe(false);
    expect(layout.includes('shared INFINITY network')).toBe(false);
    expect(layout.includes('Private Local Journal')).toBe(true);
  });

  it('keeps workspace sources and the committed coverage summary visible to git hooks', () => {
    for (const relativePath of [
      '.dockerignore',
      'packages/server/src/index.ts',
      'packages/ui/app/page.tsx',
      'packages/ui/lib/api-client.ts',
      'ops/reports/coverage/coverage-summary.json',
    ]) {
      const result = spawnSync('git', ['check-ignore', '--quiet', '--no-index', relativePath], {
        cwd: repoRoot,
      });

      expect(result.status).toBe(1);
    }
  });

  it('ignores local SQLite databases and their sidecars', () => {
    for (const extension of ['db', 'sqlite', 'sqlite3']) {
      for (const suffix of ['', '-wal', '-shm', '-journal']) {
        const relativePath = `tmp/fictional-journal.${extension}${suffix}`;
        const result = spawnSync('git', ['check-ignore', '--quiet', '--no-index', relativePath], {
          cwd: repoRoot,
        });

        expect(result.status, relativePath).toBe(0);
      }
    }
  });

  it('ignores generated TypeScript build caches', () => {
    const result = spawnSync(
      'git',
      ['check-ignore', '--quiet', '--no-index', 'packages/ui/tsconfig.tsbuildinfo'],
      { cwd: repoRoot },
    );

    expect(result.status).toBe(0);
  });

  it('excludes host dependencies and build outputs from Docker contexts', async () => {
    const dockerIgnore = (await readFile(path.join(repoRoot, '.dockerignore'), 'utf8')).split(
      /\r?\n/,
    );

    expect(dockerIgnore).toContain('.git');
    expect(dockerIgnore).toContain('**/node_modules');
    expect(dockerIgnore).toContain('**/.next');
    expect(dockerIgnore).toContain('**/dist');
    expect(dockerIgnore).toContain('ops/docker-runtime.log');

    for (const extension of ['db', 'sqlite', 'sqlite3']) {
      for (const suffix of ['', '-wal', '-shm', '-journal']) {
        expect(dockerIgnore).toContain(`**/*.${extension}${suffix}`);
      }
    }
  });

  it('uses frozen lockfile installs in both Docker images', async () => {
    for (const dockerfile of ['ops/server.Dockerfile', 'ops/ui.Dockerfile']) {
      const contents = await readFile(path.join(repoRoot, dockerfile), 'utf8');

      expect(contents).toContain('RUN pnpm install --frozen-lockfile && pnpm -r build');
      expect(contents).not.toContain('RUN pnpm i && pnpm -r build');
    }
  });

  it('keeps Docker host publication private while allowing service networking', async () => {
    const compose = await readFile(path.join(repoRoot, 'ops/docker-compose.yml'), 'utf8');
    const uiDockerfile = await readFile(path.join(repoRoot, 'ops/ui.Dockerfile'), 'utf8');
    const uiPackage = await readPackageJson('packages/ui/package.json');

    expect(compose).toContain("ports: ['127.0.0.1:9191:9191']");
    expect(compose).toContain("ports: ['127.0.0.1:3400:3400']");
    expect(compose).toContain('SERVER_HOST: 0.0.0.0');
    expect(compose).toContain("SERVER_LOGGER: 'false'");
    expect(compose).toContain("SERVER_SEED: 'false'");
    expect(compose).toContain('DREAM_DB_PATH: /data/dream-infinity.sqlite');
    expect(compose).toContain('volumes: [dream-data:/data]');
    expect(compose).toContain('dream-data:');
    expect(compose).toContain('API_TARGET: http://server:9191');
    expect(uiPackage.scripts.dev).toBe('next dev -H 127.0.0.1 -p 3400');
    expect(uiDockerfile).toContain('CMD ["pnpm","exec","next","dev","-H","0.0.0.0","-p","3400"]');
  });

  it('uses the Husky v9 hook runner without deprecated bootstraps', async () => {
    const preCommit = await readFile(path.join(repoRoot, '.husky/pre-commit'), 'utf8');
    const commitMessage = await readFile(path.join(repoRoot, '.husky/commit-msg'), 'utf8');

    expect(preCommit.includes('_/husky.sh')).toBe(false);
    expect(preCommit.trim()).toBe('pnpm lint-staged');
    expect(commitMessage.includes('_/husky.sh')).toBe(false);
    expect(commitMessage.trim()).toBe('pnpm exec commitlint --edit "$1"');
  });

  it('uses the lifecycle pnpm CLI through Node when available', () => {
    expect(
      resolvePnpmInvocation(
        ['--version'],
        { npm_execpath: 'C:\\tools\\pnpm.cjs' },
        'win32',
        'C:\\tools\\node.exe',
      ),
    ).toEqual({
      command: 'C:\\tools\\node.exe',
      args: ['C:\\tools\\pnpm.cjs', '--version'],
      options: {},
    });
  });

  it('uses a shell fallback for pnpm on Windows', () => {
    expect(resolvePnpmInvocation(['--version'], {}, 'win32', 'node')).toEqual({
      command: 'pnpm',
      args: ['--version'],
      options: { shell: true },
    });
  });
});
