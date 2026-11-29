"use client";

import { useEffect, useState } from "react";
import { explainVerification, type VerificationResult } from "./verification-feedback";

const bridgeOrigin = "http://127.0.0.1:4317";

export type WorkspacePracticeConfig = {
  exerciseId: string;
  title: string;
  requirement: string;
  exerciseFile?: string;
  symbol?: string;
  verification?: string;
  expectedError?: string;
};

export default function WorkspacePractice({ config, downloadHref, onVerification }: {
  config: WorkspacePracticeConfig;
  downloadHref?: string;
  onVerification?: (passed: boolean) => void;
}) {
  const [bridgeReady, setBridgeReady] = useState<boolean | null>(null);
  const [pending, setPending] = useState<"open" | "run" | null>(null);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<VerificationResult | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 2500);
    fetch(`${bridgeOrigin}/health`, { cache: "no-store", signal: controller.signal })
      .then((response) => response.json())
      .then((health) => setBridgeReady(health.workspaceBridge === true))
      .catch(() => setBridgeReady(false))
      .finally(() => window.clearTimeout(timeout));
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [config.exerciseId]);

  async function invoke(action: "open" | "run") {
    setPending(action); setMessage("");
    if (action === "run") setResult(null);
    try {
      const response = await fetch(`${bridgeOrigin}/workspace/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exerciseId: config.exerciseId }),
      });
      const payload = await response.json();
      setBridgeReady(true);
      if (!response.ok) {
        setMessage(payload.error === "未登记的课程项目" ? "请更新本机 TestStudy 并重启课程连接器，再打开这项练习。" : payload.error ?? "本地课程项目操作失败");
        return;
      }
      if (action === "open") setMessage(`${payload.message}：${payload.workspacePath}`);
      else if (payload.exerciseId === config.exerciseId && typeof payload.ok === "boolean") {
        const passed = payload.ok && payload.exitCode === 0;
        setResult({ ...payload, ok: passed } as VerificationResult);
        onVerification?.(passed);
      } else setMessage("连接器返回的结果与本关不符，请重新运行。");
    } catch (error) {
      setBridgeReady(false);
      setMessage(error instanceof Error ? error.message : "无法连接本地课程项目");
    } finally {
      setPending(null);
    }
  }

  const failure = result?.exerciseId === config.exerciseId
    ? explainVerification(result, config.exerciseFile, config.expectedError) : undefined;
  return <section className="workspace-practice" aria-label={config.exerciseFile ? `${config.title} · 本机练习` : "可运行项目技术样板"}>
    {config.exerciseFile ? <>
      <p className="workspace-task">{config.requirement}</p>
      <p className="workspace-file">在 VS Code 中修改 <code>{config.exerciseFile}</code>{config.symbol && <> 里的 <code>{config.symbol}</code></>}，保存后运行验证。</p>
    </> : <>
      <header><span>可运行项目技术样板</span><strong>{config.title}</strong></header>
      <p>{config.requirement}</p>
      <ol>
        <li>打开课程创建的独立小型仓库，不会覆盖已有练习。</li>
        <li>在 VS Code 中补 TODO、打断点并观察测试失败原因。</li>
        <li>{config.verification ?? "运行固定的 pytest 命令，以退出码和日志作为真实证据。"}</li>
      </ol>
    </>}
    <div className="workspace-actions">
      <button type="button" disabled={pending !== null || bridgeReady === false} onClick={() => void invoke("open")}>{pending === "open" ? "正在打开…" : "在 VS Code 中打开"}</button>
      <button type="button" disabled={pending !== null || bridgeReady === false} onClick={() => void invoke("run")}>{pending === "run" ? "正在运行…" : "运行本关验证"}</button>
      {downloadHref && <a href={downloadHref} download>下载 ZIP 备用</a>}
    </div>
    {bridgeReady === null && <p className="workspace-status">正在检查本地课程连接器…</p>}
    {bridgeReady === false && <div className="workspace-offline"><strong>本地课程连接器尚未运行</strong><p>先在 TestStudy 仓库双击“启动本地Codex学习站.command”，再刷新页面。你仍可下载 ZIP 手动打开。</p></div>}
    {message && <p className="workspace-status" role="status">{message}</p>}
    {result?.exerciseId === config.exerciseId && <div className={`workspace-evidence ${result.ok ? "passed" : "failed"}`} role="status">
      <strong>{failure?.title ?? "✓ 真实测试已通过"}</strong>
      {failure ? <>
        <p>{failure.reason}</p>
        {failure.location ? <>
          <p className="workspace-location">{failure.location.file.startsWith("tests/") ? "测试位置" : "报错位置"}　<code>{failure.location.file}</code> 第 {failure.location.line} 行</p>
          {failure.location.code && <pre><code>{failure.location.code}</code></pre>}
        </> : config.exerciseFile && <p className="workspace-location">练习文件　<code>{config.exerciseFile}</code></p>}
        {failure.comparison && <div className="workspace-output-comparison">
          {([["本关要求的输出", failure.comparison.expected], ["你的实际输出", failure.comparison.actual]] as const).map(([label, lines]) =>
            <figure key={label}><figcaption>{label} · {lines.length} 行</figcaption>
              <pre><code>{lines.length ? lines.map((line) => line || "（空行）").join("\n") : "（没有输出）"}</code></pre>
            </figure>)}
        </div>}
        <p className="workspace-next"><b>接下来怎么做</b>　{failure.next}</p>
      </> : <p>{result.hint}</p>}
      <details className="workspace-run-log"><summary>查看运行日志</summary>
        <p><code>{result.command}</code> · 验证退出码 {result.exitCode ?? "无"} · {result.durationMs} ms</p>
        {(result.stdout || result.stderr) && <pre><code>{[result.stdout, result.stderr].filter(Boolean).join("\n")}</code></pre>}
      </details>
    </div>}
  </section>;
}
