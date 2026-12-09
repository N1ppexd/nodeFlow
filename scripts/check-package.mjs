// Type-checks a consumer of the built package (run after `npm run build`): every entry point must
// expose its public API through the `exports` map, the way an installed copy is resolved.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { name } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const dir = mkdtempSync(join(tmpdir(), 'nodeflow-package-'));
try {
  const link = join(dir, 'node_modules', name);
  mkdirSync(dirname(link), { recursive: true });
  symlinkSync(root, link, 'dir');
  for (const types of ['react', 'react-dom']) {
    mkdirSync(join(dir, 'node_modules', '@types'), { recursive: true });
    symlinkSync(join(root, 'node_modules', '@types', types), join(dir, 'node_modules', '@types', types), 'dir');
  }
  writeFileSync(join(dir, 'consumer.ts'), `
import type { GraphData, NodeGraphHandle, FlowChartHandle } from '${name}';
import { NodeGraph, FlowChart, ForceEditor, FlowEditor, parseText, parseMermaid, ROOT_KIND } from '${name}';
import { NodeGraph as G, ForceEditor as GE, parseText as gp, type GraphData as GD } from '${name}/graph';
import { FlowChart as F, FlowEditor as FE, layeredLayout, parseDot, type GraphData as FD } from '${name}/flowchart';
const data: GraphData = parseText('A -> B');
const same: [GD, FD] = [data, data];
export const all = [NodeGraph, FlowChart, ForceEditor, FlowEditor, parseMermaid, ROOT_KIND, G, GE, gp, F, FE, layeredLayout, parseDot, same];
export type Handles = [NodeGraphHandle, FlowChartHandle];
`);
  const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc');
  // A missing export is an error, so a broken types path fails the check.
  execFileSync(process.execPath, [tsc, '--ignoreConfig', 'consumer.ts', '--noEmit', '--strict', '--jsx', 'react-jsx',
    '--target', 'ES2022', '--module', 'ESNext', '--moduleResolution', 'bundler', '--lib', 'ES2022,DOM'],
    { cwd: dir, stdio: 'inherit' });
  console.log(`${name}: every entry point's types resolve.`);
} catch {
  console.error(`${name}: the built package's types are broken (see the errors above).`);
  process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
