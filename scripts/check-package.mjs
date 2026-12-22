// Type-checks a consumer of the built package (run after `npm run build`): every entry point must
// expose its public API through the `exports` map, the way an installed copy is resolved, for bundlers
// and for Node's own resolution from both an ES module and a CommonJS file.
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
  const consumer = `
import type { GraphData, NodeGraphHandle, FlowChartHandle } from '${name}';
import { NodeGraph, FlowChart, ForceEditor, FlowEditor, parseText, parseMermaid, ROOT_KIND } from '${name}';
import { NodeGraph as G, ForceEditor as GE, parseText as gp, type GraphData as GD } from '${name}/graph';
import { FlowChart as F, FlowEditor as FE, layeredLayout, parseDot, type GraphData as FD } from '${name}/flowchart';
import { ClassDiagram, UseCaseDiagram, StateDiagram, ActivityDiagram, SequenceDiagram, UmlEditor, mountUml, UML_KINDS, type UmlType, type UmlDiagramHandle, type SequenceDiagramHandle, type GraphData as UD } from '${name}/uml';
import { graphFormatPrompt, loadFromAIText, type AIGraphType } from '${name}/ai';
const prompt: string = graphFormatPrompt('mindmap' satisfies AIGraphType);
const data: GraphData = parseText('A -> B');
const same: [GD, FD, UD] = [data, data, data];
const uml: UmlType = 'class' satisfies AIGraphType;
export const all = [NodeGraph, FlowChart, ForceEditor, FlowEditor, parseMermaid, ROOT_KIND, G, GE, gp, F, FE, layeredLayout, parseDot, ClassDiagram, UseCaseDiagram, StateDiagram, ActivityDiagram, SequenceDiagram, UmlEditor, mountUml, UML_KINDS[uml], same, prompt, loadFromAIText];
export type Handles = [NodeGraphHandle, FlowChartHandle, UmlDiagramHandle, SequenceDiagramHandle];
`;
  const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc');
  const modes = [
    { label: 'bundler', file: 'consumer.ts', args: ['--module', 'ESNext', '--moduleResolution', 'bundler'] },
    { label: 'nodenext, ES module', file: 'consumer.mts', args: ['--module', 'nodenext', '--moduleResolution', 'nodenext'] },
    { label: 'nodenext, CommonJS', file: 'consumer.cts', args: ['--module', 'nodenext', '--moduleResolution', 'nodenext'] },
  ];
  const broken = [];
  for (const mode of modes) {
    writeFileSync(join(dir, mode.file), consumer);
    try {
      // A missing export or an unresolvable import is an error, so a broken types path fails the check.
      execFileSync(process.execPath, [tsc, '--ignoreConfig', mode.file, '--noEmit', '--strict', '--jsx', 'react-jsx',
        '--target', 'ES2022', '--lib', 'ES2022,DOM', ...mode.args], { cwd: dir, stdio: 'inherit' });
    } catch {
      broken.push(mode.label);
    }
  }
  if (broken.length) {
    console.error(`${name}: the built package's types are broken for ${broken.join('; ')} (see the errors above).`);
    process.exitCode = 1;
  } else {
    console.log(`${name}: every entry point's types resolve (${modes.map(m => m.label).join('; ')}).`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
