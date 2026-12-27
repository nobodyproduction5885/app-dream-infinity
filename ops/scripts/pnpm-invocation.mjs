export function resolvePnpmInvocation(
  args,
  env = process.env,
  platform = process.platform,
  execPath = process.execPath,
) {
  if (env.npm_execpath) {
    return {
      command: execPath,
      args: [env.npm_execpath, ...args],
      options: {},
    };
  }

  return {
    command: 'pnpm',
    args,
    options: {
      shell: platform === 'win32',
    },
  };
}
