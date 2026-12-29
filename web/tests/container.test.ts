// What the page's build reads has to be in the container, or it fails only when somebody deploys it.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('copies every folder into the container that the build of the page takes a number from', () => {
  const build = readFileSync('numbers.mjs', 'utf8') + readFileSync('build.mjs', 'utf8');
  const docker = readFileSync('../Dockerfile', 'utf8');
  const sent = readFileSync('../.dockerignore', 'utf8');
  const folders = [...build.matchAll(/join\(\s*WEB,\s*'\.\.',\s*((?:'[\w.-]+',?\s*)+)\)/g)].map((m) =>
    [...m[1]!.matchAll(/'([\w.-]+)'/g)].map((part) => part[1]!),
  );
  expect(folders.length).toBeGreaterThan(3);
  for (const folder of folders) {
    const path = folder.join('/');
    const copied = [...docker.matchAll(/^COPY (\S+) \/src\/(\S+)$/gm)].filter((m) => m[1] === m[2]).map((m) => m[1]!);
    expect(
      copied.some((from) => path === from || path.startsWith(`${from}/`)),
      `${path} in the Dockerfile`,
    ).toBe(true);
    expect(sent).toContain(`!${folder[0]}`);
  }
});
