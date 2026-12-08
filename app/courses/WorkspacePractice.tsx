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
  projectName?: string;
  extraFiles?: { exerciseId: string; file: string }[];
};

type BridgeStatus = "checking" | "offline" | "outdated" | "ready";

export default function WorkspacePractice({ config, downloadHref, onVerification }: {
  config: WorkspacePracticeConfig;
  downloadHref?: string;
  onVerification?: (passed: boolean) => void;
}) {
  const [bridge, setBridge] = useState<BridgeStatus>("checking");
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState<"open" | "run" | null>(null);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<VerificationResult | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    fetch(`${bridgeOrigin}/workspace/status?exerciseId=${encodeURIComponent(config.exerciseId)}`, {
      cache: "no-store", signal: controller.signal,
    })
      .then(async (response) => {
        const status = await response.json();
        if (!active) return;
        if (response.ok && status.exerciseId === config.exerciseId) setBridge("ready");
        else if (status.error === "未登记的课程项目" || response.status === 404) setBridge("outdated");
        else {
          setMessage(status.error ?? "无法读取本机项目状态");
          setBridge("offline");
        }
      })
      .catch(() => { if (active) setBridge("offline"); })
      .finally(() => window.clearTimeout(timeout));
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, [config.exerciseId, attempt]);

  function reconnect() {
    setMessage("");
    setBridge("checking");
    setAttempt((value) => value + 1);
  }

  async function invoke(action: "open" | "run", exerciseId = config.exerciseId) {
    setPending(action); setMessage("");
    if (action === "run") setResult(null);
    try {
      const response = await fetch(`${bridgeOrigin}/workspace/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exerciseId }),
      });
      const payload = await response.json();
      if (!response.ok) {
        if (payload.error === "未登记的课程项目") setBridge("outdated");
        else setMessage(payload.error ?? "本地课程项目操作失败");
        return;
      }
      if (action === "open") setMessage(`${payload.message}：${payload.workspacePath}`);
      else if (payload.exerciseId === config.exerciseId && typeof payload.ok === "boolean") {
        const passed = payload.ok && payload.exitCode === 0;
        setResult({ ...payload, ok: passed } as VerificationResult);
        onVerification?.(passed);
      } else setMessage("连接器返回的结果与本关不符，请重新运行。");
    } catch {
      setBridge("offline");
    } finally {
      setPending(null);
    }
  }

  const failure = result?.exerciseId === config.exerciseId
    ? explainVerification(result, config.exerciseFile, config.expectedError) : undefined;
  const disabled = pending !== null || bridge !== "ready";
  return <section className="workspace-practice" aria-label={config.exerciseFile ? `${config.title} · 本机练习` : "可运行项目技术样板"}>
    {config.projectName ? <>
      <div className="workspace-practice-heading">
        <strong>{config.title}</strong>
        {bridge === "ready" && <span>本机已连接</span>}
      </div>
      <p className="workspace-task">{config.requirement}</p>
      <p className="workspace-file"><code>{config.projectName + "/" + config.exerciseFile}</code></p>
    </> : config.exerciseFile ? <>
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
      <button type="button" disabled={disabled} onClick={() => void invoke("open")}>{pending === "open" ? "正在打开…" : "在 VS Code 中打开"}</button>
      <button type="button" disabled={disabled} onClick={() => void invoke("run")}>{pending === "run" ? "正在运行…" : "运行本关验证"}</button>
      {downloadHref && <a href={downloadHref} download>下载 ZIP 备用</a>}
    </div>
    {!!config.extraFiles?.length && <div className="workspace-related">
      <b>在 VS Code 中打开本关其他文件</b>
      {config.extraFiles.map((target) => <button type="button" key={target.exerciseId} disabled={disabled}
        onClick={() => void invoke("open", target.exerciseId)}>{target.file}</button>)}
    </div>}
    {bridge === "checking" && <p className="workspace-status" role="status">正在检查本地课程连接器…</p>}
    {(bridge === "offline" || bridge === "outdated") && <div className="workspace-offline" role="status">
      <strong>{bridge === "outdated" ? "本机连接器还不支持这项练习" : "尚未连上本地课程连接器"}</strong>
      <p>{bridge === "outdated"
        ? "更新本机 TestStudy，关闭旧学习站后重新双击“启动本地Codex学习站.command”。"
        : "在本机 TestStudy 文件夹里双击“启动本地Codex学习站.command”。如果已经启动，请允许浏览器访问本地网络。"} 也可以下载 ZIP 手动练习。</p>
      <button type="button" onClick={reconnect}>重新检测连接</button>
    </div>}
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
