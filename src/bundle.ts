/// <reference types="node" />

import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildSync, type Format, type Metafile } from 'esbuild';

import packageJson from '../package.json';

interface PackageInfo {
  name: string;
  version: string;
  license: string;
}

function thirdPartyNotices(metafile: Metafile): string {
  const roots = new Set<string>();
  for (const output of Object.values(metafile.outputs)) {
    for (const [input, { bytesInOutput }] of Object.entries(output.inputs)) {
      if (
        !bytesInOutput ||
        input === 'package.json' ||
        input.startsWith('src/')
      ) {
        continue;
      }

      // Match the innermost package, including scoped names and pnpm paths.
      const root = input.match(/^(?:.*\/)?node_modules\/(?:@[^/]+\/)?[^/]+/);
      assert(root, `Cannot identify the package contributing ${input}`);
      roots.add(root[0]);
    }
  }

  const attributions = new Map<string, Set<string>>();
  for (const root of roots) {
    const { name, version, license }: PackageInfo = JSON.parse(
      readFileSync(join(root, 'package.json'), 'utf8'),
    );
    assert(name && version && license, `Incomplete package metadata in ${root}`);

    const files = readdirSync(root).filter((file) =>
      /^(license|notice)(\..*)?$/i.test(file),
    );
    assert(
      files.some((file) => /^license/i.test(file)),
      `No license for ${name}`,
    );
    for (const file of files) {
      const text = readFileSync(join(root, file), 'utf8').trim();
      assert(text, `Empty legal text in ${root}/${file}`);
      const packages = attributions.get(text) ?? new Set<string>();
      packages.add(`${name}@${version} (${license})`);
      attributions.set(text, packages);
    }
  }

  const notices = Array.from(attributions, ([text, packages]) =>
    [Array.from(packages).sort().join('\n'), text].join('\n\n'),
  );
  assert(notices.length, 'No bundled packages found');
  return notices.sort().join('\n\n') + '\n';
}

export function buildBundle(entry: string, outfile: string, format: Format) {
  const { metafile, outputFiles } = buildSync({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    platform: 'browser',
    target: ['es6'],
    outfile,
    format,
    external: Object.keys(packageJson.devDependencies),
    legalComments: 'eof',
    metafile: true,
    write: false,
  });

  const license = readFileSync('LICENSE', 'utf8');

  // Pin the complete Unify MIT text so a truncated license cannot pass a rebuild.
  assert.equal(
    createHash('sha256').update(license).digest('hex'),
    '2fac745d949a660fda824af699b32d6c38a0c8fd37acd462ec24aca885468549',
    'Expected the full Unify MIT license',
  );
  const notices = thirdPartyNotices(metafile);
  assert(!notices.includes('*/'), 'Cannot embed a comment terminator');
  const banner = `/*!\n${license}\n${notices}*/\n`;
  const javascript = banner + outputFiles[0].text;

  if (process.argv.includes('--check')) {
    assert.equal(packageJson.license, 'MIT');
    assert.equal(readFileSync('THIRD_PARTY_NOTICES', 'utf8'), notices);
    assert(readFileSync(outfile, 'utf8') === javascript, `Rebuild ${outfile}`);
    return;
  }

  mkdirSync(dirname(outfile), { recursive: true });
  writeFileSync('THIRD_PARTY_NOTICES', notices);
  writeFileSync(outfile, javascript);
}
