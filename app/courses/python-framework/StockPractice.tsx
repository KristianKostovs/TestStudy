"use client";

import { useState } from "react";
import stockLessons from "../../../config/stock-pytest.json";
import WorkspacePractice from "../WorkspacePractice";

const runs = [
  {
    label: "① 第一步预期写成 9",
    loop: ["失败 · 实际 8", "未执行", "未执行"],
    pytest: ["失败 · 实际 8", "通过 · 15", "通过 · 0"],
    summary: "1 failed, 2 passed",
    reason: "A 在第一步就停了，后两步没有执行。普通循环没有捕获异常，整个循环也停了。pytest 把 B 和 C 当作独立用例，默认会继续跑完。",
    command: "python -m pytest -v demo_pytest.py",
  },
  {
    label: "② 改回 8，只重跑失败项",
    loop: ["通过 · 15", "通过 · 15", "通过 · 0"],
    pytest: ["通过 · 15", "未选中", "未选中"],
    summary: "1 passed, 2 deselected",
    reason: "普通脚本从头跑三条。pytest 用 --lf 读取上次的失败记录，只重跑 A。A 从库存 10 重新开始，三个步骤全部执行。",
    command: "python -m pytest --lf -v demo_pytest.py",
  },
  {
    label: "③ 全部再跑一次",
    loop: ["通过 · 15", "通过 · 15", "通过 · 0"],
    pytest: ["通过 · 15", "通过 · 15", "通过 · 0"],
    summary: "3 passed",
    reason: "去掉 --lf 后三条都执行。A、B 最终都是 15，但经过的步骤不同。run_flow 检查每一步，pytest 分别报告三条用例的结果。",
    command: "python -m pytest -v demo_pytest.py",
  },
];

const flows = [
  ["A · 连续调整", "chain", "10 → 8 → 13 → 15"],
  ["B · 单独补货", "restock", "10 → 15"],
  ["C · 清空库存", "clear", "10 → 0"],
];

export function StockComparison() {
  const [index, setIndex] = useState(0);
  const run = runs[index];
  return (
    <section className="stock-comparison" aria-label="普通循环与 pytest 对照">
      <span className="stock-kicker">示例回放 · 三条独立用例</span>
      <h4>第一条失败，后两条还会跑吗？</h4>
      <p>第 8 块的三次调整合起来是用例 A。再加两条用例 B 和 C，分别从 10 开始。两种写法都调用同一个 <code>run_flow</code>。</p>
      <div className="stock-choices" role="group" aria-label="切换运行结果">
        {runs.map(({ label }, i) => (
          <button type="button" key={label} aria-pressed={i === index} onClick={() => setIndex(i)}>{label}</button>
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <table>
          <thead><tr><th scope="col">用例与正常库存变化</th><th scope="col">普通 for 循环</th><th scope="col">pytest 参数化</th></tr></thead>
          <tbody>{flows.map(([name, key, steps], i) => (
            <tr key={name}>
              <th scope="row">{name} <code>{key}</code><small>{steps}</small></th>
              {[run.loop[i], run.pytest[i]].map((result, column) => (
                <td key={column} className={result.startsWith("失败") ? "failed" : result.startsWith("通过") ? "passed" : ""}>{result}</td>
              ))}
            </tr>
          ))}</tbody>
        </table>
        <div className="stock-result">
          <strong>{run.summary}</strong>
          <p>{run.reason}</p>
          <code>{run.command}</code>
        </div>
      </div>
      <details className="stock-howto">
        <summary>在本机复现这三次结果</summary>
        <p>在上方点“在 VS Code 中打开”，在项目终端激活虚拟环境。运行 <code>python demo_loop.py</code>，再运行第 ① 步的 pytest 命令。两者会遇到同一个错误。</p>
        <p>把 <code>demo_data.py</code> 最后一行的 9 改成 8 并保存。在同一目录依次运行第 ②、③ 步的命令。演示数据与通关作业分开保存。</p>
      </details>
    </section>
  );
}

export function StockPractice({ level, overview = false }: {
  level: { id: number; title: string };
  overview?: boolean;
}) {
  const lesson = stockLessons[level.id - 1];
  const label = `第 ${level.id} 关 · ${level.title}`;
  return (
    <aside className="stock-download" aria-label="库存项目本机练习">
      <WorkspacePractice
        key={lesson.exerciseId}
        config={{
          exerciseId: lesson.exerciseId,
          projectName: "stock-pytest",
          title: overview ? "库存练习包 · 十关共用" : `第 ${level.id} 关 · 本机练习`,
          requirement: overview ? label : "打开本关文件，完成 TODO 并保存，再运行本关验证。",
          exerciseFile: lesson.file,
          extraFiles: lesson.extraFiles,
        }}
        downloadHref="/downloads/stock-pytest.zip"
      />
      <p className="stock-separate">{overview
        ? "直接打开会复用本机项目，首次使用会创建一份。ZIP 是同一套起步代码，不含个人修改。"
        : "验证只读取 VS Code 已保存的本机文件。网页草稿和在线批改单独保存。"}</p>
      <details className="stock-howto">
        <summary>第一次运行或使用 ZIP</summary>
        <p>点击“在 VS Code 中打开”会定位到本关的 TODO。连接器会优先用项目里的 <code>.venv</code> 运行 pytest，已配好环境可以直接点“运行本关验证”。</p>
        <p>如果手动下载 ZIP，请解压到新目录，用 VS Code 打开 <code>stock-pytest</code>。网页按钮只操作连接器管理的项目，其他目录请用终端验证。</p>
        <p>首次安装依赖时，在项目终端执行以下命令。这里以 macOS 和 Python 3.12 为例。</p>
        <pre><code>{"python3.12 -m venv .venv\nsource .venv/bin/activate\npython -m pip install -r requirements.txt\npython runner.py"}</code></pre>
        <p>如果 <code>python3</code> 已经是 3.12，可用它替换第一行的 <code>python3.12</code>。Windows 命令见包内 README。看到“最终库存 15”和“步骤 3”就准备好了。</p>
        <p>下次用终端练习时，先运行 <code>source .venv/bin/activate</code>。每次只运行当前关的测试，其他关还有待完成的代码。</p>
      </details>
    </aside>
  );
}
