import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import ts from 'typescript';

async function sourceConstant(path, name, bindings = {}) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  for (const statement of ast.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (declaration.name.getText(ast) !== name) continue;
      const { outputText } = ts.transpileModule(`const value = ${declaration.initializer.getText(ast)};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } });
      return Function(...Object.keys(bindings), `${outputText}; return value;`)(...Object.values(bindings));
    }
  }
  throw new Error(`Missing ${name}`);
}
const helper = await readFile(new URL('../app/courses/code-walkthrough.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(helper, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } });
const { codeWithComments, walkthroughAnchors } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('正课验证命令使用编辑器标示的文件，项目关命令指向骨架中的测试', async () => {
  const support = await sourceConstant('../app/courses/python-framework/PythonCourseClient.tsx', 'supportByLevel', { referenceAnswers: {} });
  const registry = JSON.parse(await readFile(new URL('../config/stock-pytest.json', import.meta.url), 'utf8'));
  for (const [i, lesson] of Object.values(support).entries()) {
    const files = lesson.practiceFile ? [lesson.practiceFile] : Array.from(lesson.starter.matchAll(/^# ===== (.+?) =====$/gm), (match) => match[1]);
    const commandFiles = lesson.verifyCommand.match(/[\w./-]+\.py\b/g);
    assert.ok(commandFiles?.length);
    for (const name of commandFiles) assert.ok(files.includes(name), name);
    const target = registry[i];
    assert.equal(target.exerciseId, 'stock-pytest-' + String(i + 1).padStart(2, '0'));
    assert.equal(target.file, commandFiles[0]);
    assert.equal('python ' + target.verifyArgs.join(' '), lesson.verifyCommand);
    assert.deepEqual(target.extraFiles.map(({ file }) => file), files.filter(name => name !== target.file && !name.endsWith('.json')));
  }
});

test('框架第二关的一份参考答案可连续完成浅拷贝和深拷贝两项测试', async (t) => {
  if (spawnSync('python3', ['-c', 'import pytest']).status !== 0) return t.skip('当前 Python 环境未安装 pytest');
  const answers = await sourceConstant('../app/courses/python-framework/reference-answers.ts', 'referenceAnswers');
  const dir = await extractStockProject(t);
  await writeFile(join(dir, 'test_level_02.py'), answers[2]);
  const run = spawnSync('python3', ['-m', 'pytest', '-q', 'test_level_02.py'], { cwd: dir, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /2 passed/);
});

test('三门课程 35 关及框架数据示例的每条解释均放在指定代码旁，Python 语义不变', async () => {
  const agent = await sourceConstant('../app/courses/python-agent-fast-track/course-data.ts', 'agentFastTrackLessons');
  const agentNotes = await sourceConstant('../app/courses/python-agent-fast-track/interactive-data.ts', 'walkthroughs');
  const ai = await sourceConstant('../app/ai-developer-level5/exercises.ts', 'exercises');
  const framework = await sourceConstant('../app/courses/python-framework/PythonCourseClient.tsx', 'levels');
  const support = await sourceConstant('../app/courses/python-framework/PythonCourseClient.tsx', 'supportByLevel', { referenceAnswers: {} });
  const groups = {
    'python-agent-fast-track': agent.map((item, i) => [item.example, agentNotes[i]]),
    'ai-developer-level5': ai.map(item => [item.example, item.walkthrough]),
    'python-framework': framework.map(item => [item.code, item.lessons]),
    'python-framework-example': Object.values(support).map(item => [item.example, item.walkthrough]),
  };
  let count = 0;
  for (const [course, examples] of Object.entries(groups)) {
    assert.equal(examples.length, walkthroughAnchors[course].length);
    for (const [[code, notes], i] of examples.map((item, index) => [item, index])) {
      const anchors = walkthroughAnchors[course][i];
      assert.equal(notes.length, anchors.length, `${course} ${i + 1}`);
      for (const anchor of anchors) assert.ok(code.split('\n').some(line => line.includes(anchor)), `${course} ${i + 1}: ${anchor}`);
      const annotated = codeWithComments(code, notes, anchors);
      for (const note of notes) assert.ok(annotated.includes(`# ${note}`));
      const result = spawnSync('python3', ['-c', `import ast,json,sys
before,after=json.load(sys.stdin)
try: original=ast.parse(before)
except SyntaxError: sys.exit(0) # Explicit mixed YAML / conceptual snippets.
assert ast.dump(original)==ast.dump(ast.parse(after))`], { input: JSON.stringify([code, annotated]), encoding: 'utf8' });
      assert.equal(result.status, 0, `${course} ${i + 1}: ${result.stderr}`);
      count++;
    }
  }
  assert.equal(count, 45);
});

test('在线编辑的多行说明均成为注释，缺少定位也不会丢失文字', () => {
  assert.equal(codeWithComments('    x = 1', ['说明\n第二行'], ['x =']), '    # 说明\n    # 第二行\n    x = 1');
  assert.equal(codeWithComments('x = 1', ['保留'], ['old']), '# 保留\nx = 1');
});

test('Agent 第七节先交代 repository、service 与测试替身的关系', async () => {
  const source = await readFile(new URL('../app/courses/python-agent-fast-track/course-data.ts', import.meta.url), 'utf8');
  const notes = await readFile(new URL('../app/courses/python-agent-fast-track/interactive-data.ts', import.meta.url), 'utf8');

  assert.match(source, /真实项目里的 repository 可以查 JSON、数据库或接口/);
  assert.match(source, /FakeRepository：它也有 get\(ticket_id\) 方法/);
  assert.match(notes, /Service 自己不负责连接数据源/);
  assert.match(notes, /真实运行时可以换成数据库或 HTTP Repository/);
});

async function extractStockProject(t) {
  const root = await mkdtemp(join(tmpdir(), 'stock-pytest-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const zip = fileURLToPath(new URL('../public/downloads/stock-pytest.zip', import.meta.url));
  const unpack = spawnSync('python3', ['-m', 'zipfile', '-e', zip, root], { encoding: 'utf8' });
  assert.equal(unpack.status, 0, unpack.stderr);
  return join(root, 'stock-pytest');
}

function projectFiles(name, text) {
  if (name) return [[name, text]];
  const parts = text.split(/^# ===== (.+?) =====\n/gm);
  assert.equal(parts.length, 11);
  return Array.from({ length: 5 }, (_, i) => [parts[i * 2 + 1], parts[i * 2 + 2]]);
}

test('库存练习包沿用第八块三步数据，十关起步文件与网页一致', async (t) => {
  const dir = await extractStockProject(t);
  const support = await sourceConstant('../app/courses/python-framework/PythonCourseClient.tsx', 'supportByLevel', { referenceAnswers: {} });
  for (const lesson of Object.values(support)) {
    for (const [name, starter] of projectFiles(lesson.practiceFile, lesson.starter)) {
      assert.equal((await readFile(join(dir, name), 'utf8')).trim(), starter.trim(), name);
    }
  }
  const runner = spawnSync('python3', ['runner.py'], { cwd: dir, encoding: 'utf8' });
  assert.equal(runner.status, 0, runner.stderr);
  assert.equal(runner.stdout.trim(), '收尾\n最终库存 15\n步骤 3');
  const blocks = new URL('../course-starters/python-framework-blocks/', import.meta.url);
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'flow.json'))), JSON.parse(await readFile(new URL('exercises/flow.json', blocks))));
  assert.equal((await readFile(join(dir, 'runner.py'), 'utf8')).trim(), (await readFile(new URL('solutions/08_runner.py', blocks), 'utf8')).trim());
});

test('库存对照实验复现普通循环中断、参数化继续、只重跑失败项', async (t) => {
  if (spawnSync('python3', ['-c', 'import pytest']).status !== 0) return t.skip('当前 Python 环境未安装 pytest');
  const cwd = await extractStockProject(t);
  const run = (...args) => spawnSync('python3', args, { cwd, encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  const loop = run('demo_loop.py');
  assert.equal(loop.status, 1);
  assert.equal(loop.stdout.trim(), 'chain\n收尾');
  assert.match(loop.stderr, /预期 9，实际 8/);
  const first = run('-m', 'pytest', '-v', 'demo_pytest.py');
  assert.equal(first.status, 1, first.stdout + first.stderr);
  assert.match(first.stdout, /chain\] FAILED[\s\S]*restock\] PASSED[\s\S]*clear\] PASSED[\s\S]*1 failed, 2 passed/);
  const path = join(cwd, 'demo_data.py');
  await writeFile(path, (await readFile(path, 'utf8')).replace('= 9', '= 8'));
  const again = run('-m', 'pytest', '--lf', '-v', 'demo_pytest.py');
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.match(again.stdout, /chain\] PASSED[\s\S]*1 passed, 2 deselected/);
  assert.match(run('-m', 'pytest', '-q', 'demo_pytest.py').stdout, /3 passed/);
});

test('十关参考答案能在解压后的库存项目中完成 22 项检查并留下两份证据', async (t) => {
  const deps = spawnSync('python3', ['-c', 'import pytest,httpx,yaml; from pydantic import model_validator']);
  if (deps.status !== 0) return t.skip('该集成测试需要安装库存练习包的 requirements.txt');
  const dir = await extractStockProject(t);
  const answers = await sourceConstant('../app/courses/python-framework/reference-answers.ts', 'referenceAnswers');
  const support = await sourceConstant('../app/courses/python-framework/PythonCourseClient.tsx', 'supportByLevel', { referenceAnswers: answers });
  for (const lesson of Object.values(support)) {
    for (const [name, content] of projectFiles(lesson.practiceFile, lesson.referenceAnswer)) {
      if (!name.startsWith('evidence/')) await writeFile(join(dir, name), content);
    }
  }
  const result = spawnSync('python3', ['-m', 'pytest', '-q', '--junitxml=inventory.xml'], { cwd: dir, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /22 passed/);
  assert.match(await readFile(join(dir, 'inventory.xml'), 'utf8'), /tests="22"/);
  const evidence = async name => JSON.parse(await readFile(join(dir, 'evidence', name + '.json'), 'utf8'));
  const success = await evidence('boss_01_after_sale');
  const failure = await evidence('boss_01_error');
  assert.equal(success.success, true);
  assert.equal(failure.success, false);
  assert.match(JSON.stringify(failure.response), /SYSTEM_ERROR/);
  for (const report of [success, failure]) {
    assert.deepEqual(report.teardown, [{ action: 'fixture.restore', success: true, available: 10 }]);
  }
});
