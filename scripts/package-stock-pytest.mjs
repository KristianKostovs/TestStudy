import { readFile, mkdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const source = await read("app/courses/python-framework/PythonCourseClient.tsx");
const ast = ts.createSourceFile("PythonCourseClient.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const support = ast.statements.filter(ts.isVariableStatement)
  .flatMap((statement) => [...statement.declarationList.declarations])
  .find((node) => node.name.getText(ast) === "supportByLevel")?.initializer;
if (!support || !ts.isObjectLiteralExpression(support) || support.properties.length !== 10) {
  throw new Error("需要正式课程全部十关的练习模板");
}

// 只读三个字面量，避免将参考答案或编辑器代码带进练习包。
function value(node, key) {
  const field = node.properties.find((prop) => prop.name.getText(ast) === key)?.initializer;
  if (field?.kind === ts.SyntaxKind.NullKeyword) return null;
  if (!field || !ts.isStringLiteralLike(field)) throw new Error("缺少练习字段 " + key);
  return field.text;
}

const files = {};
for (const name of ["README.md", "requirements.txt", ".gitignore", "stock_cases.py", "demo_data.py", "demo_loop.py", "demo_pytest.py"]) {
  files[name] = await read("course-starters/stock-pytest/" + name);
}
files["runner.py"] = await read("course-starters/python-framework-blocks/solutions/08_runner.py");
files["flow.json"] = await read("course-starters/python-framework-blocks/exercises/flow.json");
files[".vscode/settings.json"] = JSON.stringify({
  "python.testing.pytestEnabled": true,
  "python.testing.unittestEnabled": false,
}, null, 2);

for (const level of support.properties) {
  const name = value(level.initializer, "practiceFile");
  const starter = value(level.initializer, "starter");
  if (name) {
    files[name] = starter;
  } else {
    const parts = starter.split(/^# ===== (.+?) =====\n/gm);
    if (parts[0] || parts.length !== 11) throw new Error("终章的五个文件分隔符不完整");
    for (let i = 1; i < parts.length; i += 2) files[parts[i]] = parts[i + 1];
  }
  files["README.md"] += "\n    # 第 " + level.name.getText(ast) + " 关\n    " + value(level.initializer, "verifyCommand") + "\n";
}
files["README.md"] += "\n终章的文件已按路径拆好。完成十关后，运行 python -m pytest -q 可一次检查全部 22 条测试。\n";
for (const folder of ["requirements", "requirements/BOSS_01", "framework"]) files[folder + "/__init__.py"] = "";

const output = new URL("public/downloads/stock-pytest.zip", root);
await mkdir(new URL(".", output), { recursive: true });
const zip = spawnSync("python3", ["-c", [
  "import json, sys, zipfile",
  "from pathlib import PurePosixPath",
  "files = json.load(sys.stdin)",
  "with zipfile.ZipFile(sys.argv[1], 'w') as archive:",
  "    for name, content in sorted(files.items()):",
  "        path = PurePosixPath(name)",
  "        if path.is_absolute() or '..' in path.parts: raise ValueError(name)",
  "        entry = zipfile.ZipInfo('stock-pytest/' + name)",
  "        entry.create_system = 3",
  "        entry.external_attr = 0o100644 << 16",
  "        archive.writestr(entry, (content.rstrip() + '\\n').encode('utf-8'), zipfile.ZIP_DEFLATED)",
].join("\n"), fileURLToPath(output)], { input: JSON.stringify(files), encoding: "utf8" });
if (zip.status !== 0) throw new Error(zip.stderr || zip.error?.message);
