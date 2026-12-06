"use client";

import { useEffect, useRef, useState } from "react";
import { autocompletion, type Completion, type CompletionContext } from "@codemirror/autocomplete";
import { indentWithTab } from "@codemirror/commands";
import { python } from "@codemirror/lang-python";
import { indentUnit, syntaxTree } from "@codemirror/language";
import { type Diagnostic, linter, lintGutter } from "@codemirror/lint";
import { EditorState } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { EditorView, keymap, placeholder } from "@codemirror/view";
import { basicSetup } from "codemirror";

type Problem = {
  line: number;
  message: string;
  severity: "error" | "warning";
};

type PythonAnswerEditorProps = {
  levelId: number;
  courseId?: string;
  fileName?: string | null;
  value: string;
  starter: string;
  onChange: (value: string) => void;
};

const pythonKeywords = new Set([
  "and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del",
  "elif", "else", "except", "False", "finally", "for", "from", "global", "if", "import",
  "in", "is", "lambda", "None", "nonlocal", "not", "or", "pass", "raise", "return", "True",
  "try", "while", "with", "yield",
]);

const pythonBuiltins = new Set([
  "abs", "all", "any", "bool", "callable", "dict", "enumerate", "filter", "float", "getattr",
  "hasattr", "int", "isinstance", "len", "list", "map", "max", "min", "next", "object", "open",
  "print", "range", "repr", "reversed", "round", "set", "setattr", "sorted", "str", "sum", "super",
  "tuple", "type", "zip", "Exception", "KeyError", "RuntimeError", "TypeError", "ValueError",
]);

const courseProvidedNames = new Set([
  "action", "body", "case", "client", "context", "entry", "handler", "request", "response", "result",
  "runtime", "status",
]);

const completionOptions: Completion[] = [
  ...Array.from(pythonKeywords, (label) => ({ label, type: "keyword" })),
  ...Array.from(pythonBuiltins, (label) => ({ label, type: "function" })),
  { label: "def", type: "keyword", apply: "def function_name():\n    pass", detail: "函数模板" },
  { label: "for", type: "keyword", apply: "for item in items:\n    pass", detail: "循环模板" },
  { label: "if", type: "keyword", apply: "if condition:\n    pass", detail: "条件模板" },
  { label: "try", type: "keyword", apply: "try:\n    pass\nexcept Exception as error:\n    raise", detail: "异常处理模板" },
];

const levelCompletionOptions: Readonly<Record<number, Completion[]>> = {
  1: [
    { label: "make_cases", type: "function", apply: 'make_cases()["chain"]', detail: "第 8 块的三步流程" },
    { label: "run_flow", type: "function", apply: "run_flow(flow)", detail: "运行一条完整的库存用例" },
    { label: "report", type: "variable", apply: 'report["steps"]', detail: "本次运行记录的步骤" },
  ],
  2: [
    { label: "deepcopy", type: "function", apply: "deepcopy(flow)", detail: "递归复制流程和步骤" },
    { label: "pytest.raises", type: "function", apply: 'pytest.raises(ValueError, match="库存不足")', detail: "检查异常类型和消息" },
    { label: "capsys", type: "variable", apply: "capsys.readouterr().out", detail: "读取这次运行的标准输出" },
  ],
  3: [
    { label: "@pytest.mark.parametrize", type: "keyword", apply: '@pytest.mark.parametrize("name, expected", [("chain", 15)])', detail: "每组参数都是一条独立的用例" },
    { label: "make_cases", type: "function", apply: "make_cases()[name]", detail: "按名称取得库存流程" },
  ],
  4: [
    { label: "@dataclass", type: "keyword", apply: "@dataclass\nclass ActionResult:\n    success: bool", detail: "数据类模板" },
    { label: "field", type: "function", apply: "field(default_factory=dict)", detail: "为每个实例创建独立默认值" },
    { label: "Protocol", type: "class", detail: "结构化接口协议" },
    { label: "Any", type: "class", detail: "任意类型标注" },
  ],
  5: [
    { label: "@pytest.fixture", type: "keyword", apply: "@pytest.fixture\ndef api_client():\n    client = FakeHttpClient()\n    yield client\n    client.close()", detail: "yield fixture 模板" },
    { label: "@pytest.mark.parametrize", type: "keyword", apply: "@pytest.mark.parametrize(\"amount, expected\", [(-2, 8), (5, 15)])", detail: "生成两条测试节点" },
  ],
  6: [
    { label: "BaseModel", type: "class", detail: "Pydantic v2 数据模型" },
    { label: "@model_validator", type: "keyword", apply: "@model_validator(mode=\"after\")", detail: "字段间规则校验" },
    { label: "ValidationError", type: "class", detail: "模型校验失败异常" },
  ],
  7: [
    { label: "adapters", type: "variable", apply: "adapters[name](entry, context)", detail: "取出登记的动作函数并执行" },
    { label: "run_entry", type: "function", apply: "run_entry(entry, adapters, context)", detail: "本关固定 Runner 入口" },
  ],
  8: [
    { label: "MockTransport", type: "class", apply: "httpx.MockTransport(handler)", detail: "把请求交给本地 handler" },
    { label: "json.loads", type: "function", apply: "json.loads(request.content)", detail: "解析 HTTPX 请求体" },
  ],
  9: [
    { label: "monkeypatch", type: "variable", apply: 'monkeypatch.setattr(source, "query_inventory", fake_query)', detail: "临时替换库存查询" },
    { label: "capture_inventory_snapshot", type: "function", apply: "capture_inventory_snapshot(provider, sku_id)", detail: "共享 Action 入口" },
    { label: "select_available_sku", type: "function", apply: "select_available_sku(rows, 10)", detail: "需求层筛选规则" },
  ],
  10: [
    { label: "common_flow", type: "property", apply: "common_flow:\n  setup: []\n  steps: []\n  assertions: []\n  teardown:\n    always: []", detail: "Boss 战 YAML 骨架" },
    { label: "evidence", type: "variable", apply: "{\"case_id\": \"boss_01_after_sale\", \"success\": true, \"request\": {}, \"response\": {}, \"outputs\": {}, \"side_effects\": [], \"error\": null, \"teardown\": []}", detail: "标准 evidence JSON 字段" },
  ],
};

const memberCompletionOptions: Record<string, Completion[]> = {
  request: [
    { label: "method", type: "property", detail: "str · HTTP 请求方法，例如 POST" },
    { label: "url", type: "property", detail: "httpx.URL · 完整请求地址" },
    { label: "content", type: "property", detail: "bytes · 原始请求体，可交给 json.loads" },
    { label: "headers", type: "property", detail: "Headers · 请求头集合" },
    { label: "read()", type: "method", apply: "read()", detail: "读取请求体 bytes" },
  ],
  "request.url": [
    { label: "path", type: "property", detail: "str · URL 路径，例如 /stock/adjust" },
    { label: "scheme", type: "property", detail: "str · http 或 https" },
    { label: "host", type: "property", detail: "str · 主机名" },
    { label: "port", type: "property", detail: "int | None · 端口" },
    { label: "query", type: "property", detail: "bytes · 查询字符串" },
  ],
  response: [
    { label: "status_code", type: "property", detail: "int · HTTP 状态码" },
    { label: "json()", type: "method", apply: "json()", detail: "把 JSON 响应体解析成 Python 对象" },
    { label: "headers", type: "property", detail: "Headers · 响应头集合" },
    { label: "text", type: "property", detail: "str · 文本响应体" },
    { label: "content", type: "property", detail: "bytes · 原始响应体" },
    { label: "raise_for_status()", type: "method", apply: "raise_for_status()", detail: "为 4xx/5xx 抛出 HTTPStatusError" },
  ],
  httpx: [
    { label: "Request", type: "class", detail: "HTTPX 请求对象类型" },
    { label: "Response", type: "class", detail: "构造模拟响应" },
    { label: "Client", type: "class", detail: "同步 HTTP 客户端" },
    { label: "MockTransport", type: "class", detail: "把请求交给本地 handler" },
    { label: "Timeout", type: "class", detail: "HTTPX 超时配置" },
  ],
  client: [
    { label: "post()", type: "method", apply: "post()", detail: "发送 POST 请求" },
    { label: "get()", type: "method", apply: "get()", detail: "发送 GET 请求" },
    { label: "put()", type: "method", apply: "put()", detail: "发送 PUT 请求" },
    { label: "delete()", type: "method", apply: "delete()", detail: "发送 DELETE 请求" },
    { label: "request()", type: "method", apply: "request()", detail: "按指定 method 发送请求" },
  ],
  json: [
    { label: "loads()", type: "method", apply: "loads()", detail: "把 str/bytes 解析成 Python 对象" },
    { label: "dumps()", type: "method", apply: "dumps()", detail: "把 Python 对象编码成 JSON 字符串" },
  ],
  pytest: [
    { label: "fixture", type: "function", detail: "声明 fixture" },
    { label: "mark", type: "property", detail: "pytest marker 命名空间" },
    { label: "raises()", type: "function", apply: "raises()", detail: "断言代码块抛出异常" },
    { label: "param", type: "function", detail: "参数化用例参数" },
  ],
  "pytest.mark": [
    { label: "parametrize()", type: "method", apply: "parametrize()", detail: "按参数集合生成测试节点" },
  ],
  dataclasses: [
    { label: "dataclass", type: "function", detail: "生成数据类能力" },
    { label: "field()", type: "function", apply: "field(default_factory=dict)", detail: "配置字段与默认工厂" },
  ],
  copy: [
    { label: "deepcopy()", type: "function", apply: "deepcopy()", detail: "递归复制嵌套对象" },
  ],
  pydantic: [
    { label: "BaseModel", type: "class", detail: "Pydantic 数据模型" },
    { label: "model_validator", type: "function", detail: "模型级字段间校验" },
    { label: "ValidationError", type: "class", detail: "模型校验失败" },
  ],
  inspect: [
    { label: "signature()", type: "function", apply: "signature()", detail: "读取函数参数签名" },
  ],
};

function stripStringsAndComments(line: string) {
  return line
    .replace(/(?:[rubf]{0,2})(["'])(?:\\.|(?!\1).)*\1/gi, (match) => " ".repeat(match.length))
    .replace(/#.*/, "");
}

function levenshtein(left: string, right: string) {
  const rows = Array.from({ length: left.length + 1 }, (_, row) => {
    const values = Array(right.length + 1).fill(0) as number[];
    values[0] = row;
    return values;
  });
  for (let column = 0; column <= right.length; column += 1) rows[0][column] = column;
  for (let row = 1; row <= left.length; row += 1) {
    for (let column = 1; column <= right.length; column += 1) {
      rows[row][column] = Math.min(
        rows[row - 1][column] + 1,
        rows[row][column - 1] + 1,
        rows[row - 1][column - 1] + (left[row - 1] === right[column - 1] ? 0 : 1),
      );
    }
  }
  return rows[left.length][right.length];
}

function collectDeclaredNames(source: string) {
  const declared = new Set([...pythonBuiltins, ...courseProvidedNames]);
  for (const rawLine of source.split("\n")) {
    const line = stripStringsAndComments(rawLine);
    const functionMatch = line.match(/^\s*def\s+([A-Za-z_]\w*)\s*\(([^)]*)/);
    if (functionMatch) {
      declared.add(functionMatch[1]);
      for (const parameter of functionMatch[2].split(",")) {
        const name = parameter.trim().replace(/^\*{1,2}/, "").split(/[:=]/)[0]?.trim();
        if (name) declared.add(name);
      }
    }
    const classMatch = line.match(/^\s*class\s+([A-Za-z_]\w*)/);
    if (classMatch) declared.add(classMatch[1]);
    const assignmentMatch = line.match(/^\s*([A-Za-z_]\w*)\s*(?::[^=]+)?=/);
    if (assignmentMatch) declared.add(assignmentMatch[1]);
    const forMatch = line.match(/\bfor\s+([A-Za-z_]\w*)\s+in\b/);
    if (forMatch) declared.add(forMatch[1]);
    const aliasMatches = line.matchAll(/\b(?:import|as)\s+([A-Za-z_]\w*)/g);
    for (const match of aliasMatches) declared.add(match[1]);
    const importedNames = line.match(/^\s*from\s+[\w.]+\s+import\s+(.+)/)?.[1];
    if (importedNames) {
      for (const name of importedNames.split(",")) declared.add(name.trim().split(/\s+as\s+/).at(-1) ?? "");
    }
  }
  return declared;
}

function closestDeclaredName(name: string, declared: Set<string>) {
  let closest = "";
  let distance = 3;
  for (const candidate of declared) {
    if (candidate.length < 3 || Math.abs(candidate.length - name.length) > 2) continue;
    const candidateDistance = levenshtein(name, candidate);
    if (candidateDistance < distance) {
      closest = candidate;
      distance = candidateDistance;
    }
  }
  return closest;
}

function collectPythonDiagnostics(state: EditorState, levelId: number): Diagnostic[] {
  const source = state.doc.toString();
  if (!source.trim()) return [];
  if (levelId === 10) return [];
  const diagnostics: Diagnostic[] = [];
  const seenRanges = new Set<string>();

  syntaxTree(state).iterate({
    enter(node) {
      if (!node.type.isError) return;
      const from = Math.min(node.from, Math.max(0, state.doc.length - 1));
      const to = Math.min(state.doc.length, Math.max(from + 1, node.to));
      const key = `${from}:${to}:syntax`;
      if (seenRanges.has(key)) return;
      seenRanges.add(key);
      diagnostics.push({ from, to, severity: "error", source: "Python 语法", message: "这里的 Python 结构不完整，请检查括号、冒号或缩进。" });
    },
  });

  let previousMeaningful: { indent: number; text: string } | null = null;
  for (let lineNumber = 1; lineNumber <= state.doc.lines; lineNumber += 1) {
    const line = state.doc.line(lineNumber);
    const text = line.text;
    if (!text.trim() || text.trimStart().startsWith("#")) continue;
    const leading = text.match(/^[\t ]*/)?.[0] ?? "";
    const indent = leading.replace(/\t/g, "    ").length;
    if (leading.includes("\t")) {
      diagnostics.push({ from: line.from, to: line.from + leading.length, severity: "warning", source: "缩进", message: "这里使用了 Tab。Python 建议统一使用 4 个空格。" });
    }
    if (indent % 4 !== 0) {
      diagnostics.push({ from: line.from, to: line.from + Math.max(1, leading.length), severity: "error", source: "缩进", message: `当前是 ${indent} 个空格，请改为 4 的倍数。` });
    }
    if (previousMeaningful?.text.trimEnd().endsWith(":") && indent <= previousMeaningful.indent) {
      diagnostics.push({ from: line.from, to: line.to, severity: "error", source: "缩进", message: "上一行以冒号结尾，这一行必须再缩进 4 个空格。" });
    }
    previousMeaningful = { indent, text };
  }

  const declared = collectDeclaredNames(source);
  const warnedNames = new Set<string>();
  for (let lineNumber = 1; lineNumber <= state.doc.lines; lineNumber += 1) {
    const line = state.doc.line(lineNumber);
    const cleanLine = stripStringsAndComments(line.text);
    for (const match of cleanLine.matchAll(/[A-Za-z_]\w*/g)) {
      const name = match[0];
      const index = match.index ?? 0;
      const previousCharacter = cleanLine[index - 1];
      if (pythonKeywords.has(name) || declared.has(name) || previousCharacter === "." || /^[A-Z]/.test(name) || warnedNames.has(name)) continue;
      const suggestion = closestDeclaredName(name, declared);
      if (!suggestion) continue;
      warnedNames.add(name);
      diagnostics.push({
        from: line.from + index,
        to: line.from + index + name.length,
        severity: "warning",
        source: "名称检查",
        message: `找不到名为 ${name} 的定义。你是不是想写 ${suggestion}？`,
      });
    }
  }

  const importChecks = [
    { module: "httpx", usage: /\bhttpx\./, imported: /^\s*import\s+httpx(?:\s|$)/m },
    { module: "json", usage: /\bjson\./, imported: /^\s*import\s+json(?:\s|$)/m },
    { module: "pytest", usage: /\bpytest\./, imported: /^\s*import\s+pytest(?:\s|$)/m },
    { module: "dataclasses", usage: /\bdataclasses\./, imported: /^\s*import\s+dataclasses(?:\s|$)/m },
    { module: "copy", usage: /\bcopy\./, imported: /^\s*import\s+copy(?:\s|$)/m },
    { module: "pydantic", usage: /\bpydantic\./, imported: /^\s*import\s+pydantic(?:\s|$)/m },
    { module: "inspect", usage: /\binspect\./, imported: /^\s*import\s+inspect(?:\s|$)/m },
  ];
  for (const check of importChecks) {
    const match = check.usage.exec(source);
    if (!match || check.imported.test(source)) continue;
    diagnostics.push({
      from: match.index,
      to: match.index + check.module.length,
      severity: "error",
      source: "导入检查",
      message: `代码使用了 ${check.module}，但还没有写 import ${check.module}。编辑器补全不会自动导入第三方库。`,
    });
  }
  const symbolImportChecks = [
    { name: "import_module", usage: /\bimport_module\s*\(/, imported: /^\s*from\s+importlib\s+import\s+[^\n]*\bimport_module\b/m, hint: "from importlib import import_module" },
    { name: "deepcopy", usage: /\bdeepcopy\s*\(/, imported: /^\s*from\s+copy\s+import\s+[^\n]*\bdeepcopy\b/m, hint: "from copy import deepcopy" },
    { name: "dataclass", usage: /@dataclass\b/, imported: /^\s*from\s+dataclasses\s+import\s+[^\n]*\bdataclass\b/m, hint: "from dataclasses import dataclass" },
    { name: "field", usage: /\bfield\s*\(/, imported: /^\s*from\s+dataclasses\s+import\s+[^\n]*\bfield\b/m, hint: "from dataclasses import field" },
    { name: "BaseModel", usage: /\bBaseModel\b/, imported: /^\s*from\s+pydantic\s+import\s+[^\n]*\bBaseModel\b/m, hint: "from pydantic import BaseModel" },
    { name: "model_validator", usage: /@model_validator\b/, imported: /^\s*from\s+pydantic\s+import\s+[^\n]*\bmodel_validator\b/m, hint: "from pydantic import model_validator" },
    { name: "ValidationError", usage: /\bValidationError\b/, imported: /^\s*from\s+pydantic\s+import\s+[^\n]*\bValidationError\b/m, hint: "from pydantic import ValidationError" },
    { name: "signature", usage: /\bsignature\s*\(/, imported: /^\s*from\s+inspect\s+import\s+[^\n]*\bsignature\b/m, hint: "from inspect import signature" },
  ];
  for (const check of symbolImportChecks) {
    const match = check.usage.exec(source);
    if (!match || check.imported.test(source)) continue;
    diagnostics.push({
      from: match.index,
      to: match.index + check.name.length,
      severity: "error",
      source: "导入检查",
      message: `补全只展示名称，不会自动导入。请先写 ${check.hint}。`,
    });
  }
  return diagnostics;
}

function courseCompletions(levelId: number) {
  return (context: CompletionContext) => {
    const member = context.matchBefore(/(?:request\.url|pytest\.mark|request|response|httpx|client|json|pytest|dataclasses|copy|pydantic|inspect)\.(?:[A-Za-z_]\w*)?/);
    if (member) {
      const separator = member.text.lastIndexOf(".");
      const receiver = member.text.slice(0, separator);
      const options = memberCompletionOptions[receiver];
      if (options) return { from: member.from + separator + 1, options };
    }
    const word = context.matchBefore(/[A-Za-z_]\w*/);
    if (!word || (word.from === word.to && !context.explicit)) return null;
    const declared = collectDeclaredNames(context.state.doc.toString());
    const dynamicOptions = Array.from(declared)
      .filter((label) => !pythonBuiltins.has(label) && !courseProvidedNames.has(label))
      .map((label) => ({ label, type: "variable" }));
    return { from: word.from, options: [...dynamicOptions, ...(levelCompletionOptions[levelId] ?? []), ...completionOptions] };
  };
}

export default function PythonAnswerEditor({ levelId, courseId = "python-framework", fileName = `level_${String(levelId).padStart(2, "0")}.py`, value, starter, onChange }: PythonAnswerEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [problems, setProblems] = useState<Problem[]>([]);
  const valueRef = useRef(value);
  const isStarter = value === starter;

  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useEffect(() => { valueRef.current = value; }, [value]);

  useEffect(() => {
    if (!hostRef.current) return;
    let mounted = true;
    const inspection = linter((view) => {
      const diagnostics = collectPythonDiagnostics(view.state, courseId === "python-framework" ? levelId : 0);
      const nextProblems = diagnostics.slice(0, 6).map((diagnostic) => ({
        line: view.state.doc.lineAt(diagnostic.from).number,
        message: diagnostic.message,
        severity: diagnostic.severity === "error" ? "error" as const : "warning" as const,
      }));
      window.setTimeout(() => { if (mounted) setProblems(nextProblems); }, 0);
      return diagnostics;
    }, { delay: 300 });

    const view = new EditorView({
      parent: hostRef.current,
      doc: valueRef.current,
      extensions: [
        basicSetup,
        python(),
        oneDark,
        indentUnit.of("    "),
        keymap.of([indentWithTab]),
        autocompletion({ override: [courseCompletions(courseId === "python-framework" ? levelId : 0)], activateOnTyping: true }),
        inspection,
        lintGutter(),
        placeholder(starter),
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current(update.state.doc.toString());
          if (update.docChanged || update.selectionSet) {
            const head = update.state.selection.main.head;
            const line = update.state.doc.lineAt(head);
            setCursor({ line: line.number, column: head - line.from + 1 });
          }
        }),
        EditorView.theme({
          "&": { minHeight: "360px", backgroundColor: "#10231b" },
          ".cm-scroller": { minHeight: "360px", fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontSize: "13px", lineHeight: "1.75" },
          ".cm-content": { padding: "16px 0 30px" },
          ".cm-gutters": { backgroundColor: "#0d1d17", color: "#647a70", borderRight: "1px solid #294137" },
          ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "rgba(73, 186, 144, .08)" },
          ".cm-cursor": { borderLeftColor: "#67dab2" },
          ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": { backgroundColor: "rgba(78, 166, 133, .28)" },
          ".cm-tooltip": { border: "1px solid #49665a", backgroundColor: "#172720", color: "#e5eee8" },
          ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "#236c56", color: "white" },
        }),
      ],
    });
    viewRef.current = view;
    return () => {
      mounted = false;
      view.destroy();
      viewRef.current = null;
    };
  }, [levelId, courseId, starter]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.state.doc.toString() === value) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
  }, [value]);

  function loadStarter() {
    const view = viewRef.current;
    if (!view || view.state.doc.toString() === starter) return;
    if (view.state.doc.toString().trim() && !window.confirm("恢复最新版起步代码会替换当前编辑内容。确定继续吗？")) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: starter },
      selection: { anchor: starter.length },
      scrollIntoView: true,
    });
    view.focus();
  }

  return (
    <section className="task-answer-editor" aria-label="Python IDE 答案编辑器">
      <div className="editor-heading">
        <span>在 IDE 学习模式中完成你的答案</span>
        <i>语法高亮 · 自动缩进 · 代码补全 · 实时检查</i>
      </div>
      <div className="code-editor-shell ide-editor-shell">
        <header className="code-editor-toolbar">
          <div className="editor-window-dots" aria-hidden="true"><i /><i /><i /></div>
          <div className="editor-file-tab"><b>{fileName ? "PY" : "项目"}</b><span>{fileName ?? "多文件练习"}</span></div>
          {fileName && courseId === "python-framework" && <a className="editor-download" href={`data:text/plain;charset=utf-8,${encodeURIComponent(value)}`} download={fileName}>下载当前文件</a>}
          <button type="button" disabled={isStarter} onClick={loadStarter}>{isStarter ? "最新版起步代码已载入" : value.trim() ? "恢复最新版起步代码" : "载入最新版起步代码"}</button>
        </header>
        <div className="codemirror-host" ref={hostRef} />
        <footer className="code-editor-statusbar">
          <span>Ln {cursor.line}, Col {cursor.column}</span>
          <span>Spaces: 4</span><span>UTF-8</span><span>{courseId === "python-framework" && levelId === 10 ? "Python / YAML / JSON" : "Python"}</span>
          <strong className={problems.length ? "has-problems" : ""}>{problems.length ? `${problems.length} 个问题` : "检查通过"}</strong>
        </footer>
      </div>
      <section className={`editor-problems ${problems.length ? "has-problems" : "clean"}`} aria-live="polite">
        <header><b>问题</b><span>{value.trim() ? (problems.length ? `发现 ${problems.length} 处需要注意` : "未发现明显的语法、缩进或名称问题") : "恢复框架代码后会自动检查"}</span></header>
        {problems.length > 0 && <ul>{problems.map((problem, index) => (
          <li className={problem.severity} key={`${problem.line}-${problem.message}-${index}`}><i>{problem.severity === "error" ? "×" : "!"}</i><span><b>第 {problem.line} 行</b>{problem.message}</span></li>
        ))}</ul>}
      </section>
      <small>{courseId !== "python-framework" ? "按 Ctrl/⌘ + Space 使用 Python 通用补全。编辑器不会执行代码，运行结果需在你的 Python 环境验证。" : levelId === 10
        ? "本关保留 Python 语法高亮、自动缩进和代码补全；因为同一编辑器还包含 YAML 与 evidence JSON，只关闭 Python 专属问题提示以避免误报。网页不会执行 YAML，仍需在项目中运行静态校验与 pytest。"
        : `按 Ctrl/⌘ + Space 可查看第 ${levelId} 关模板和常见对象补全；补全来自课程契约，不代表依赖已经安装或导入。这里做语法和初级名称检查，业务正确性仍由助教按验收标准判定。`}</small>
    </section>
  );
}
