// Compiles every tests/*.test.ts (and what they import) to a temp folder and runs each one.
// Usage: npm test            (all tests)
//        npm test -- gesture (only test files whose name contains "gesture")
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const filters = process.argv.slice(2);
const tests = readdirSync(join(root, 'tests'))
  .filter(f => f.endsWith('.test.ts') && (!filters.length || filters.some(s => f.includes(s))))
  .sort();
if (!tests.length) {
  console.error(`No test files match: ${filters.join(', ')}`);
  process.exit(1);
}

// Outside the project, so the compiled CommonJS isn't read as ES modules by package.json's "type": "module"
const out = mkdtempSync(join(tmpdir(), 'nodeflow-tests-'));
let failed = 0;
try {
  const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc');
  execFileSync(process.execPath, [tsc, '--ignoreConfig', ...tests.map(t => join('tests', t)),
    '--target', 'ES2022', '--module', 'commonjs', '--moduleResolution', 'bundler', '--lib', 'ES2022,DOM',
    '--strict', '--skipLibCheck', '--rootDir', '.', '--outDir', out], { cwd: root, stdio: 'inherit' });
  for (const t of tests) {
    try {
      execFileSync(process.execPath, [join(out, 'tests', t.replace(/\.ts$/, '.js'))], { cwd: root, stdio: 'inherit' });
    } catch {
      failed++;
      console.error(`FAILED: ${t}`);
    }
  }
} catch {
  console.error('Compiling the tests failed.');
  process.exitCode = 1;
} finally {
  rmSync(out, { recursive: true, force: true });
}
if (failed) {
  console.error(`${failed} of ${tests.length} test files failed.`);
  process.exitCode = 1;
} else if (!process.exitCode) {
  console.log(`All ${tests.length} test files passed.`);
}
