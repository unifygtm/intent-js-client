const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, readdirSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const dir = mkdtempSync(join(tmpdir(), 'intent-pack-'));
try {
  // Prepack checks the build against its inputs. Also check what pnpm ships.
  execFileSync(
    process.execPath,
    [process.env.npm_execpath, 'pack', '--pack-destination', dir],
    { stdio: 'inherit' },
  );
  const [archive] = readdirSync(dir);
  execFileSync('tar', ['-xzf', join(dir, archive), '-C', dir]);
  const root = join(dir, 'package');
  const pkg = require(join(root, 'package.json'));
  assert.equal(pkg.license, 'MIT');

  const license = readFileSync('LICENSE', 'utf8');
  const notices = readFileSync('THIRD_PARTY_NOTICES', 'utf8');
  assert.equal(readFileSync(join(root, 'LICENSE'), 'utf8'), license);
  assert.equal(readFileSync(join(root, 'THIRD_PARTY_NOTICES'), 'utf8'), notices);

  for (const file of [pkg.main, pkg.module, './dist/js/browser/index.min.js']) {
    const js = readFileSync(join(root, file), 'utf8');
    assert(js === readFileSync(file, 'utf8'), `Unexpected contents of ${file}`);
    for (const text of [license, notices, 'js-cookie v3.0.5 | MIT']) {
      assert.equal(
        js.split(text).length,
        2,
        `Missing or duplicate notice in ${file}`,
      );
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
