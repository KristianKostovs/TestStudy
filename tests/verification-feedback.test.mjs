import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import ts from "typescript";
import { materializeExercise, runExerciseVerification } from "../local-companion/workspace-manager.mjs";

const source = readFileSync(new URL("../app/courses/verification-feedback.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { explainVerification } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

function exercise(t, id) {
  const root = mkdtempSync(join(tmpdir(), "course-feedback-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { workspacePath, exercise: { practiceFile } } = materializeExercise(id, root);
  return {
    write(code) { writeFileSync(join(workspacePath, practiceFile), code); },
    check(expectedError) { return explainVerification(runExerciseVerification(id, root), practiceFile, expectedError); },
  };
}

test("两次打印 10 时指出第 2 行多余，去掉一次打印后真实验证通过", (t) => {
  const block = exercise(t, "python-framework-block-05");
  const body = 'def read_stock(available, amount):\n    return available\nactions = {"stock.read": read_stock}\nactual = actions["stock.read"](10, -2)\nassert actual == 10\nprint(actual)\n';
  block.write(body + "print(actual)\n");
  const duplicate = block.check();
  assert.equal(duplicate.title, "多输出了 1 行");
  assert.match(duplicate.reason, /第 2 行多出了「10」/);
  assert.deepEqual(duplicate.comparison, { expected: ["10"], actual: ["10", "10"] });
  assert.match(duplicate.next, /多余的 print/);
  assert.equal(duplicate.location, undefined);
  block.write(body);
  assert.equal(block.check(), undefined);
});

test("真实 Python 异常优先于没有输出，引用出错的练习文件、行号与代码", (t) => {
  const block = exercise(t, "python-framework-block-05");
  const missingKey = block.check();
  assert.match(missingKey.reason, /找不到「stock.read」/);
  assert.equal(missingKey.location.file, "exercises/05_actions.py");
  assert.equal(missingKey.location.line, 6);
  assert.match(missingKey.location.code, /^handler = actions/);
  block.write("stock = 10\nassert stock == 8\nprint(stock)\n");
  const assertion = block.check();
  assert.match(assertion.reason, /断言的条件没有成立/);
  assert.deepEqual(assertion.location, { file: "exercises/05_actions.py", line: 2, code: "assert stock == 8" });
  block.write("raise SystemExit(2)\n");
  assert.match(block.check().reason, /退出码 2/);
});

test("区分第 7 关要求的异常、抛错类型不对和遗漏收尾输出", (t) => {
  const block = exercise(t, "python-framework-block-07");
  assert.match(block.check("AssertionError").reason, /实际触发了 NotImplementedError/);
  block.write('print("收尾")\n');
  assert.match(block.check("AssertionError").reason, /没有触发/);
  block.write("assert False\n");
  const missing = block.check("AssertionError");
  assert.deepEqual(missing.comparison, { expected: ["收尾"], actual: [] });
  assert.match(missing.next, /finally/);
  block.write('try:\n    assert False\nfinally:\n    print("收尾")\n');
  assert.equal(block.check("AssertionError"), undefined);
});

test("多行输出按真实换行展示，保留中间空行、反斜杠与引号", (t) => {
  const block = exercise(t, "python-framework-block-02");
  block.write('print(8)\n');
  assert.match(block.check().reason, /第 2 行应当显示「15」/);
  block.write(String.raw`print(8)
print()
print("库存\\n'值'")
print(15)
`);
  const twoExtra = block.check();
  assert.deepEqual(twoExtra.comparison.actual, ["8", "", "库存\\n'值'", "15"]);
  assert.match(twoExtra.reason, /第 2 行多出了一个空行/);
  block.write('print(8)\nprint(16)\n');
  const wrong = block.check();
  assert.match(wrong.title, /第 2 行/);
  assert.match(wrong.reason, /应当显示「15」，实际显示了「16」/);
});

test("职业练习的 unittest 区分学员代码和断言所在的测试文件", (t) => {
  const lab = exercise(t, "quality-lab-summary");
  assert.deepEqual(lab.check().location, { file: "src/lab.py", line: 2, code: 'raise NotImplementedError("TODO summary")' });
  const result = { ok: false, exerciseId: "quality-lab-gate", workspacePath: "/lab", stdout: "",
    stderr: 'Traceback (most recent call last):\n  File "/lab/tests/test_lab.py", line 65, in test_decisions\n    self.assertEqual(release_gate(1, True), "block")\nAssertionError: \'pass\' != \'block\'\n' };
  const wrong = explainVerification(result, "src/lab.py");
  assert.equal(wrong.location.file, "tests/test_lab.py");
  assert.match(wrong.reason, /'pass' 和 'block'/);
});

test("pytest 指出比较值和失败的测试位置，缺少依赖与未知日志各有提示", () => {
  const result = { ok: false, exerciseId: "python-agent-level-08", workspacePath: "/project", exitCode: 1, stdout: "", stderr: "" };
  for (const prefix of ["AssertionError: ", ""]) {
    const stdout = `>       assert settings.api_url == "local"\nE       ${prefix}assert Ellipsis == 'local'\n\ntests/test_settings.py:12: AssertionError\n`;
    const failure = explainVerification({ ...result, stdout });
    assert.match(failure.reason, /Ellipsis 和 'local'/);
    assert.deepEqual(failure.location, { file: "tests/test_settings.py", line: 12, code: 'assert settings.api_url == "local"' });
  }
  assert.match(explainVerification({ ...result, stdout: ">       with pytest.raises(KeyError):\nE       Failed: DID NOT RAISE <class 'KeyError'>\n\ntests/test_settings.py:27: Failed" }).reason, /要求触发 KeyError/);
  assert.match(explainVerification({ ...result, stderr: "/usr/bin/python3: No module named pytest" }).title, /缺少 pytest/);
  const unknown = explainVerification({ ...result, stderr: "Unexpected runner message" });
  assert.match(unknown.next, /展开运行日志/);
  assert.equal(unknown.location, undefined);
});
