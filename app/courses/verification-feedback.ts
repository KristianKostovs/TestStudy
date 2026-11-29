export type VerificationResult = {
  exerciseId: string;
  ok: boolean;
  workspacePath: string;
  command: string;
  exitCode: number | null;
  durationMs: number;
  stdout: string;
  stderr: string;
  hint: string;
};

type Location = { file: string; line: number; code?: string };
type Comparison = { expected: string[]; actual: string[] };
type Failure = {
  title: string;
  reason: string;
  next: string;
  location?: Location;
  comparison?: Comparison;
};

// Existing copies of verify.py report stdout using Python's repr(str).
function readPrintedString(value: string) {
  if (!/^(['"])(.*)\1$/u.test(value)) return undefined;
  const escapes: Record<string, string> = { n: "\n", r: "\r", t: "\t", "\\": "\\", "'": "'", '"': '"' };
  return value.slice(1, -1).replace(/\\(x[\da-f]{2}|u[\da-f]{4}|U[\da-f]{8}|[nrt\\'"])/gi, (raw, key: string) => {
    if (key in escapes) return escapes[key];
    const point = parseInt(key.slice(1), 16);
    return point <= 0x10ffff ? String.fromCodePoint(point) : raw;
  });
}

function outputLines(output: string) {
  // Match the verifier's comparison of the two complete, stripped strings.
  const stripped = output.replace(/^[\p{White_Space}\x1c-\x1f]+|[\p{White_Space}\x1c-\x1f]+$/gu, "");
  return stripped ? stripped.split("\n") : [];
}

function quoteLine(line: string) {
  return line === "" ? "一个空行" : `「${line.length > 100 ? line.slice(0, 100) + "…" : line}」`;
}

function compareOutput(expected: string[], actual: string[]): Failure | undefined {
  let first = 0;
  while (first < expected.length && first < actual.length && expected[first] === actual[first]) first++;
  if (first === expected.length && first === actual.length) return;

  const comparison = { expected, actual };
  const counts = `本关要求输出 ${expected.length} 行，你的程序输出了 ${actual.length} 行。`;
  const extra = actual.length - expected.length;
  if (extra > 0 && expected.slice(first).every((line, i) => line === actual[first + extra + i])) {
    const repeated = actual[first] !== "" && expected.includes(actual[first]);
    return {
      title: `多输出了 ${extra} 行`,
      reason: `${counts}第 ${first + 1} 行多出了${quoteLine(actual[first])}。`,
      next: repeated ? "检查是否重复打印了同一个结果。可以保留断言，把多余的 print(...) 去掉。"
        : "检查 print(...) 和循环里的打印语句，只输出本关要求的内容。",
      comparison,
    };
  }
  if (extra < 0 && actual.slice(first).every((line, i) => line === expected[first - extra + i])) {
    return {
      title: actual.length ? `少输出了 ${-extra} 行` : "程序没有打印结果",
      reason: `${counts}第 ${first + 1} 行应当显示${quoteLine(expected[first])}。`,
      next: "检查这项结果是否传给了 print(...)，以及程序是否走到了打印那一行。",
      comparison,
    };
  }
  return {
    title: `第 ${first + 1} 行的输出内容不符`,
    reason: `应当显示${quoteLine(expected[first])}，实际显示了${quoteLine(actual[first])}。`,
    next: "从这一行开始，核对传给 print(...) 的值、文字和空格。", comparison,
  };
}

function projectLocation(path: string, line: string, code: string | undefined, workspace: string): Location | undefined {
  const normalize = (name: string) => name.replace(/\\/g, "/").replace(/^\/private\/(var|tmp)\//, "/$1/");
  const name = normalize(path);
  const root = normalize(workspace).replace(/\/$/, "") + "/";
  const file = workspace && name.startsWith(root) ? name.slice(root.length) : name.replace(/^\.\//, "");
  if (!file.endsWith(".py") || /^(?:\/|[A-Za-z]:\/|\.\.\/|\.venv\/)/.test(file)) return;
  return { file, line: Number(line), code: code?.trim() };
}

function readException(log: string, workspace: string, exerciseFile?: string) {
  // pytest prints the failing expression before "E" and the file location after it.
  const pytest = /^E[ \t]+(?:([\w.]+(?:Error|Exception)|Failed)(?::[ \t]*(.*))?|(assert .+))$/m.exec(log);
  if (pytest) {
    const before = log.slice(0, pytest.index);
    const section = log.slice(pytest.index + pytest[0].length).split(/^_{4,}|^={4,}/m, 1)[0];
    const frame = /^([^\n]+?\.py):(\d+):/m.exec(section);
    const expression = [...before.matchAll(/^>[ \t]+(.+)$/gm)].at(-1)?.[1];
    return { type: pytest[1] ?? "AssertionError", message: pytest[2] ?? pytest[3] ?? "",
      location: frame ? projectLocation(frame[1], frame[2], expression, workspace) : undefined };
  }

  // unittest prints a separate traceback for each failed test. Explain the first one.
  log = log.split(/^={6,}\n(?:ERROR|FAIL): /m)[1] ?? log;
  const exceptions = [...log.matchAll(/^(?:[\w.]+\.)?([A-Za-z_]\w*(?:Error|Exception)|Exception|TimeoutExpired)(?::[ \t]*(.*))?$/gm)];
  const error = exceptions.at(-1);
  if (!error) return;
  const prior = exceptions.at(-2);
  const trace = log.slice(prior ? prior.index! + prior[0].length : 0, error.index);
  const frames = [...trace.matchAll(/^[ \t]*File "([^"\n]+)", line (\d+)[^\n]*(?:\n[ \t]{4}([^\n]+))?/gm)]
    .map((frame) => projectLocation(frame[1], frame[2], frame[3], workspace))
    .filter((frame): frame is Location => Boolean(frame));
  return { type: error[1], message: error[2] ?? "", location: frames.filter((frame) => frame.file === exerciseFile).at(-1) ?? frames.at(-1) };
}

const errorHelp: Record<string, [string, string]> = {
  AssertionError: ["有一项检查没有通过", "对照这条断言，把实际算出的值与它要求的值分别看一遍。"],
  KeyError: ["字典里找不到要读取的键", "核对取值时使用的名字，以及字典里实际登记的键。"],
  NameError: ["使用了尚未定义的名字", "检查变量或函数的拼写，并确认定义写在使用它之前。"],
  NotImplementedError: ["程序执行到了待完成的代码", "找到 raise NotImplementedError(...) 那一行，用本关要求的实现替换它。"],
  TypeError: ["传入的参数或数据类型不匹配", "对照函数需要的参数，检查这一行用到的值及其类型。"],
  SyntaxError: ["这行附近有 Python 语法错误", "检查标出位置及上一行的括号、引号和冒号。"],
  IndentationError: ["代码缩进不正确", "检查这一行和上一行，同一层的代码要对齐。"],
  TabError: ["缩进混用了制表符和空格", "将同一代码块的缩进统一为空格。"],
  ModuleNotFoundError: ["当前 Python 环境缺少模块", "检查导入名称，并按项目 README 在所选 Python 环境中安装依赖。"],
  ValueError: ["输入的值不符合要求", "对照这条错误信息，检查传入的具体值。"],
  IndexError: ["读取的位置超出了范围", "检查索引以及列表或字符串的实际长度。"],
  FileNotFoundError: ["程序找不到要读取的文件", "核对文件名和相对路径，并确认文件在练习项目里。"],
  TimeoutExpired: ["程序运行超时", "检查循环能否结束，以及代码是否在等待输入。"],
};

function explainException(error: NonNullable<ReturnType<typeof readException>>): Failure {
  const { type, message, location } = error;
  const [title, next] = errorHelp[type] ?? ["程序运行时遇到了错误", "根据错误信息，检查相关的代码和输入。"];
  let reason = message ? `${type} · ${message}` : type;
  if (type === "KeyError" && message) reason = `程序取值时找不到「${message.replace(/^(['"])(.*)\1$/, "$2")}」。`;
  if (type === "TypeError") {
    const missing = /missing \d+ required (?:positional|keyword-only) arguments?: (.+)$/.exec(message);
    if (missing) reason = `函数调用缺少参数 ${missing[1]}。`;
  }
  if (type === "NameError") {
    const name = /name '([^']+)' is not defined/.exec(message);
    if (name) reason = `执行到这里时，Python 找不到名为 ${name[1]} 的变量或函数。`;
  }
  if (type === "NotImplementedError") reason = "运行到这里时，练习里的占位代码主动抛出了异常。";
  if (type === "AssertionError") {
    const unequal = /^assert (.+?) == (.+)$/.exec(message) ?? /^(.+?) != (.+)$/.exec(message);
    if (unequal) reason = `这项检查要求两边相等，运行时得到的两个值分别是 ${unequal[1]} 和 ${unequal[2]}。`;
    else if (!message) reason = "这条断言的条件没有成立，程序在这里停下了。";
  }
  if (type === "Failed" || type === "AssertionError") {
    const wanted = /DID NOT RAISE <class '([^']+)'>/.exec(message)?.[1] ?? /^(\w+Error) not raised/.exec(message)?.[1];
    if (wanted) return { title: "没有触发测试要求的异常", reason: `测试要求触发 ${wanted}，这次调用正常结束了。`,
      next: "核对测试传入了什么值，以及函数处理这种输入时会走到哪个分支。", location };
  }
  return { title, reason, next, location };
}

export function explainVerification(result: VerificationResult, exerciseFile?: string, expectedError?: string): Failure | undefined {
  if (result.ok) return;
  const stdout = (result.stdout ?? "").replace(/\r\n/g, "\n");
  const stderr = (result.stderr ?? "").replace(/\r\n/g, "\n");
  const block = /^python-framework-block-(\d+)$/.exec(result.exerciseId);
  const report = block && /^FAIL (\d+)\nexpected stdout: (.+)\nactual stdout: (.+)\nexit code: (-?\d+)(?:\n|$)/m.exec(stdout);
  const hasReport = report && Number(report[1]) === Number(block?.[1]);
  const log = (hasReport ? stdout.slice(report.index + report[0].length) : stdout) + "\n" + stderr;
  const error = readException(log, result.workspacePath ?? "", exerciseFile);

  const programExit = hasReport ? Number(report[4]) : undefined;
  if (expectedError && programExit === 0) {
    return { title: "程序正常结束，但本关要求触发异常", reason: `本关要观察 ${expectedError} 发生时的收尾行为，这次运行没有触发它。`,
      next: "对照本关要求设置失败条件，并保留负责收尾的代码。" };
  }
  if (error && !(hasReport && expectedError === error.type)) {
    const failure = explainException(error);
    if (hasReport && expectedError) failure.reason = `本关要求触发 ${expectedError}，实际触发了 ${error.type}。${failure.reason}`;
    return failure;
  }
  if (programExit !== undefined && programExit !== 0 && !error) {
    return { title: "练习程序提前退出了", reason: `练习程序以退出码 ${programExit} 结束。`,
      next: "展开运行日志，检查程序是否主动退出或被中断。" };
  }
  if (hasReport) {
    const expected = readPrintedString(report[2]);
    const actual = readPrintedString(report[3]);
    if (expected !== undefined && actual !== undefined) {
      const diff = compareOutput(outputLines(expected), outputLines(actual));
      if (diff) {
        if (expectedError && !diff.comparison?.actual.length) diff.next = `本关已经触发 ${expectedError}。检查 finally 里的 print(...) 是否打印了收尾信息。`;
        return diff;
      }
    }
  }
  if (/No module named ['"]?pytest\b/.test(stderr)) return { title: "验证环境缺少 pytest", reason: "测试还没有开始运行。", next: "在项目的 Python 环境里按 README 安装测试依赖，再运行本关验证。" };
  if (/\bETIMEDOUT\b/.test(stderr)) return { title: "验证运行超时", reason: "连接器等待测试完成时超时了。", next: errorHelp.TimeoutExpired[1] };
  if (/\bENOENT\b/.test(stderr) && result.exitCode === null) return { title: "没有启动 Python", reason: "连接器找不到运行验证所用的 Python 程序。", next: "检查项目的 Python 环境和解释器路径。" };
  return { title: "本关验证未通过", reason: "这次运行没有给出可定位的失败原因。",
    next: "展开运行日志查看具体消息，也可在项目终端执行其中的命令再检查。" };
}
