"use client";
import { codeWithComments, walkthroughAnchors } from "../code-walkthrough";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import LearningStepNav from "../LearningStepNav";
import KnowledgeDialog from "../KnowledgeDialog";
import { knowledgeOrigin } from "../knowledge-origin";
import { useCourseContent } from "../useCourseContent";
import CourseNotePanel from "./CourseNotePanel";
import { StockComparison, StockPracticeDownload } from "./StockPractice";
import ProjectTrackLink from "../ProjectTrackLink";
import { getChapterForLevel, getPythonCourseChapter, pythonCourseChapters } from "./chapter-data";
import { referenceAnswers } from "./reference-answers";
import {
  emptyLearningState,
  mergeLearningStates,
  normalizeLearningState,
  sameLearningState,
  stampLearningState,
  type CodexChatMessage,
  type LearningSyncState,
  type ProgressState,
  type TaskGrade,
} from "./learning-sync";
/* eslint-disable @next/next/no-html-link-for-pages -- vinext Link prefetch crashes in production; full-page navigation is intentional */

const PythonAnswerEditor = lazy(() => import("./PythonAnswerEditor"));

type Level = {
  id: number;
  chapter: string;
  title: string;
  tagline: string;
  objective: string;
  estimated: string;
  skills: string[];
  lessons: string[];
  aiLens: string;
  code: string;
  task: string;
  taskContext?: string;
  taskContract?: string[];
  acceptance: string[];
  reward: string;
};

type LearningSupport = {
  beforeYouStart: string;
  glossary: { term: string; meaning: string }[];
  answerPrerequisites: { title: string; explanation: string; example: string }[];
  exampleTitle: string;
  example: string;
  walkthrough: string[];
  starter: string;
  practiceFile: string | null;
  verifyCommand: string;
  expected: string;
  hint: string;
  referenceAnswer: string;
  quiz: { question: string; options: string[]; correct: number; explanation: string };
};

type KnowledgePoint = {
  term: string;
  plain: string;
  role: string;
  example?: string;
};

const levels: Level[] = [
  {
    id: 1,
    chapter: "第一章 · 筑基",
    title: "把库存脚本变成第一条测试",
    tagline: "明明已经有 assert，为什么还要用 pytest？",
    objective: "把第 8 块的 run_flow 交给一个测试函数。用 pytest 找到它、运行它，再根据失败行排查报告。",
    estimated: "45 分钟",
    skills: ["test_ 前缀", "run_flow", "assert", "失败报告"],
    lessons: [
      "导入第 8 块的函数。入口保护让读取文件和打印总数的代码只在直接运行 runner.py 时执行。",
      "在 test_ 开头的文件里，pytest 会发现这个测试函数并调用它。",
      "这一次调用依次做减 2、加 5、加 2，Runner 内的 assert 逐步检查库存。",
      "外层测试核对返回的报告。把 15 写成 14，pytest 会指出这一行并展示 15 == 14。",
    ],
    aiLens: "先让测试通过，再把外层断言的 15 临时改成 14。找到失败文件、断言行和实际值后改回来。",
    code: `from runner import run_flow
from stock_cases import make_cases


def test_chain():
    flow = make_cases()["chain"]
    report = run_flow(flow)
    assert report["available"] == 15`,
    task: "给第 8 块的 run_flow 写测试，验证三步调整后的库存和步骤记录。",
    taskContext: "练习包带有 runner.py 和 stock_cases.py。make_cases() 每次返回一组新数据，chain 读取积木练习里的三步 flow.json。直接使用已导入的函数。",
    taskContract: [
      "在 test_chain 中调用 run_flow(make_cases()[\"chain\"])，或先把同一份 flow 存到变量。",
      "库存从 10 开始，依次减 2、加 5、加 2，最终是 15。",
      "检查 report 中的 available、steps 长度和最后一条记录。最后一步从 13 变为 15。",
    ],
    acceptance: [
      "pytest 能发现并执行 test_chain，测试调用真实的 run_flow",
      "断言最终库存为 15、记录有 3 条",
      "断言最后一步 before 为 13、after 为 15",
    ],
    reward: "第一个库存回归测试",
  },
  {
    id: 2,
    chapter: "第一章 · 筑基",
    title: "库存不足，为什么测试能通过？",
    tagline: "让一次扣减失败，同时确认下一次还能正常跑。",
    objective: "用 pytest.raises 验证拒绝超扣，用 capsys 检查 finally 的输出。用独立数据保护原来的三步流程。",
    estimated: "50 分钟",
    skills: ["deepcopy", "pytest.raises", "capsys", "finally"],
    lessons: [
      "复制内层步骤后再改数量，可以单独构造超扣用例。",
      "把可能报错的调用放进 with。没有抛出指定异常，或消息不匹配，这条测试都会失败。",
      "库存只有 10，第一步扣 20 时先触发第 8 块的 ValueError，随后执行 finally。",
      "读出这一次打印的内容。先检查收尾，再运行另一条流程，避免两次输出混在一起。",
    ],
    aiLens: "把第二条测试中期待的 ValueError 临时换成 KeyError。观察 pytest 如何报告异常类型不匹配，再改回来。",
    code: `from copy import deepcopy
import pytest
from runner import run_flow
from stock_cases import make_cases


def test_oversell(capsys):
    flow = deepcopy(make_cases()["chain"])
    flow["steps"][0]["amount"] = -20
    with pytest.raises(ValueError, match="库存不足"):
        run_flow(flow)
    assert capsys.readouterr().out == "收尾\\n"`,
    task: "用两条测试复现嵌套步骤被改坏的情况，再证明超扣会被拒绝，正常流程仍能跑完。",
    taskContext: "第 8 块的初始库存是 10。只把第一份数据的 amount 从 -2 改为 -20，观察第二份数据和失败时的收尾。",
    taskContract: [
      "第一条测试用两次浅拷贝，证明第二份的首步数量也变成 -20。",
      "第二条测试分别 deepcopy 同一个初始 flow，只改第一份。用 pytest.raises 检查 ValueError 和“库存不足”。",
      "检查失败时的输出恰好为一行“收尾”。第二份首步仍为 -2，重新执行得到 15。",
    ],
    acceptance: [
      "有测试证明浅拷贝共享内层步骤",
      "深拷贝隔离了输入，正常流程最后剩 15",
      "验证超扣的异常类型、消息和失败后的收尾",
    ],
    reward: "覆盖库存异常",
  },
  {
    id: 3,
    chapter: "第一章 · 筑基",
    title: "三条用例分开跑，失败后只重跑一条",
    tagline: "A 的第一步报错，B 补货和 C 清零还会执行吗？",
    objective: "把写在测试函数里的循环换成参数化。看清每条用例的名字、结果，以及 --lf 如何选中上次失败的用例。",
    estimated: "60 分钟",
    skills: ["parametrize", "--collect-only", "--lf", "-k"],
    lessons: [
      "两列依次对应函数的 name 和 expected。每一行都会单独收集为一条测试。",
      "chain 有三步，restock 只有一步。虽然都得到 15，pytest 会分别报告结果。",
      "按名字取一份新数据。A 的断言失败会终止 A 的剩余步骤，默认仍会运行 B 和 C。",
      "pytest 记录失败用例的标识。保留参数和用例名，改好流程数据后可用 --lf 只重跑失败项。",
    ],
    aiLens: "在项目目录依次运行 python demo_loop.py 和 python -m pytest -v demo_pytest.py。把 demo_data.py 中的 9 改回 8，再执行 python -m pytest --lf -v demo_pytest.py。",
    code: `import pytest
from runner import run_flow
from stock_cases import make_cases


@pytest.mark.parametrize("name, expected", [
    ("chain", 15),
    ("restock", 15),
    ("clear", 0),
])
def test_stock(name, expected):
    flow = make_cases()[name]
    report = run_flow(flow)
    assert report["available"] == expected`,
    task: "写一次 test_stock，用 parametrize 分别验证连续调整、补货和清零。",
    taskContext: "三条用例从库存 10 独立出发。make_cases() 返回以 chain、restock、clear 为键的字典。每次把一份完整流程传入 run_flow。",
    taskContract: [
      "用 pytest.mark.parametrize 生成三条独立测试，输入分别为 chain/15、restock/15、clear/0。",
      "调用 run_flow 验证每条流程，并断言返回报告的 available 等于该行预期。",
      "用 --collect-only 核对三条测试。失败重跑实验放在单独的 demo 文件里。",
    ],
    acceptance: [
      "实际收集三条独立测试，不能把全部数据塞进一次测试的 for 循环",
      "三组数据与预期一一匹配",
      "调用 Runner 并断言每次的最终库存",
    ],
    reward: "掌握按用例重跑",
  },
  {
    id: 4,
    chapter: "第二章 · 入阵",
    title: "库存少了两件，报告里哪个字段错了？",
    tagline: "把一串打印换成一次字典比较，读懂 pytest 标出的差异。",
    objective: "给 SKU-001 的库存动作定义 ActionResult。用 pytest 的字典差异定位不一致的字段，再测两份结果的记录是否独立。",
    estimated: "70 分钟",
    skills: ["dataclass", "field", "字典比较", "-vv"],
    lessons: [
      "把一次动作的结果放进有名字的字段里。后面接 HTTP 时还能补上请求和响应。",
      "每次构造都调用 dict，得到新的空字典。",
      "把两个字典直接交给 assert。故意将右边的 8 写成 9，用 -vv 看 pytest 标出的 differing items。",
    ],
    aiLens: "只改 test_result 的预期库存为 9，运行 python -m pytest -vv test_04_result.py。找到 available 的差异，再改回 8。",
    code: `from dataclasses import dataclass, field


@dataclass
class ActionResult:
    success: bool
    outputs: dict = field(default_factory=dict)


def test_result():
    result = ActionResult(True, {"sku": "SKU-001", "available": 8})
    assert result.outputs == {"sku": "SKU-001", "available": 8}`,
    task: "返回一份有类型的库存动作结果，补上对输出和可变默认值的两条测试。",
    taskContext: "从本关开始，给这份库存取一个商品编号 SKU-001。沿用第 8 块的 adjust_stock 函数，先在内存中从 10 扣 2，再把变化整理成统一结构。",
    taskContract: [
      "ActionResult 是 dataclass。success 为 bool，request、response 为可选字典，outputs、side_effects 分别有独立的字典和列表。",
      "adjust_stock_action(sku_id: str, adjust_amount: int) -> ActionResult 保留请求和响应，用原来的 adjust_stock 计算剩余量，记录一次变化。",
      "从 10 扣 2，outputs 应等于 {\"sku\": \"SKU-001\", \"available\": 8}。再检查修改一个实例不影响另一个。",
    ],
    acceptance: [
      "action 明确返回并构造 ActionResult",
      "断言 SKU-001 扣减后的输出字典正确",
      "新实例的 outputs 和 side_effects 互相独立",
    ],
    reward: "学会读字段差异",
  },
  {
    id: 5,
    chapter: "第二章 · 入阵",
    title: "每条用例都从库存 10 开始",
    tagline: "谁来准备客户端？断言失败时谁来关闭它？",
    objective: "让 pytest 为每条库存用例单独准备客户端。通过 --collect-only 和 --setup-show 观察收集、执行和收尾的区别。",
    estimated: "90 分钟",
    skills: ["fixture", "yield", "--setup-show", "--collect-only"],
    lessons: [
      "默认每个测试独立创建客户端。测试参数 api_client 告诉 pytest 去找同名 fixture。",
      "暂停在这里，把 client 交给测试。测试按预期完成或在断言处失败后，pytest 都会回来执行下一行。",
      "两条数据各用一次 fixture。第二条从 10 加 5 得到 15，沿用第一条剩下的 8 就会算成 13。",
    ],
    aiLens: "先运行 python -m pytest --collect-only -q test_05_fixture.py，再换成 python -m pytest --setup-show test_05_fixture.py。把预期 8 改成 9，找出失败用例的 TEARDOWN，再改回 8。",
    code: `@pytest.fixture
def api_client():
    client = FakeHttpClient()
    yield client
    client.close()
    assert client.closed is True


@pytest.mark.parametrize("amount, expected", [(-2, 8), (5, 15)])
def test_adjust(api_client, amount, expected):
    assert api_client.closed is False
    assert api_client.available == 10
    assert api_client.adjust(amount) == expected`,
    task: "为离线库存客户端补上 yield fixture，参数化测试两条独立的库存调整。",
    taskContext: "FakeHttpClient 只在内存中调用 adjust_stock。把第 7 块的收尾经验用到测试资源上。Runner 负责流程收尾，pytest fixture 管客户端的创建和关闭。",
    taskContract: [
      "api_client 在 yield 前创建 FakeHttpClient，yield 后调用 close 并检查 closed。",
      "用 parametrize 分别从库存 10 扣 2 得到 8、加 5 得到 15。两次都检查起始库存和客户端状态。",
      "--collect-only 收集两条测试。实际执行时各创建、关闭一次客户端，全程离线。",
    ],
    acceptance: [
      "收集出两条独立库存测试",
      "每条都从 10 开始并检查结果",
      "已 yield 的客户端在测试成功或断言失败后关闭，收集时不访问网络",
    ],
    reward: "掌握资源生命周期",
  },
  {
    id: 6,
    chapter: "第二章 · 入阵",
    title: "在调整库存之前拦住错误数据",
    tagline: "一段能读懂的 YAML，为什么执行时还会报错？",
    objective: "从第 8 块的 flow.json 过渡到库存 YAML。用三个 pytest 测试确认合法步骤能进入 Runner，空步骤在执行前就被拒绝。",
    estimated: "80 分钟",
    skills: ["yaml.safe_load", "Pydantic", "pytest.raises", "-k"],
    lessons: [
      "把库存 YAML 读成字典后，每条记录都应符合这个模型。",
      "由 Pydantic 在各个字段解析完成后检查字段之间的关系。",
      "两个入口至少有一个有值。Pydantic 会把这里的 ValueError 整理为 ValidationError，pytest 可以核对它。",
    ],
    aiLens: "运行 python -m pytest -q test_06_schema.py -k empty，只排查缺少执行入口的一条。删掉组合校验时会看到 DID NOT RAISE。",
    code: `import pytest
import yaml
from pydantic import BaseModel, ValidationError, model_validator


class FlowEntry(BaseModel):
    action: str | None = None
    request: dict | None = None
    save_as: str | None = None

    @model_validator(mode="after")
    def has_executor(self):
        if not self.action and not self.request:
            raise ValueError("必须声明 action 或 request")
        return self`,
    task: "补齐 FlowEntry 的模型校验，运行库存动作、库存请求和遗漏执行入口三条测试。",
    taskContext: "库存步骤可以写动作名 stock.adjust，也可以写 POST /stock/adjust。只写 save_as 依然是合法 YAML，但 Runner 缺少要执行的内容。",
    taskContract: [
      "使用 Pydantic v2。action、save_as 是可选字符串，request 是可选字典。",
      "在 model_validator(mode='after') 中检查 action 或 request 至少一个非空，成功时返回 self。",
      "缺失时抛 ValueError('必须声明 action 或 request')。测试捕获 ValidationError 并匹配这段消息。",
    ],
    acceptance: [
      "能读取并验证库存动作和请求",
      "空步骤在执行动作前被拒绝",
      "用 pytest.raises 核对具体的错误类型和原因",
    ],
    reward: "提前定位错误配置",
  },
  {
    id: 7,
    chapter: "第三章 · 破阵",
    title: "从动作名到库存请求",
    tagline: "同一条流程要共享数据，两条测试又要互相隔离。",
    objective: "把第 8 块的 actions 升级为 Registry，用 Adapter 翻译库存参数，用 pytest 为每条用例提供一个空 context。",
    estimated: "90 分钟",
    skills: ["Registry", "Adapter", "save_as", "context"],
    lessons: [
      "先用名字从注册表取出函数，再加括号执行。动作名没有登记时抛出 KeyError，错误里要保留原名，方便定位哪条库存步骤写错了。",
      "save_as 让下一个动作能找到这个结果。同一条测试里的两个步骤共用同一份 context。",
      "Adapter 把库存步骤里的 amount 改成接口字段 adjustAmount。下关就用这个请求。",
      "默认每条测试获得新的空字典，即使调换两个测试的执行顺序也能成立。",
    ],
    aiLens: "运行 python -m pytest -q test_07_dispatch.py -k unknown，单独检查登记表缺少动作时的错误。",
    code: `import pytest


def run_entry(entry, adapters, context):
    name = entry["action"]
    if name not in adapters:
        raise KeyError(f"未绑定 action: {name}")
    result = adapters[name](entry, context)
    if entry.get("save_as"):
        context[entry["save_as"]] = result
    return result


def resolve_fixture(entry, context):
    return {"skuId": "SKU-001", "available": 10}


def build_request(entry, context):
    fixture = context["resolved_fixture"]
    return {"skuId": fixture["skuId"], "adjustAmount": entry["amount"]}


adapters = {"fixture.resolve": resolve_fixture, "request.build": build_request}


@pytest.fixture
def context():
    return {}`,
    task: "补齐 run_entry 和 build_request，验证两步之间能传值，下一条测试拿到的是新字典。",
    taskContext: "库存 10 件，商品为 SKU-001。第一步读取库存，把结果存作 resolved_fixture。第二步从它取得商品号，把减 2 转成请求。这里的 fixture.resolve 是业务动作名，context 才是 pytest 提供的 fixture。",
    taskContract: [
      "实现 run_entry(entry, adapters, context)，未知动作抛出带动作名的 KeyError。",
      "调用注册表中的函数，存在 save_as 时把返回值保存到同一份 context，再返回结果。",
      "fixture.resolve 保存 resolved_fixture。request.build 从上一步取得 skuId，把 amount 转成 adjustAmount 并保存为 request。",
      "两条独立测试分别验证请求结果和未知动作，context 从空字典开始。",
    ],
    acceptance: [
      "动作名能找到正确函数，未知动作明确失败",
      "第二步通过 context 读取第一步的结果，并把 -2 传到请求",
      "pytest 为两条测试分别提供空 context",
    ],
    reward: "把库存步骤接成请求",
  },
  {
    id: 8,
    chapter: "第三章 · 破阵",
    title: "三种库存响应，精确重跑出错的那条",
    tagline: "HTTP 200 也可能表示库存调整失败。怎样查出是哪一层？",
    objective: "把第 7 关组好的库存请求交给 HTTPX MockTransport。给三条 pytest 用例起名，按名称定位业务失败这一条。",
    estimated: "100 分钟",
    skills: ["HTTPX", "MockTransport", "pytest.param", "-k"],
    lessons: [
      "handler 的三种响应由练习文件定义。MockTransport 在本机响应请求，with 负责关闭客户端。",
      "id 会出现在报告中。business_error 表示 HTTP 200 但业务拒绝调整。",
      "先核对传输层，再核对 body 中的 success 和对应字段。失败场景被正确处理时，测试应通过。",
    ],
    aiLens: "把 business_error 这一行的预期码改错，再执行 python -m pytest -v test_08_http.py -k business_error。对照错误位置分清状态码和业务码。",
    code: `@pytest.fixture
def api_client():
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        yield client


@pytest.mark.parametrize("amount, status, success, code", [
    pytest.param(10, 200, True, "FLOW-001", id="success"),
    pytest.param(500, 500, False, "SYSTEM_ERROR", id="http_error"),
    pytest.param(101, 200, False, "A4500", id="business_error"),
])
def test_adjust(api_client, amount, status, success, code):
    response = api_client.post(
        "https://example.test/stock/adjust",
        json={"skuId": "SKU-001", "adjustAmount": amount},
    )
    assert response.status_code == status
    body = response.json()
    assert body["success"] is success
    if success:
        assert body["data"]["flowNo"] == code
    else:
        assert body["code"] == code`,
    task: "用同一个参数化测试验证库存调整的成功、HTTP 500 和 HTTP 200 业务拒绝。",
    taskContext: "背景：生产代码会用 HTTPX 调用库存调整接口。本关用 MockTransport 在本机模拟它。沿用 SKU-001，三个特定数量只是本练习选择模拟分支的约定。",
    taskContract: [
      "POST https://example.test/stock/adjust，请求 JSON：skuId 固定为 SKU-001，adjustAmount 为整数。检查 method、路径和请求体。",
      "adjustAmount=10 时 HTTP 200，success=true，data.flowNo=FLOW-001。",
      "adjustAmount=500 时 HTTP 500，success=false，code=SYSTEM_ERROR。",
      "adjustAmount=101 时 HTTP 200，success=false，code=A4500。三个用例分别命名为 success、http_error、business_error。",
    ],
    acceptance: [
      "用 MockTransport 拦截并核对请求，全程离线",
      "pytest 收集三条独立用例",
      "三条分别断言 HTTP 状态、业务标记和流水号或错误码",
    ],
    reward: "看懂两层失败",
  },
  {
    id: 9,
    chapter: "第三章 · 破阵",
    title: "没有数据库，怎样测库存筛选？",
    tagline: "替换库存来源，保留真实的筛选规则。",
    objective: "给库存查询定义 Protocol，用 monkeypatch 临时替换数据来源。验证刚好达标、数量不足和库存被锁定时的选择。",
    estimated: "110 分钟",
    skills: ["Protocol", "Provider", "monkeypatch", "pytest.raises"],
    lessons: [
      "使用练习文件中的 Provider。真实数据可来自数据库，也可以来自接口。",
      "只替换这个对象的查询方法，pytest 在测试结束后自动撤销替换。",
      "采集快照和库存筛选仍然走原来的函数。要测规则，就保留真正做判断的代码。",
    ],
    aiLens: "试着把 >= 改为 >。重跑后 test_available 会暴露边界错误。真实查询和数据库都没有参与。",
    code: `import pytest


def test_available(monkeypatch):
    source = InventoryProvider()
    rows = [{"skuId": "SKU-001", "available": 10, "locked": False}]

    def fake_query(sku_id):
        return rows

    monkeypatch.setattr(source, "query_inventory", fake_query)
    snapshot = capture_inventory_snapshot(source, "SKU-001")
    assert select_available_sku(snapshot, 10) == rows[0]`,
    task: "用 monkeypatch 接入三条本地库存记录。补全筛选函数，分别测试有货可用和没有合适库存。",
    taskContext: "上关控制了库存接口的响应。这次要控制测试开始前的库存来源。Provider 查询记录，共享动作读取快照，当前需求决定哪些记录能用。只需内存里的三行数据。",
    taskContract: [
      "StockProvider 约定 query_inventory，capture_inventory_snapshot 只负责调用它。",
      "使用 monkeypatch.setattr 在 fixture 中临时替换实例上的 query_inventory。不得依赖真实数据库。",
      "按顺序取 available >= minimum 且 locked 为 False 的第一条记录。15 已锁定，8 和 10 可用。",
      "最低 10 选中 10，最低 11 时抛 LookupError('没有可用库存')。",
    ],
    acceptance: [
      "只替换库存查询，保留实际筛选逻辑",
      "同时检查数量和锁定状态，边界 10 可以入选",
      "无库存可用时验证 LookupError，测试结束由 pytest 撤销替换",
    ],
    reward: "隔离外部依赖",
  },
  {
    id: 10,
    chapter: "终章 · 出师",
    title: "库存清零与服务故障的完整回归",
    tagline: "接口返回 500，为什么整个测试报告可以是 2 passed？",
    objective: "复用第 8 块的流程思想，把库存输入、按名调度、离线请求和恢复串起来。pytest 单独报告两种情形，业务证据记录每次发生了什么。",
    estimated: "3–4 小时",
    skills: ["参数化", "MockTransport", "teardown.always", "JUnit XML"],
    lessons: [
      "一份 YAML 给两条测试共用，测试函数复制它再传入不同数量。",
      "请求和响应保存为 processing_result，Runner 在最后把它们写入本次运行的证据。",
      "业务恢复先把库存还原到 10。pytest 随后退出客户端 fixture，关闭离线客户端。",
    ],
    aiLens: "只把故障用例期待的错误码改错。确认 pytest 只标红 server_error，再回到对应的 JSON 核对真实响应与收尾记录。",
    code: `name: boss_01_after_sale
common_flow:
  setup:
    - action: fixture.resolve
      save_as: resolved_fixture
    - action: inventory.snapshot
      source: resolved_fixture
      save_as: before_snapshot
  steps:
    - action: request.build
      source: resolved_fixture
      adjust_amount: -10
      save_as: request
    - action: stock.adjust
      source: request
      save_as: processing_result
  assertions:
    - source: processing_result.response
      path: success
      equals: true
    - source: processing_result.response
      path: data.flowNo
      exists: true
  teardown:
    always:
      - action: fixture.restore
        source: before_snapshot`,
    task: "把库存清零与 HTTP 500 做成两条独立测试，补齐 YAML 断言、库存恢复和两种结果的核对。",
    taskContext: "继续使用 SKU-001 和初始库存 10。练习包已按文件拆好。第一次扣 10 清零，第二次用 500 模拟服务故障。这两种结果各有自己的预期，完成后都要把内存库存恢复到 10。",
    taskContract: [
      "requirements/BOSS_01/requirement_cases.yaml 声明 setup、steps、assertions 和 teardown.always，要求 success 为 true 且 data.flowNo 存在。",
      "requirements/BOSS_01/adapters.py 保留五个动作，用调整前的快照恢复 resolved_fixture.outputs。framework/runner.py 提供校验、调度和异常记录。",
      "tests/test_boss_mock.py 参数化运行 -10 和 500。清零后核对 0 和 FLOW-001，故障时核对 SYSTEM_ERROR 和错误信息，均核对请求数量、恢复记录和还原后的库存。",
      "evidence/boss_01_after_sale.json 和 evidence/boss_01_error.json 由测试分别写入。JSON 为运行输出，提交时无需手工编写。",
    ],
    acceptance: [
      "测试能单独收集并离线执行，静态校验能拒绝未绑定动作",
      "库存清零、HTTP 500 两种响应有各自的断言和证据",
      "两次运行都记录 fixture.restore，内存库存确实恢复到 10",
      "pytest 能分别报告两个结果，业务失败的证据保留 SYSTEM_ERROR",
    ],
    reward: "完成库存回归测试",
  },
];

const supportByLevel: Record<number, LearningSupport> = {
  1: {
    beforeYouStart: "第 8 块里，即使漏写 evidence.append，最终库存还是 15。谁来发现步骤记录丢了？这关把 run_flow 返回的报告也交给测试检查。先看一条流程有几步，再看一次能跑几条用例。",
    glossary: [
      { term: "pytest", meaning: "帮你找出测试函数，逐条运行并汇总通过、失败和报错。" },
      { term: "run_flow", meaning: "你已经写过的 Runner。它顺序执行一条库存流程里的所有步骤。" },
      { term: "test_", meaning: "测试文件和测试函数的常用开头。保存好文件就能让 pytest 找到它。" },
      { term: "report", meaning: "run_flow 返回的字典，里面有最终库存和每一步的变化记录。" },
    ],
    answerPrerequisites: [
      { title: "直接导入 Runner", explanation: "练习包把第 8 块完整实现放在 runner.py 中。测试导入它后可以自己选择输入。", example: "from runner import run_flow" },
      { title: "从数据中选一条流程", explanation: "make_cases 是练习包提供的普通函数。取出 chain 得到前面用过的 flow。", example: "flow = make_cases()[\"chain\"]" },
      { title: "检查列表的最后一项", explanation: "len 得到记录条数，下标 -1 取出最后一条字典。", example: "report[\"steps\"][-1][\"after\"]" },
      { title: "把打印换成可判断的条件", explanation: "在 test_ 函数里写普通 assert。条件失败时 pytest 会展示比较的值。", example: "assert len(report[\"steps\"]) == 3" },
    ],
    exampleTitle: "从第 8 块带来的报告",
    example: `report = {
    "available": 15,
    "steps": [
        {"before": 10, "after": 8},
        {"before": 8, "after": 13},
        {"before": 13, "after": 15},
    ],
}`,
    walkthrough: [
      "从 10 开始，三次调整后剩 15。",
      "这三条记录属于同一次 run_flow。",
      "即使总数正确，也要确认每一步都有记录。",
    ],
    starter: `from runner import run_flow
from stock_cases import make_cases


def test_chain():
    flow = make_cases()["chain"]
    report = run_flow(flow)
    # TODO（你来完成） 检查最终库存、步骤总数和最后一次的前后值
    raise NotImplementedError("请把这一行换成三条断言")`,
    practiceFile: "test_01_stock.py",
    verifyCommand: "python -m pytest -q test_01_stock.py",
    expected: "1 passed，三步库存变化合起来算一条测试。",
    hint: "先读 report 的两个键。用 len 检查条数，再用 [-1] 取最后一条记录。",
    quiz: {
      question: "一次 test_chain 调用 run_flow 执行了三步，pytest 会报告几条测试？",
      options: ["1 条", "3 条", "每个 assert 算一条", "每个 print 算一条"],
      correct: 0,
      explanation: "pytest 收集到一个测试函数。三个步骤和多条断言都在这一次测试中执行。",
    },
    referenceAnswer: referenceAnswers[1],
  },
  2: {
    beforeYouStart: "上一关只跑了正常流程。现在仓库有 10 件，有人却想扣 20 件。程序主动拒绝才符合业务要求。怎样让 pytest 确认它拒绝得对，还执行了收尾？",
    glossary: [
      { term: "deepcopy", meaning: "递归复制嵌套字典和列表，避免改动另一条用例。" },
      { term: "pytest.raises", meaning: "检查一段代码是否抛出了指定异常，还可以核对异常消息。" },
      { term: "capsys", meaning: "pytest 提供的输出捕获工具。测试函数声明这个参数就能读取 print 的内容。" },
      { term: "finally", meaning: "Runner 里保证收尾的 Python 语法。由测试观察它有没有执行。" },
    ],
    answerPrerequisites: [
      { title: "浅拷贝的范围", explanation: "只复制外层字典时，两份数据还指向同一个 steps 列表。", example: "first = flow.copy()" },
      { title: "独立复制两次", explanation: "给两次运行各建一份完整的输入数据。", example: "first = deepcopy(flow)" },
      { title: "只包住预期报错的调用", explanation: "match 核对异常消息。成功捕获后，程序从 with 块之后继续。", example: "with pytest.raises(ValueError, match=\"库存不足\"):" },
      { title: "先读取收尾，再跑第二次", explanation: "readouterr 读走上次读取以来的输出，print 会附加换行。", example: "assert capsys.readouterr().out == \"收尾\\n\"" },
    ],
    exampleTitle: "两份输入为什么一起变化？",
    example: `from stock_cases import make_cases

flow = make_cases()["chain"]
first = flow.copy()
second = flow.copy()
first["steps"][0]["amount"] = -20
print(second["steps"][0]["amount"])`,
    walkthrough: [
      "这里只复制了最外层字典。",
      "修改的是共用列表里的第一步。",
      "会看到 -20。把两处 copy 改成独立的 deepcopy 后，这里会看到 -2。",
    ],
    starter: `from copy import deepcopy
import pytest
from runner import run_flow
from stock_cases import make_cases


def test_shallow_copy_shares_steps():
    flow = make_cases()["chain"]
    first = flow.copy()
    second = flow.copy()
    first["steps"][0]["amount"] = -20
    # TODO（你来完成） 断言浅拷贝的另一份也读到了 -20
    raise NotImplementedError("观察共享的 steps")


def test_oversell_isolated(capsys):
    flow = make_cases()["chain"]
    # TODO（你来完成） 分别深拷贝为 first 和 second，只把 first 的第一次扣减改为 -20
    # 用 pytest.raises 检查失败，再用 capsys 检查收尾，最后跑完 second
    raise NotImplementedError("隔离两条用例")`,
    practiceFile: "test_level_02.py",
    verifyCommand: "python -m pytest -q test_level_02.py",
    expected: "2 passed，其中一条专门证明库存不足时会拒绝操作。",
    hint: "先完成浅拷贝实验。第二条测试给两个变量各做一次 deepcopy，在第二次 run_flow 之前读取 capsys。",
    quiz: {
      question: "库存只有 10，扣减 20 后出现 ValueError，什么时候这条测试应该通过？",
      options: ["只要报错就行", "异常类型、消息和收尾都符合测试预期", "把异常直接忽略", "改成扣 2"],
      correct: 1,
      explanation: "超扣被拒绝就是这一条的预期行为。pytest.raises 核对异常，后续断言核对收尾。",
    },
    referenceAnswer: referenceAnswers[2],
  },
  3: {
    beforeYouStart: "你可以写 for 循环跑三条流程，但第一条未捕获的异常会中断整个循环。现在把循环移到 pytest 这一层，Runner 仍然只处理一条流程。这样你能直接知道哪些用例需要重跑。",
    glossary: [
      { term: "parametrize", meaning: "把同一个测试函数和三行数据组合成三条可独立运行的测试。" },
      { term: "collect-only", meaning: "只查看 pytest 找到的用例，确认一条和三条的差别。" },
      { term: "--lf", meaning: "按缓存筛选上一次失败的用例，修好后在同一项目重跑。" },
      { term: "-k", meaning: "按名称或关键字筛选测试。例如 -k clear 只选清零用例。" },
    ],
    answerPrerequisites: [
      { title: "一个参数名对应一列", explanation: "装饰器放在 def 的上一行。数据里每个元组对应一次函数调用。", example: "@pytest.mark.parametrize(\"name, expected\", [(\"clear\", 0)])" },
      { title: "看收集结果", explanation: "用 -v 看每组参数的名字。参数值是测试标识的一部分。", example: "python -m pytest --collect-only -q test_03_cases.py" },
      { title: "只重跑失败项", explanation: "用相同目录和测试标识重跑。没有失败缓存时，--lf 默认会执行所选范围内的全部测试。", example: "python -m pytest --lf -v demo_pytest.py" },
    ],
    exampleTitle: "一个循环中断，另外两条就没有结果",
    example: `from runner import run_flow
from demo_data import flows

for name, flow in flows.items():
    print(name)
    run_flow(flow)`,
    walkthrough: [
      "演示把 chain 第一步的预期从 8 故意改成 9，独立于正式练习。",
      "三条流程都从 10 开始。普通循环需要自己处理异常、保存失败名单。",
      "第一条实际得到 8，断言失败并收尾。程序到这里中断，其余两条没有机会运行。",
    ],
    starter: `import pytest
from runner import run_flow
from stock_cases import make_cases


# TODO（你来完成） 用 parametrize 为 name 和 expected 填入三组数据
@pytest.mark.parametrize("name, expected", [("chain", 15)])
def test_stock(name, expected):
    flow = make_cases()[name]
    report = run_flow(flow)
    # TODO（你来完成） 检查报告里的最终库存
    raise NotImplementedError("补全库存断言")`,
    practiceFile: "test_03_cases.py",
    verifyCommand: "python -m pytest -v test_03_cases.py",
    expected: "3 passed。用 -v 能分别看到 chain、restock 和 clear。",
    hint: "保持三组参数的名字稳定。A 的三步放进一次 run_flow，B、C 的数据分别用另两行参数传入。",
    quiz: {
      question: "参数化后，A 的第一步失败，默认还会执行什么？",
      options: ["继续执行 A 的剩余步骤", "立即结束整个测试批次", "结束 A，继续独立的 B 和 C", "自动修正预期"],
      correct: 2,
      explanation: "pytest 管理独立测试。A 内部的异常仍会中止这次 run_flow，再执行 finally。",
    },
    referenceAnswer: referenceAnswers[3],
  },
  4: {
    beforeYouStart: "前面只看一个库存数字。现在一份报告还带商品号、请求和响应。整份字典打印两遍很难看出差别。让 pytest 比较你关心的 outputs，看看报告如何指出实际库存为 8、预期却写成了 9。",
    glossary: [
      { term: "dataclass", meaning: "根据声明的字段生成构造方法。每次库存调整都能产生一个结构相同的对象。" },
      { term: "field", meaning: "为数据类字段配置默认值的工具。" },
      { term: "default_factory", meaning: "每次创建实例都调用指定函数，生成新的容器。" },
      { term: "可变默认值", meaning: "字典和列表能原地修改。这里需要让不同动作各有自己的容器。" },
      { term: "-vv", meaning: "提高 pytest 输出的详细程度，帮助读清比较失败的完整差异。" },
    ],
    answerPrerequisites: [
      { title: "字段与默认工厂", explanation: "field 和 dataclass 都需要导入。向 default_factory 传入 dict 函数本身。", example: "outputs: dict = field(default_factory=dict)" },
      { title: "可选字段", explanation: "dict[str, Any] 描述键为字符串的字典。还没发请求时可以传 None。", example: "request: dict[str, Any] | None = None" },
      { title: "函数返回值", explanation: "用类型标注告诉调用者应该得到什么，真正的结果由 return 构造。", example: "return ActionResult(success=True, outputs=outputs)" },
      { title: "读差异", explanation: "直接比较字典即可看到具体差异。pytest 检查测试模块里的 assert。", example: "assert result.outputs == {\"sku\": \"SKU-001\", \"available\": 8}" },
    ],
    exampleTitle: "编号相同，剩余量不同",
    example: `actual = {"sku": "SKU-001", "available": 8}
expected = {"sku": "SKU-001", "available": 9}
assert actual == expected`,
    walkthrough: [
      "从 10 减少 2，实际为 8。",
      "演示把预期故意写成 9。",
      "在 pytest 测试函数中运行，失败详情里会分别列出 available 的两个值。",
    ],
    starter: `from dataclasses import dataclass, field
from typing import Any
from runner import adjust_stock


@dataclass
class ActionResult:
    success: bool
    request: dict[str, Any] | None = None
    response: dict[str, Any] | None = None
    # TODO（你来完成） 用 field(default_factory=...) 给 outputs 和 side_effects 各自独立的默认容器


def adjust_stock_action(sku_id: str, adjust_amount: int) -> ActionResult:
    request = {"skuId": sku_id, "adjustAmount": adjust_amount}
    remaining = adjust_stock(10, adjust_amount)
    response = {"success": True, "data": {"remainingStock": remaining}}
    # TODO（你来完成） 构造 ActionResult，保留请求、响应、输出和变化记录
    raise NotImplementedError("返回动作结果")


def test_result():
    result = adjust_stock_action("SKU-001", -2)
    assert result.success is True
    assert result.outputs == {"sku": "SKU-001", "available": 8}


def test_independent_results():
    first = ActionResult(success=True)
    second = ActionResult(success=True)
    first.outputs["available"] = 0
    first.side_effects.append("已清零")
    # TODO（你来完成） 验证第二份的两个容器都为空
    raise NotImplementedError("检查两个实例互不影响")`,
    practiceFile: "test_04_result.py",
    verifyCommand: "python -m pytest -q test_04_result.py",
    expected: "2 passed。把预期 8 改成 9 后，test_result 失败，另一条仍通过。",
    hint: "先为两个可变字段分别指定 dict 和 list 工厂，再从 request、response 构造结果。",
    quiz: {
      question: "一个实例修改了 outputs，为什么另一个实例仍有空字典？",
      options: ["pytest 自动深拷贝了所有变量", "每次创建实例都调用了 default_factory", "类型标注禁止修改字典", "因为用了 -vv"],
      correct: 1,
      explanation: "独立字典来自 Python 数据类的工厂，pytest 帮你验证这一点。",
    },
    referenceAnswer: referenceAnswers[4],
  },
  5: {
    beforeYouStart: "如果两条用例复用同一个客户端，第一条扣完只剩 8，第二条再加 5 就变成 13。我们希望单独补货时得到 15。pytest 可以替每条用例重复执行你写好的准备和清理代码。",
    glossary: [
      { term: "fixture", meaning: "由 pytest 按名称传给测试的依赖。这里每条测试拿到一个新客户端。" },
      { term: "yield", meaning: "先把对象交给测试，等这条测试结束再继续执行清理。" },
      { term: "collect-only", meaning: "仅收集并列出测试项目，适合确认参数化有几条。" },
      { term: "--setup-show", meaning: "显示本次执行的 fixture 准备与清理顺序。" },
    ],
    answerPrerequisites: [
      { title: "声明一个 fixture", explanation: "把创建客户端的函数标成 pytest 的资源提供者。", example: "@pytest.fixture" },
      { title: "同名参数", explanation: "pytest 会把 yield 的对象传给同名形参。", example: "def test_adjust(api_client, amount, expected):" },
      { title: "何时关闭", explanation: "把 close 写在 yield 之后。若准备阶段在 yield 之前就报错，此处的清理代码不会运行。", example: "yield client\nclient.close()" },
      { title: "给两个参数传数据", explanation: "fixture 由 pytest 提供，另外两列来自参数化数据。", example: "@pytest.mark.parametrize(\"amount, expected\", [(-2, 8), (5, 15)])" },
    ],
    exampleTitle: "同一段准备代码会运行几次？",
    example: `@pytest.fixture
def api_client():
    client = FakeHttpClient()
    yield client
    client.close()`,
    walkthrough: [
      "collect-only 会导入测试模块、解析依赖并展开参数化，但不会执行普通 fixture 的 setup、yield、teardown 或测试函数体。模块顶层代码仍会运行。",
      "默认作用域是单条测试，每次重新创建，初始库存为 10。",
      "测试用这个对象调整库存。",
      "一条测试结束后关闭这一份客户端。",
    ],
    starter: `import pytest
from runner import adjust_stock


class FakeHttpClient:
    def __init__(self):
        self.available = 10
        self.closed = False

    def adjust(self, amount):
        self.available = adjust_stock(self.available, amount)
        return self.available

    def close(self):
        self.closed = True


@pytest.fixture
def api_client():
    client = FakeHttpClient()
    # TODO（你来完成） 把 client 交给测试，用完后关闭并检查 closed
    raise NotImplementedError("交出并回收库存客户端")


# TODO（你来完成） 在下面添加参数化，覆盖扣 2 和补 5
def test_adjust(api_client, amount, expected):
    assert api_client.closed is False
    # TODO（你来完成） 检查初始库存和调整结果
    raise NotImplementedError("检查库存")`,
    practiceFile: "test_05_fixture.py",
    verifyCommand: "python -m pytest -q test_05_fixture.py",
    expected: "2 passed。使用 --setup-show 时，每条测试都有一对 api_client 的 SETUP 和 TEARDOWN。",
    hint: "把第一关的断言留在测试函数中，把资源创建和 close 放在 fixture 中。",
    quiz: {
      question: "执行 --collect-only，看到两条库存用例时，普通 api_client fixture 创建了几次客户端？",
      options: ["0 次", "1 次", "2 次", "取决于库存"],
      correct: 0,
      explanation: "收集时展开参数化，实际执行进入 setup 后才创建客户端。",
    },
    referenceAnswer: referenceAnswers[5],
  },
  6: {
    beforeYouStart: "上一关通过参数化分别测试了扣 2 和补 5。接下来，团队把库存动作写进 YAML。有一行只写了“把结果存为 result”，却忘了写动作名。用 pytest 单测这个边界，排错时就能先看配置，免得一路追到库存接口。",
    glossary: [
      { term: "safe_load", meaning: "PyYAML 把文本读成 Python 字典、列表或标量。" },
      { term: "Schema", meaning: "描述每个库存步骤可以填写哪些字段，以及字段间的限制。" },
      { term: "ValidationError", meaning: "Pydantic 校验失败时交给调用者的异常。" },
      { term: "pytest.raises", meaning: "把错误输入预期触发的异常写成一条可重复执行的测试。" },
    ],
    answerPrerequisites: [
      { title: "从字符串读 YAML", explanation: "只写 save_as 也能解析成字典。", example: "row = yaml.safe_load('save_as: result')" },
      { title: "把字典作为参数", explanation: "双星号把同名字典键展开成模型参数。", example: "FlowEntry(**{\"action\": \"stock.adjust\"})" },
      { title: "验证字段组合", explanation: "解析字段后再判断两个值是否都为空，成功返回对象自己。", example: "@model_validator(mode=\"after\")" },
      { title: "核对失败原因", explanation: "只期待这一类异常和这段文案。", example: "with pytest.raises(ValidationError, match=\"必须声明 action 或 request\"):" },
    ],
    exampleTitle: "三行 YAML 的去向",
    example: `steps:
  - action: stock.adjust
  - request: {method: POST, url: /stock/adjust}
  - save_as: result`,
    walkthrough: [
      "三行分别拆成测试，能看到是哪一种配置出了问题。",
      "通过注册表找库存动作。",
      "直接描述库存请求。测试只检查数据结构。",
      "能解析成字典，却没有可执行的内容，应该被模型拒绝。",
    ],
    starter: `import pytest
import yaml
from pydantic import BaseModel, ValidationError, model_validator


class FlowEntry(BaseModel):
    action: str | None = None
    request: dict | None = None
    save_as: str | None = None

    @model_validator(mode="after")
    def has_executor(self):
        # TODO（你来完成） action 和 request 同时为空时抛出约定的 ValueError
        return self


def test_action_entry_is_valid():
    row = yaml.safe_load("action: stock.adjust\\nsave_as: result")
    assert FlowEntry(**row).action == "stock.adjust"


def test_request_entry_is_valid():
    row = yaml.safe_load("request: {method: POST, url: /stock/adjust}")
    assert FlowEntry(**row).request["url"] == "/stock/adjust"


def test_empty_entry_is_rejected():
    row = yaml.safe_load("save_as: result")
    with pytest.raises(ValidationError, match="必须声明 action 或 request"):
        FlowEntry(**row)`,
    practiceFile: "test_06_schema.py",
    verifyCommand: "python -m pytest -q test_06_schema.py",
    expected: "3 passed，包含正确拒绝缺少入口的那条测试。",
    hint: "模型内部写 ValueError，测试在外面接收 Pydantic 提供的 ValidationError。",
    quiz: {
      question: "YAML 只写了 save_as: result，应该在哪一步发现缺少库存动作？",
      options: ["等接口返回 500", "等最后核对库存时", "解析成功就可以执行", "把字典交给 FlowEntry 校验时"],
      correct: 3,
      explanation: "YAML 解析负责读入，FlowEntry 验证结构，pytest 检查这条规则确实生效。",
    },
    referenceAnswer: referenceAnswers[6],
  },
  7: {
    beforeYouStart: "数据校验通过后，Runner 要把两步串起来。你在积木里用 context 传库存数字，现在还要传商品号和完整请求。把创建空字典的逻辑写进 fixture。pytest 会为每条测试调用一次，让 Runner 在同一条流程里共享数据。",
    glossary: [
      { term: "Registry", meaning: "把允许的动作名映射到函数。本关就是 adapters 字典。" },
      { term: "Adapter", meaning: "把统一的 entry 和 context 转换成具体业务需要的输入。" },
      { term: "save_as", meaning: "给这一步的结果命名，方便下一步读取。" },
      { term: "context", meaning: "当前这条用例中共享的数据。下一条测试会获得新的字典。" },
    ],
    answerPrerequisites: [
      { title: "取到函数后再调用", explanation: "注册表保存的是函数本身。", example: "result = adapters[name](entry, context)" },
      { title: "把输出命名", explanation: "有 save_as 才写，保存的名字来自用例。", example: "context[entry[\"save_as\"]] = result" },
      { title: "改字段名", explanation: "取出第一步的商品号和本步的调整数量。", example: "{\"skuId\": fixture[\"skuId\"], \"adjustAmount\": entry[\"amount\"]}" },
      { title: "隔离两层", explanation: "两个步骤共用函数参数 context，下一次测试重新取得它。", example: "@pytest.fixture\ndef context():\n    return {}" },
    ],
    exampleTitle: "同一条用例的两步如何交接",
    example: `context = {}
context["resolved_fixture"] = {"skuId": "SKU-001", "available": 10}
context["request"] = {"skuId": context["resolved_fixture"]["skuId"], "adjustAmount": -2}`,
    walkthrough: [
      "每条测试都从空字典开始。",
      "第一步取得库存信息，结果名来自 save_as。",
      "第二步沿用同一个字典中的商品号。",
    ],
    starter: `import pytest


def run_entry(entry, adapters, context):
    name = entry["action"]
    if name not in adapters:
        raise KeyError(f"未绑定 action: {name}")
    # TODO（你来完成） 调用登记的函数，把返回值按 save_as 写入 context 并返回
    raise NotImplementedError("调度一次库存动作")


def resolve_fixture(entry, context):
    return {"skuId": "SKU-001", "available": 10}


def build_request(entry, context):
    fixture = context["resolved_fixture"]
    # TODO（你来完成） 取上一步的 skuId，把 amount 转成接口要求的 adjustAmount
    raise NotImplementedError("组装请求")


adapters = {"fixture.resolve": resolve_fixture, "request.build": build_request}


@pytest.fixture
def context():
    return {}


def test_build_request(context):
    assert context == {}
    run_entry({"action": "fixture.resolve", "save_as": "resolved_fixture"}, adapters, context)
    run_entry({"action": "request.build", "amount": -2, "save_as": "request"}, adapters, context)
    assert context["request"] == {"skuId": "SKU-001", "adjustAmount": -2}


def test_unknown_action(context):
    assert context == {}
    with pytest.raises(KeyError, match="stock.unknown"):
        run_entry({"action": "stock.unknown"}, adapters, context)
    assert context == {}`,
    practiceFile: "test_07_dispatch.py",
    verifyCommand: "python -m pytest -q test_07_dispatch.py",
    expected: "2 passed，包含一次库存请求组装和一次正确拒绝未登记动作。",
    hint: "把函数查找、调用和保存拆成三行。留意 fixture.resolve 的点只是动作名的一部分。",
    quiz: {
      question: "两步传值和两条用例隔离，怎样同时满足？",
      options: ["每个步骤都创建空字典", "所有测试共享全局字典", "让函数级 fixture 给每个测试一份 context，测试内两步共用它", "把字典写进注册表"],
      correct: 2,
      explanation: "fixture 确定数据的生命周期，save_as 在这个生命周期内传递结果。",
    },
    referenceAnswer: referenceAnswers[7],
  },
  8: {
    beforeYouStart: "沿用上一关的请求结构，这次换三组调整数量，交给模拟的库存接口。HTTP 200 只说明这次请求得到了正常响应，业务仍可能拒绝调整。用 pytest 的用例名区分“服务报错”和“库存业务拒绝”，出错时直接选中其中一种。",
    glossary: [
      { term: "HTTP status", meaning: "HTTP 响应状态。500 和 200 是两种不同的服务响应。" },
      { term: "business success", meaning: "返回 JSON 里的 success 字段，描述库存操作是否成功。" },
      { term: "MockTransport", meaning: "HTTPX 提供的本地替身，把请求交给你写的 handler。" },
      { term: "pytest.param", meaning: "为单组测试参数设置可读的 id，方便筛选和重跑。" },
    ],
    answerPrerequisites: [
      { title: "接住真实请求对象", explanation: "HTTPX 根据 client.post 构建 Request。用 json.loads 读取请求体。", example: "payload = json.loads(request.content)" },
      { title: "按数量模拟响应", explanation: "本练习用 500 作为模拟服务器故障的输入。", example: "return httpx.Response(500, json={\"success\": False, \"code\": \"SYSTEM_ERROR\"})" },
      { title: "给参数起名", explanation: "名称会出现在 pytest 报告的方括号里。", example: "pytest.param(101, 200, False, \"A4500\", id=\"business_error\")" },
      { title: "分两层断言", explanation: "先看 HTTP 状态，再读取 JSON 中的业务结果。", example: "assert response.status_code == status\nassert response.json()[\"success\"] is success" },
    ],
    exampleTitle: "同一请求地址下的三种结果",
    example: `POST https://example.test/stock/adjust
{"skuId": "SKU-001", "adjustAmount": 10}

10  -> HTTP 200   success=true    data.flowNo=FLOW-001
500 -> HTTP 500   success=false   code=SYSTEM_ERROR
101 -> HTTP 200   success=false   code=A4500`,
    walkthrough: [
      "三种请求都走这条本地模拟路径。",
      "成功时读取流水号。",
      "保留服务出错的错误码。",
      "状态是 200，仍需读取 success 和业务码。",
    ],
    starter: `import json
import httpx
import pytest


def handler(request: httpx.Request):
    assert request.method == "POST"
    assert request.url.path == "/stock/adjust"
    assert request.headers["content-type"].startswith("application/json")
    payload = json.loads(request.content)
    assert payload["skuId"] == "SKU-001"
    amount = payload["adjustAmount"]
    assert type(amount) is int
    # TODO（你来完成） 根据 10、500、101 返回三种 httpx.Response
    raise NotImplementedError("补齐三种库存响应")


@pytest.fixture
def api_client():
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        yield client


@pytest.mark.parametrize("amount, status, success, code", [
    pytest.param(10, 200, True, "FLOW-001", id="success"),
    pytest.param(500, 500, False, "SYSTEM_ERROR", id="http_error"),
    pytest.param(101, 200, False, "A4500", id="business_error"),
])
def test_adjust(api_client, amount, status, success, code):
    response = api_client.post(
        "https://example.test/stock/adjust",
        json={"skuId": "SKU-001", "adjustAmount": amount},
    )
    # TODO（你来完成） 断言 HTTP 状态、业务成功标志以及流水号或错误码
    raise NotImplementedError("按参数核对响应")`,
    practiceFile: "test_08_http.py",
    verifyCommand: "python -m pytest -q test_08_http.py",
    expected: "3 passed。使用 -k business_error 单独运行时，应有 1 passed, 2 deselected。",
    hint: "成功看 data.flowNo，失败看 code。把断言写在对应测试中，保持三条独立的报告。",
    quiz: {
      question: "HTTP 200、success=false、code=A4500 和 business_error 的预期完全一致，pytest 怎么报告？",
      options: ["FAILED，因为业务失败", "ERROR，因为应该抛异常", "PASSED，因为两层结果都符合预期", "不收集这条测试"],
      correct: 2,
      explanation: "我们正在验证库存拒绝这条路径。它得到预期的错误码，测试通过。",
    },
    referenceAnswer: referenceAnswers[8],
  },
  9: {
    beforeYouStart: "下一关要把一件商品的库存从 10 减到 0。怎样找到 10 件可扣且未锁定的库存？用 monkeypatch 给查询函数提供固定数据，让测试只关注选择规则。两次测试可以在没有数据库的电脑上重复运行。",
    glossary: [
      { term: "Provider", meaning: "库存数据的来源，负责返回记录。" },
      { term: "Protocol", meaning: "约定提供者需要实现的方法，方便真实查询和替身使用同一接口。" },
      { term: "monkeypatch", meaning: "pytest 内置的临时替换工具，测试结束后还原。" },
      { term: "库存快照", meaning: "扣减前读到的库存记录，供筛选和后续恢复使用。" },
    ],
    answerPrerequisites: [
      { title: "定义查询能力", explanation: "Protocol 表达需要的方法。测试时可以用本地函数返回库存。", example: "def query_inventory(self, sku_id: str) -> list[dict]: ..." },
      { title: "换掉数据来源", explanation: "给具体实例的属性传入函数本身。pytest 会自动撤销。", example: "monkeypatch.setattr(source, \"query_inventory\", fake_query)" },
      { title: "边界也要测", explanation: "先排除已锁定的记录，再检查恰好等于最低数量时能否入选。", example: "row[\"available\"] >= minimum and row[\"locked\"] is False" },
      { title: "没有合适库存", explanation: "用 pytest.raises 检查异常和消息。", example: "with pytest.raises(LookupError, match=\"没有可用库存\"):" },
    ],
    exampleTitle: "三份快照，哪一份允许扣减 10 件？",
    example: `rows = [
    {"available": 15, "locked": True},
    {"available": 8, "locked": False},
    {"available": 10, "locked": False},
]`,
    walkthrough: [
      "数量够用，但这行已被锁定。",
      "未锁定，数量不够。",
      "最低 10 时可用。把下限变成 11，三条都不符合。",
    ],
    starter: `from typing import Protocol
import pytest


class StockProvider(Protocol):
    def query_inventory(self, sku_id: str) -> list[dict]: ...


class InventoryProvider:
    def query_inventory(self, sku_id):
        raise RuntimeError("测试时请提供本地库存数据")


def capture_inventory_snapshot(provider: StockProvider, sku_id):
    return provider.query_inventory(sku_id)


def select_available_sku(rows, minimum):
    # TODO（你来完成） 同时检查库存下限与锁定状态，没有合适的记录就抛 LookupError
    raise NotImplementedError("筛选可用库存")


@pytest.fixture
def provider(monkeypatch):
    source = InventoryProvider()

    def fake_query(sku_id):
        assert sku_id == "SKU-001"
        return [
            {"skuId": sku_id, "available": 15, "locked": True},
            {"skuId": sku_id, "available": 8, "locked": False},
            {"skuId": sku_id, "available": 10, "locked": False},
        ]

    # TODO（你来完成） 用 monkeypatch 把 source.query_inventory 临时换成 fake_query
    return source


def test_available(provider):
    rows = capture_inventory_snapshot(provider, "SKU-001")
    assert select_available_sku(rows, 10) == rows[2]


def test_unavailable(provider):
    rows = capture_inventory_snapshot(provider, "SKU-001")
    with pytest.raises(LookupError, match="没有可用库存"):
        select_available_sku(rows, 11)`,
    practiceFile: "test_09_provider.py",
    verifyCommand: "python -m pytest -q test_09_provider.py",
    expected: "2 passed。最低库存 10 能选中一条，最低库存 11 会按预期抛出异常。",
    hint: "如果看见“测试时请提供本地库存数据”，先查看 monkeypatch 替换的是不是当前的 source 实例。",
    quiz: {
      question: "想验证筛选逻辑，同时避免依赖数据库，应该替换哪个部分？",
      options: ["select_available_sku 的返回值", "query_inventory 的数据来源", "所有断言", "pytest 自身"],
      correct: 1,
      explanation: "替换查询入口，真实的门槛和锁定判断仍会执行，边界错误才有机会暴露。",
    },
    referenceAnswer: referenceAnswers[9],
  },
  10: {
    beforeYouStart: "第 8 块结束时，你能看到一行“最终库存 15”。现在要回答三个问题。库存真的清零了吗？服务失败时留下了什么？下一条用例还能从 10 开始吗？用 pytest 汇总测试结论，再打开对应的 JSON 看每次库存操作的细节。",
    glossary: [
      { term: "evidence", meaning: "本次业务执行的记录，包含请求、响应、错误和收尾结果。" },
      { term: "teardown.always", meaning: "即使调整失败也尝试恢复调整前的库存快照。" },
      { term: "MockTransport", meaning: "本地模拟成功和 HTTP 500，测试时无需启动库存服务。" },
      { term: "JUnit XML", meaning: "pytest 可以直接生成的机器可读报告，持续集成工具可以展示每条测试的结果。" },
    ],
    answerPrerequisites: [
      { title: "复用同一条流程", explanation: "每组数据先深拷贝 YAML，再给第一步请求设置数量。", example: "flow[\"steps\"][0][\"adjust_amount\"] = amount" },
      { title: "恢复库存", explanation: "把快照内容写回当前库存字典，再检查库存确实是 10。", example: "context[\"resolved_fixture\"].outputs.update(snapshot)" },
      { title: "区分两种结果", explanation: "失败用例期待业务结果为 False。检查错误码还能避免其他错误被误当成预期故障。", example: "assert evidence[\"success\"] is expected_success" },
      { title: "读取两份报告", explanation: "测试文件会写入两份 JSON。再传 --junitxml 让 pytest 输出整批测试的报告。", example: "python -m pytest -q tests/test_boss_mock.py --junitxml=inventory.xml" },
    ],
    exampleTitle: "为什么有一份业务记录失败，两条测试都能通过？",
    example: `clear          : 10 -> 0  -> 10   FLOW-001
server_error   : 10 -> 10 -> 10   SYSTEM_ERROR
pytest         : 2 passed`,
    walkthrough: [
      "清零成功，留下流水号，再恢复到 10。",
      "原始响应和错误信息进入失败记录。测试要求的正是服务失败且库存恢复。",
      "两条测试都满足各自的预期，汇总是 2 passed。",
    ],
    starter: `# ===== requirements/BOSS_01/requirement_cases.yaml =====
name: boss_01_after_sale
common_flow:
  setup:
    - action: fixture.resolve
      save_as: resolved_fixture
    - action: inventory.snapshot
      source: resolved_fixture
      save_as: before_snapshot
  steps:
    - action: request.build
      source: resolved_fixture
      adjust_amount: -10
      save_as: request
    - action: stock.adjust
      source: request
      save_as: processing_result
  assertions:
    - source: processing_result.response
      path: success
      equals: null  # TODO（你来完成） 成功时应为 true
    - source: processing_result.response
      path: data.flowNo
      exists: null  # TODO（你来完成） 要求返回流水号
  teardown:
    always:
      - action: fixture.restore
        source: before_snapshot

# ===== requirements/BOSS_01/adapters.py =====
from dataclasses import dataclass, field
from typing import Any


@dataclass
class ActionResult:
    success: bool
    request: dict[str, Any] | None = None
    response: dict[str, Any] | None = None
    outputs: dict[str, Any] = field(default_factory=dict)
    side_effects: list[str] = field(default_factory=list)
    error: str | None = None


def resolve_fixture(entry, context):
    return ActionResult(
        success=True,
        outputs={"skuId": "SKU-001", "available": 10},
    )


def inventory_snapshot(entry, context):
    fixture = context[entry["source"]].outputs
    return ActionResult(success=True, outputs=dict(fixture))


def build_request(entry, context):
    fixture = context[entry["source"]].outputs
    request = {
        "skuId": fixture["skuId"],
        "adjustAmount": entry["adjust_amount"],
    }
    return ActionResult(success=True, request=request, outputs=request)


def adjust_stock(entry, context):
    payload = context[entry["source"]].outputs
    response = context["client"].post(
        "https://example.test/stock/adjust",
        json=payload,
    )
    body = response.json()
    success = response.status_code < 400 and body.get("success") is True
    if success:
        context["resolved_fixture"].outputs["available"] = body["data"]["remainingStock"]
    return ActionResult(
        success=success,
        request=payload,
        response=body,
        outputs={"flowNo": body.get("data", {}).get("flowNo")},
        side_effects=["inventory adjusted"] if success else [],
        error=None if success else body.get("code", "stock adjust failed"),
    )


def restore_fixture(entry, context):
    snapshot = context[entry["source"]].outputs
    # TODO（你来完成） 用快照恢复 resolved_fixture.outputs 中的库存
    return ActionResult(
        success=True,
        outputs={"restored": snapshot},
        side_effects=["inventory restored"],
    )


ADAPTERS = {
    "fixture.resolve": resolve_fixture,
    "inventory.snapshot": inventory_snapshot,
    "request.build": build_request,
    "stock.adjust": adjust_stock,
    "fixture.restore": restore_fixture,
}

# ===== framework/runner.py =====
from requirements.BOSS_01.adapters import ActionResult


def read_path(value, path):
    current = value
    for part in path.split("."):
        current = current[part] if isinstance(current, dict) else getattr(current, part)
    return current


def validate_flow(flow, adapters):
    for section in ("setup", "steps", "assertions", "teardown"):
        if section not in flow:
            raise ValueError(f"缺少生命周期区段: {section}")
    if "always" not in flow["teardown"]:
        raise ValueError("teardown 缺少 always")

    executable = flow["setup"] + flow["steps"] + flow["teardown"]["always"]
    for entry in executable:
        action_name = entry.get("action")
        if not action_name:
            raise ValueError("步骤缺少 action")
        if action_name not in adapters:
            raise KeyError(f"未绑定 action: {action_name}")


def run_entry(entry, adapters, context):
    result = adapters[entry["action"]](entry, context)
    if not isinstance(result, ActionResult):
        raise TypeError("action 必须返回 ActionResult")
    if entry.get("save_as"):
        context[entry["save_as"]] = result
    return result


def run_flow(flow, adapters, context, case_id):
    validate_flow(flow, adapters)
    evidence = {
        "case_id": case_id,
        "success": False,
        "request": None,
        "response": None,
        "outputs": {},
        "side_effects": [],
        "error": None,
        "teardown": [],
    }

    try:
        for section in ("setup", "steps"):
            for entry in flow[section]:
                result = run_entry(entry, adapters, context)
                evidence["side_effects"].extend(result.side_effects)

        for rule in flow["assertions"]:
            source = read_path(context, rule["source"])
            actual = read_path(source, rule["path"])
            if "equals" in rule and actual != rule["equals"]:
                raise AssertionError(
                    f"{rule['source']}.{rule['path']} expected "
                    f"{rule['equals']!r}, got {actual!r}"
                )
            if rule.get("exists") is True and actual is None:
                raise AssertionError(f"{rule['source']}.{rule['path']} 不存在")
        evidence["success"] = True
    except Exception as error:
        evidence["error"] = f"{type(error).__name__}: {error}"
    finally:
        action_result = context.get("processing_result")
        if action_result:
            evidence["request"] = action_result.request
            evidence["response"] = action_result.response
            evidence["outputs"] = action_result.outputs
        for entry in flow["teardown"]["always"]:
            try:
                result = run_entry(entry, adapters, context)
                evidence["teardown"].append({
                    "action": entry["action"],
                    "success": result.success,
                    "available": result.outputs["restored"]["available"],
                })
                evidence["side_effects"].extend(result.side_effects)
            except Exception as teardown_error:
                evidence["teardown"].append({
                    "action": entry.get("action"),
                    "success": False,
                    "error": str(teardown_error),
                })
    return evidence

# ===== tests/test_boss_mock.py =====
from copy import deepcopy
import json
from pathlib import Path

import httpx
import pytest
import yaml

from framework.runner import run_flow, validate_flow
from requirements.BOSS_01.adapters import ADAPTERS


FLOW = yaml.safe_load(
    Path("requirements/BOSS_01/requirement_cases.yaml").read_text()
)["common_flow"]


def handler(request: httpx.Request):
    assert request.method == "POST"
    assert request.url.path == "/stock/adjust"
    payload = json.loads(request.content)
    assert payload["skuId"] == "SKU-001"
    if payload["adjustAmount"] == 500:
        return httpx.Response(500, json={"success": False, "code": "SYSTEM_ERROR"})
    assert payload["adjustAmount"] == -10
    return httpx.Response(200, json={
        "success": True, "data": {"flowNo": "FLOW-001", "remainingStock": 0},
    })


@pytest.fixture
def api_client():
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        yield client


@pytest.mark.parametrize("amount, expected_success", [
    pytest.param(-10, True, id="clear"),
    pytest.param(500, False, id="server_error"),
])
def test_boss_flow(api_client, amount, expected_success):
    flow = deepcopy(FLOW)
    flow["steps"][0]["adjust_amount"] = amount
    context = {"client": api_client}
    case_id = "boss_01_after_sale" if expected_success else "boss_01_error"
    evidence = run_flow(flow, ADAPTERS, context, case_id)

    path = Path("evidence") / f"{case_id}.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(evidence, ensure_ascii=False, indent=2), encoding="utf-8")
    # TODO（你来完成） 分别断言成功和服务报错，核对两条用例的请求、收尾记录和恢复后的库存
    raise NotImplementedError("核对两份证据")

# ===== evidence/boss_01_after_sale.json =====
{}`,
    practiceFile: null,
    verifyCommand: "python -m pytest -q tests/test_boss_mock.py --junitxml=inventory.xml",
    expected: "2 passed。evidence 目录生成成功与故障两份 JSON，项目根目录生成 inventory.xml。",
    hint: "先填 YAML，再补恢复动作，最后在测试中分别检查两种响应。比较 evidence.success 与 expected_success，不要把所有情况一律判为成功。",
    quiz: {
      question: "库存服务实际返回 HTTP 500，故障测试为什么仍然可以通过？",
      options: ["pytest 忽略了请求错误", "测试明确期待并核对 SYSTEM_ERROR 和恢复结果", "关闭客户端会清除失败", "因为另一条测试成功"],
      correct: 1,
      explanation: "业务记录失败和故障处理测试通过可以同时成立。两层结论回答的是不同问题。",
    },
    referenceAnswer: referenceAnswers[10],
  },
};

// 旧版“载入起步代码”会把模板保存成个人草稿。只有内容与旧模板完全一致时才升级，
// 避免把学习者真正修改过的答案覆盖掉。
const legacyStarterByLevel: Readonly<Record<number, string>> = {
  1: `def get_by_path(data: dict, path: str):
    # 1. current 从整个 data 开始
    # 2. 把 "data.flowNo" 拆成 ["data", "flowNo"]
    # 3. 逐层取值，找不到就报错
    pass`,
  2: `from copy import deepcopy

fixture = {"request": {"businessStatus": 710}}

case_a = deepcopy(fixture)
case_b = deepcopy(fixture)
# 修改 case_a，然后断言 case_b 未变`,
  3: `from importlib import import_module


def resolve_callable(ref: str):
    module_name, function_name = ref.split(":", 1)
    # 导入 module，取出 function，检查 callable
    pass`,
  4: `from dataclasses import dataclass, field
from typing import Any


@dataclass
class ActionResult:
    # 定义 success、request、response、outputs、side_effects
    pass`,
  5: `import pytest


@pytest.fixture
def api_client():
    # 创建 client
    # yield client
    # 关闭 client`,
  6: `from pydantic import BaseModel, model_validator


class FlowEntry(BaseModel):
    action: str | None = None
    request: dict | None = None
    # 增加组合校验`,
  7: `def run_entry(entry, adapters, context):
    # 找 handler
    # 执行 handler
    # 根据 save_as 保存结果`,
  8: `import json
import httpx


def handler(request: httpx.Request):
    # request 是 HTTPX 创建的对象，可读取：
    # request.method / request.url.path / request.content / request.headers
    payload = json.loads(request.content)
    # 按题目给定的 10 / 500 / 101 三种规则返回 httpx.Response`,
  9: `# 从一个混合 adapter 中标注：
# [Provider] 基础访问
# [Shared Action] 页面稳定动作
# [Requirement] 需求特有规则`,
  10: `requirements/BOSS_01/
├── constraint_spec.yaml
├── requirement_cases.yaml
├── adapters.py
└── source_queries.py`,
};

const knowledgeByLevel: Record<number, KnowledgePoint[]> = {
  1: [
    { term: "run_flow", plain: "执行一条流程的函数。", role: "测试负责选数据，Runner 负责按顺序调动作。", example: "report = run_flow(flow)" },
    { term: "test_chain", plain: "由 pytest 调用的普通函数。", role: "在这个函数里可以验证整份报告。", example: "def test_chain():" },
    { term: "make_cases", plain: "课程提供的数据工厂，每次新建三份流程。", role: "本关只取 chain，其余两份留给第三关。", example: "make_cases()[\"chain\"]" },
    { term: "assert", plain: "条件为假时抛出 AssertionError。", role: "测试函数用它检查整个流程返回的库存。", example: "assert report[\"available\"] == 15" },
  ],
  2: [
    { term: "deepcopy()", plain: "递归复制嵌套对象。", role: "把这组输入和其他用例的 steps 分开。", example: "first = deepcopy(flow)" },
    { term: "pytest.raises", plain: "用于验证预期异常。", role: "这里特意要求库存不足时出现 ValueError。", example: "with pytest.raises(ValueError):" },
    { term: "capsys", plain: "测试函数按名称请求 pytest 提供的输出捕获工具。", role: "检查 Runner 在失败时是否打印了收尾。", example: "capsys.readouterr().out" },
  ],
  3: [
    { term: "parametrize", plain: "让一条测试函数分别接收多行数据。", role: "每组输入都有独立的结果和重跑标识。", example: "@pytest.mark.parametrize(\"amount\", [-2, 5])" },
    { term: "make_cases", plain: "每次返回三份新的库存流程数据。", role: "用名称挑出一份交给 Runner。", example: "make_cases()[\"clear\"]" },
    { term: "run_flow", plain: "每次负责一条流程。", role: "测试可以重跑单条流程，同时保持步骤顺序。", example: "run_flow(flow)" },
  ],
  4: [
    { term: "@dataclass", plain: "根据字段定义创建数据类。", role: "为库存结果生成构造方法。", example: "ActionResult(success=True)" },
    { term: "field", plain: "配置数据类字段。", role: "让每次库存调整都有自己的结果容器。", example: "field(default_factory=dict)" },
    { term: "assert", plain: "遇到不相等的值会触发断言失败。", role: "pytest 在测试模块里展示两份字典的区别。", example: "assert result.outputs == expected" },
  ],
  5: [
    { term: "@pytest.fixture", plain: "把函数声明为可复用的测试依赖。", role: "每条库存用例都会拿到一个新客户端。", example: "def test_adjust(api_client, amount, expected):" },
    { term: "yield", plain: "暂停函数，稍后从下一行继续。", role: "在这一行交出客户端，测试完成后运行 close。", example: "yield client" },
    { term: "parametrize", plain: "为每组数据创建独立的测试。", role: "每组金额都能获得一份初始库存 10。", example: "@pytest.mark.parametrize(\"amount, expected\", [(-2, 8), (5, 15)])" },
    { term: "assert", plain: "检查本次运行的值。", role: "这里还检查客户端有没有被关闭。", example: "assert api_client.closed is False" },
  ],
  6: [
    { term: "class", plain: "class 用来定义一种对象的结构和行为。", role: "FlowEntry 类集中声明每个 YAML 步骤允许有哪些字段。", example: "class FlowEntry(BaseModel): ..." },
    { term: "| None", plain: "表示字段既可以是前面的类型，也可以没有值 None。", role: "action 和 request 单独看都可选，但组合规则要求至少存在一个。", example: "action: str | None = None" },
    { term: "装饰器 @", plain: "@ 开头的装饰器会给下面的函数或类附加能力。", role: "model_validator 告诉 Pydantic：这是模型级校验规则。", example: "@model_validator(mode=\"after\")" },
    { term: "self", plain: "self 表示当前正在被创建或操作的这个对象。", role: "通过 self.action 和 self.request 读取当前步骤的字段。", example: "if not self.action and not self.request:" },
  ],
  7: [
    { term: "Registry", plain: "动作名到函数的字典。", role: "adapters[name] 返回可调用对象。", example: "adapters[\"request.build\"]" },
    { term: "Adapter", plain: "接收统一参数，构造请求。", role: "从 context 取到 SKU，再把 amount 写成 adjustAmount。", example: "build_request(entry, context)" },
    { term: "save_as", plain: "为当前结果指定保存名称。", role: "下一步能找到上一步的 resolved_fixture。", example: "entry.get(\"save_as\")" },
    { term: "@pytest.fixture", plain: "pytest 在开始测试时提供依赖。", role: "这里返回空字典，一条测试单独用一份。", example: "def context(): return {}" },
  ],
  8: [
    { term: "回调 handler", plain: "回调是先交给另一个对象，等事件发生时再被调用的函数。", role: "MockTransport 收到请求后调用 handler，由它返回模拟响应。", example: "httpx.MockTransport(handler)" },
    { term: "httpx.Request", plain: "HTTPX 根据 client.post() 的参数构造出的请求对象，不是普通 dict。", role: "handler 通过它读取 HTTP 方法、地址、请求头和请求体。", example: "def handler(request: httpx.Request): ..." },
    { term: "request.method / content / headers", plain: "method 是请求方法；content 是 bytes 请求体；headers 是请求头集合。", role: "这些属性用于证明客户端真的发出了题目规定的请求。", example: "assert request.method == \"POST\"" },
    { term: "request.url.path", plain: "点号逐层读取对象属性，最终得到 URL 的路径部分。", role: "确认代码请求的是正确接口，而不是只检查响应。", example: "assert request.url.path == \"/app/stock/...\"" },
    { term: "json={...}", plain: "这里把 Python dict 作为 JSON 响应体交给 HTTPX。", role: "模拟真实后端返回 success 和 flowNo。", example: "httpx.Response(200, json={\"success\": True})" },
    { term: "Client / Transport", plain: "Client 负责发请求，Transport 决定请求真正送到哪里。", role: "换成 MockTransport 后，测试不会访问外部系统。", example: "httpx.Client(transport=transport)" },
  ],
  9: [
    { term: "monkeypatch", plain: "pytest 内置的临时替换工具。", role: "在每个库存测试里替换外部数据来源。", example: "monkeypatch.setattr(source, \"query_inventory\", fake_query)" },
    { term: "Provider", plain: "提供库存数据的对象。", role: "控制的是输入数据，选择规则仍由业务代码运行。", example: "source = InventoryProvider()" },
    { term: "函数参数", plain: "用形参声明依赖。", role: "测试声明 monkeypatch 后由 pytest 注入。", example: "def test_available(monkeypatch):" },
  ],
  10: [
    { term: "YAML 缩进", plain: "YAML 使用空格表达层级，同级内容必须对齐。", role: "setup、steps、assertions 和 teardown 是 common_flow 下的同级结构。", example: "common_flow: → 两个空格 → setup:" },
    { term: "冒号 :", plain: "YAML 中冒号左边是字段名，右边是字段值。", role: "action: fixture.resolve 表示 action 字段的值是 fixture.resolve。", example: "save_as: resolved_fixture" },
    { term: "短横线 -", plain: "YAML 中短横线表示列表里的一个元素。", role: "每个 - action 都是 setup 或 steps 列表中的一个步骤。", example: "- action: inventory.snapshot" },
    { term: "true", plain: "YAML 的 true 会被解析成 Python 的 True 布尔值。", role: "要求响应中的 success 字段必须为真。", example: "success: true" },
    { term: "点路径", plain: "用点号连接多个层级的字段名。", role: "先取 processing_result，再进入它的 response。", example: "source: processing_result.response" },
  ],
};

const inlineTokensByTerm: Record<string, string[]> = {
  "deepcopy()": ["deepcopy"],
  "class": ["class FlowEntry"],
  "装饰器 @": ["@model_validator"],
  "Registry": ["adapters"],
  "Adapter": ["resolve_fixture", "build_request"],
  "回调 handler": ["handler"],
  "request.method / content / headers": ["request.method", "request.content", "request.headers"],
  "json={...}": ["json="],
  "Client / Transport": ["Client", "Transport"],
  "Provider": ["InventoryProvider"],
  "函数参数": ["sku_id", "snapshot"],
  "冒号 :": ["action:"],
  "短横线 -": ["- action"],
  "点路径": ["processing_result.response"],
  "YAML 缩进": ["common_flow"],
};

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tokenPattern(value: string) {
  const escaped = escapeRegExp(value);
  const startsWithWord = /^[A-Za-z0-9_]/.test(value);
  const endsWithWord = /[A-Za-z0-9_]$/.test(value);
  return `${startsWithWord ? "\\b" : ""}${escaped}${endsWithWord ? "\\b" : ""}`;
}

function inlineTokensFor(code: string, knowledge: KnowledgePoint[]) {
  return knowledge.flatMap((item) =>
    (inlineTokensByTerm[item.term] ?? [item.term])
      .filter((token) => code.includes(token))
      .map((token) => ({ token, item })),
  );
}

function InteractiveCode({
  code,
  knowledge,
  onOpen,
}: {
  code: string;
  knowledge: KnowledgePoint[];
  onOpen: (item: KnowledgePoint) => void;
}) {
  const tokenEntries = inlineTokensFor(code, knowledge)
    .sort((left, right) => right.token.length - left.token.length);
  if (!tokenEntries.length) return code;

  const ownerByToken = new Map(tokenEntries.map((entry) => [entry.token, entry.item]));
  const pattern = new RegExp(`(${tokenEntries.map((entry) => tokenPattern(entry.token)).join("|")})`, "g");

  return code.split(pattern).map((part, index) => {
    const item = ownerByToken.get(part);
    if (!item) return part;
    return (
      <button
        className="interactive-code-term"
        type="button"
        key={`${part}-${index}`}
        title={`点击解释：${item.term}`}
        aria-label={`解释代码中的 ${item.term}`}
        onClick={() => onOpen(item)}
      >
        {part}
      </button>
    );
  });
}

const storageKey = "python-framework-quest-v2";
const legacyStorageKey = "python-framework-quest-v1";
const codexChatStorageKey = "python-framework-quest-codex-chats-v1";
const syncMetaStorageKey = "python-framework-quest-sync-meta-v1";
const courseId = "python-framework";
// 旧课的云端讲解仍然保留，避免按同一个序号覆盖新版库存例子。
const lessonContentPrefix = courseId + ".stock-v1";
const localCodexBridge = "http://127.0.0.1:4317";
const localCodexHealthUrl = `${localCodexBridge}/health`;
const localLearningOrigin = "http://127.0.0.1:3000";
const localTransferKind = "python-framework-quest-local-transfer-v1";

function localCodexRequestUrl(path: "/health" | "/chat") {
  return window.location.origin === localLearningOrigin
    ? `/local-codex${path}`
    : `${localCodexBridge}${path}`;
}

type GradeSubmission = {
  id: number;
  levelId: number;
  answer: string;
  status: "pending" | "judging" | "completed";
  grade: TaskGrade | null;
  createdAt: string;
  updatedAt: string;
};

type LocalCodexStatus = "checking" | "ready" | "blocked" | "not_ready";
type CloudSyncStatus = "loading" | "saving" | "synced" | "offline" | "local";

type LearningSyncResponse = {
  courseId?: string;
  state?: LearningSyncState | null;
  revision?: number;
  updatedAt?: string | null;
  error?: string;
};



export default function Home({ chapterId }: { chapterId?: number }) {
  const currentChapter = chapterId ? getPythonCourseChapter(chapterId) : undefined;
  const localLearningUrl = `${localLearningOrigin}${chapterId
    ? `/courses/python-framework/chapters/${chapterId}`
    : "/courses/python-framework"}`;
  const visibleLevels = currentChapter
    ? levels.filter((level) => currentChapter.levelIds.includes(level.id))
    : [];
  const [completed, setCompleted] = useState<number[]>([]);
  const [quizPassed, setQuizPassed] = useState<number[]>([]);
  const [quizSelections, setQuizSelections] = useState<Record<number, number>>({});
  const [quizFeedback, setQuizFeedback] = useState<Record<number, string>>({});
  const [stageUnlocked, setStageUnlocked] = useState<Record<number, number>>({});
  const [activeStages, setActiveStages] = useState<Record<number, number>>({});
  const [taskDrafts, setTaskDrafts] = useState<Record<number, string>>({});
  const [taskGrades, setTaskGrades] = useState<Record<number, TaskGrade>>({});
  const [gradeSubmissions, setGradeSubmissions] = useState<Record<number, GradeSubmission>>({});
  const [gradingLevel, setGradingLevel] = useState<number | null>(null);
  const [gradingErrors, setGradingErrors] = useState<Record<number, string>>({});
  const [queueLoading, setQueueLoading] = useState(Boolean(chapterId));
  const [queueError, setQueueError] = useState("");
  const [localCodexStatus, setLocalCodexStatus] = useState<LocalCodexStatus>(chapterId ? "checking" : "blocked");
  const [localCodexMessage, setLocalCodexMessage] = useState("");
  const [codexChats, setCodexChats] = useState<Record<number, CodexChatMessage[]>>({});
  const [codexChatDrafts, setCodexChatDrafts] = useState<Record<number, string>>({});
  const [codexBusyLevel, setCodexBusyLevel] = useState<number | null>(null);
  const [codexErrors, setCodexErrors] = useState<Record<number, string>>({});
  const [activeKnowledge, setActiveKnowledge] = useState<KnowledgePoint | null>(null);
  const [openId, setOpenId] = useState(currentChapter?.levelIds[0] ?? 1);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!currentChapter) return;
    const openLinkedLevel = () => {
      const id = Number(window.location.hash.match(/^#level-(\d+)$/)?.[1]);
      if (currentChapter.levelIds.includes(id)) setOpenId(id);
    };
    openLinkedLevel();
    window.addEventListener("hashchange", openLinkedLevel);
    return () => window.removeEventListener("hashchange", openLinkedLevel);
  }, [currentChapter]);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>("loading");
  const [cloudSyncMessage, setCloudSyncMessage] = useState("正在读取账号学习记录…");
  const {
    canEdit: canEditCourseContent,
    content: editableContent,
    editor: renderContentEditor,
  } = useCourseContent({
    courseId,
    courseTitle: "Python 框架基础",
    enabled: Boolean(chapterId),
    disabledOrigin: localLearningOrigin,
  });
  const snapshotRef = useRef<LearningSyncState>(emptyLearningState());
  const taskDraftsRef = useRef<Record<number, string>>({});
  const syncRevisionRef = useRef(0);
  const syncTimerRef = useRef<number | null>(null);

  function contentEditor(
    levelId: number,
    section: string,
    contentKey: string,
    fields: Array<{ name: string; label: string; value: string; multiline?: boolean; code?: boolean }>,
  ) {
    return renderContentEditor({
      levelId,
      section,
      contentKey,
      fields,
    });
  }

  const writeLocalSnapshot = useCallback((snapshot: LearningSyncState) => {
    window.localStorage.setItem(storageKey, JSON.stringify(snapshot.progress));
    window.localStorage.setItem(codexChatStorageKey, JSON.stringify(snapshot.chats));
    window.localStorage.setItem(syncMetaStorageKey, JSON.stringify({ clocks: snapshot.clocks }));
  }, []);

  const applySnapshot = useCallback((snapshot: LearningSyncState) => {
    snapshotRef.current = snapshot;
    taskDraftsRef.current = snapshot.progress.taskDrafts;
    setCompleted(snapshot.progress.completed);
    setQuizPassed(snapshot.progress.quizPassed);
    setStageUnlocked(snapshot.progress.stageUnlocked);
    setTaskDrafts(snapshot.progress.taskDrafts);
    setTaskGrades(snapshot.progress.taskGrades);
    setCodexChats(snapshot.chats);
    setActiveStages((current) => ({ ...snapshot.progress.stageUnlocked, ...current }));
    writeLocalSnapshot(snapshot);
  }, [writeLocalSnapshot]);

  const pushStateToCloud = useCallback(async () => {
    if (window.location.origin === localLearningOrigin) {
      setCloudSyncStatus("local");
      setCloudSyncMessage("本机模式已保存；返回线上页面后会同步到账号");
      return;
    }

    setCloudSyncStatus("saving");
    setCloudSyncMessage("正在同步到账号…");
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const sent = snapshotRef.current;
      try {
        const response = await fetch("/api/learning-sync", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            courseId,
            state: sent,
            baseRevision: syncRevisionRef.current,
          }),
        });
        const result = await response.json() as LearningSyncResponse;
        if (response.status === 401) {
          setCloudSyncStatus("local");
          setCloudSyncMessage("当前页面没有登录身份，进度暂存在本机");
          return;
        }
        if (response.status === 409) {
          const remote = result.state
            ? normalizeLearningState(result.state.progress, result.state.chats, result.state.clocks)
            : emptyLearningState();
          syncRevisionRef.current = result.revision ?? 0;
          applySnapshot(mergeLearningStates(snapshotRef.current, remote));
          continue;
        }
        if (!response.ok || !result.state) throw new Error(result.error ?? "云端暂时不可用");

        syncRevisionRef.current = result.revision ?? syncRevisionRef.current + 1;
        if (!sameLearningState(snapshotRef.current, sent)) continue;
        setCloudSyncStatus("synced");
        setCloudSyncMessage("已同步到账号 · 换电脑登录即可继续");
        return;
      } catch (error) {
        setCloudSyncStatus("offline");
        setCloudSyncMessage(error instanceof Error ? `本机已保存 · ${error.message}` : "本机已保存 · 稍后自动重试");
        return;
      }
    }
    setCloudSyncStatus("offline");
    setCloudSyncMessage("检测到其他电脑正在更新，本机记录已保留，请稍后重试");
  }, [applySnapshot]);

  const scheduleCloudSync = useCallback((delay = 700) => {
    if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    if (window.location.origin === localLearningOrigin) {
      setCloudSyncStatus("local");
      setCloudSyncMessage("本机模式已保存；返回线上页面后会同步到账号");
      return;
    }
    setCloudSyncStatus("saving");
    setCloudSyncMessage("修改已保存，准备同步…");
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void pushStateToCloud();
    }, delay);
  }, [pushStateToCloud]);

  const persistSnapshot = useCallback((snapshot: LearningSyncState, changedKeys: string[]) => {
    const stamped = stampLearningState(snapshot, changedKeys);
    snapshotRef.current = stamped;
    writeLocalSnapshot(stamped);
    scheduleCloudSync();
  }, [scheduleCloudSync, writeLocalSnapshot]);

  useEffect(() => {
    let active = true;
    try {
      if (window.name) {
        const transfer = JSON.parse(window.name) as { kind?: string; progress?: unknown; chats?: unknown };
        if (transfer.kind === localTransferKind) {
          if (typeof transfer.progress === "string" && transfer.progress.length <= 100_000) {
            window.localStorage.setItem(storageKey, transfer.progress);
          }
          if (typeof transfer.chats === "string" && transfer.chats.length <= 200_000) {
            window.localStorage.setItem(codexChatStorageKey, transfer.chats);
          }
          window.name = "";
        }
      }
      let stored = window.localStorage.getItem(storageKey);
      if (!stored) {
        const legacy = window.localStorage.getItem(legacyStorageKey);
        if (legacy) {
          const previousCompleted = JSON.parse(legacy) as number[];
          stored = JSON.stringify({
            completed: previousCompleted,
            quizPassed: previousCompleted,
          });
        }
      }
      const progressState = stored ? JSON.parse(stored) as Partial<ProgressState> : {};
      const storedChats = window.localStorage.getItem(codexChatStorageKey);
      const chats = storedChats ? JSON.parse(storedChats) as Record<number, CodexChatMessage[]> : {};
      const storedMeta = window.localStorage.getItem(syncMetaStorageKey);
      const meta = storedMeta ? JSON.parse(storedMeta) as { clocks?: Record<string, string> } : {};
      const local = normalizeLearningState(progressState, chats, meta.clocks);
      applySnapshot(local);
    } catch {
      applySnapshot(emptyLearningState());
    } finally {
      setReady(true);
    }

    if (window.location.origin === localLearningOrigin) {
      setCloudSyncStatus("local");
      setCloudSyncMessage("本机模式已保存；返回线上页面后会同步到账号");
      return () => { active = false; };
    }

    const loadCloudState = async () => {
      try {
        const response = await fetch("/api/learning-sync", { headers: { Accept: "application/json" }, cache: "no-store" });
        const result = await response.json() as LearningSyncResponse;
        if (!active) return;
        if (response.status === 401) {
          setCloudSyncStatus("local");
          setCloudSyncMessage("请登录 ChatGPT 账户后启用跨电脑同步");
          return;
        }
        if (!response.ok) throw new Error(result.error ?? "读取云端记录失败");
        syncRevisionRef.current = result.revision ?? 0;
        const remote = result.state
          ? normalizeLearningState(result.state.progress, result.state.chats, result.state.clocks)
          : emptyLearningState();
        const merged = mergeLearningStates(snapshotRef.current, remote);
        applySnapshot(merged);
        if (!result.state || !sameLearningState(merged, remote)) {
          await pushStateToCloud();
        } else {
          setCloudSyncStatus("synced");
          setCloudSyncMessage("已同步到账号 · 换电脑登录即可继续");
        }
      } catch (error) {
        if (!active) return;
        setCloudSyncStatus("offline");
        setCloudSyncMessage(error instanceof Error ? `本机已保存 · ${error.message}` : "本机已保存 · 云端暂时不可用");
      }
    };
    void loadCloudState();
    return () => {
      active = false;
      if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    };
  }, [applySnapshot, pushStateToCloud]);

  const checkLocalCodex = useCallback(async (timeoutMs = 10_000, showChecking = false) => {
    if (showChecking) {
      setLocalCodexStatus("checking");
      setLocalCodexMessage("正在等待浏览器完成本地网络授权…");
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const healthUrl = localCodexRequestUrl("/health");
      const requestInit: RequestInit & { targetAddressSpace?: "local" } = {
        signal: controller.signal,
        cache: "no-store",
      };
      if (healthUrl.startsWith("http")) requestInit.targetAddressSpace = "local";
      const response = await fetch(healthUrl, requestInit);
      const result = await response.json() as { ok?: boolean; message?: string };
      if (response.ok && result.ok) {
        setLocalCodexStatus("ready");
        setLocalCodexMessage(result.message ?? "本机 Codex 已连接");
      } else {
        setLocalCodexStatus("not_ready");
        setLocalCodexMessage(result.message ?? "本机服务已启动，但 Codex 尚未登录");
      }
    } catch (error) {
      setLocalCodexStatus("blocked");
      setLocalCodexMessage(error instanceof DOMException && error.name === "AbortError"
        ? "连接等待超时。请检查浏览器是否正在等待本地网络授权。"
        : "网页无法访问本机服务。服务可能未启动，或浏览器尚未允许本地网络访问。");
    } finally {
      window.clearTimeout(timeout);
    }
  }, []);

  useEffect(() => {
    if (!chapterId || window.location.origin !== localLearningOrigin) {
      setLocalCodexStatus("blocked");
      return;
    }
    void checkLocalCodex(10_000);
    const timer = window.setInterval(() => void checkLocalCodex(4_000), 30_000);
    return () => window.clearInterval(timer);
  }, [chapterId, checkLocalCodex]);

  useEffect(() => {
    if (!chapterId) return;
    let active = true;
    const loadQueue = async () => {
      try {
        const response = await fetch("/api/course-grade", { headers: { Accept: "application/json" } });
        const result = await response.json() as { submissions?: GradeSubmission[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "批改队列暂时不可用");
        if (!active) return;
        const latest = (result.submissions ?? []).reduce<Record<number, GradeSubmission>>((current, item) => {
          if (!current[item.levelId]) current[item.levelId] = item;
          return current;
        }, {});
        setGradeSubmissions(latest);
        setQueueError("");
      } catch (error) {
        if (active) setQueueError(error instanceof Error ? error.message : "批改队列暂时不可用");
      } finally {
        if (active) setQueueLoading(false);
      }
    };
    void loadQueue();
    const timer = window.setInterval(() => void loadQueue(), 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [chapterId]);
  useEffect(() => {
    if (!activeKnowledge) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveKnowledge(null);
    };
    document.addEventListener("keydown", closeOnEscape);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = "";
    };
  }, [activeKnowledge]);

  const progress = Math.round((completed.length / levels.length) * 100);
  const nextLevel = levels.find((level) => !completed.includes(level.id));
  const rank = useMemo(() => {
    if (completed.length === 10) return "框架宗师";
    if (completed.length >= 7) return "破阵高手";
    if (completed.length >= 4) return "入阵行者";
    return "初入江湖";
  }, [completed]);

  function isUnlocked(id: number) {
    return id === 1 || completed.includes(id - 1) || completed.includes(id);
  }

  function saveProgress(
    nextCompleted = completed,
    nextQuizPassed = quizPassed,
    nextStageUnlocked = stageUnlocked,
    nextTaskDrafts = taskDrafts,
    nextTaskGrades = taskGrades,
    changedKeys: string[] = [],
  ) {
    persistSnapshot({
      ...snapshotRef.current,
      progress: {
        completed: nextCompleted,
        quizPassed: nextQuizPassed,
        stageUnlocked: nextStageUnlocked,
        taskDrafts: nextTaskDrafts,
        taskGrades: nextTaskGrades,
      },
    }, changedKeys);
  }

  function updateTaskDraft(id: number, value: string) {
    const nextDrafts = { ...taskDraftsRef.current, [id]: value };
    taskDraftsRef.current = nextDrafts;
    const nextTaskGrades = { ...snapshotRef.current.progress.taskGrades };
    delete nextTaskGrades[id];
    setTaskDrafts(nextDrafts);
    setTaskGrades(nextTaskGrades);
    saveProgress(completed, quizPassed, stageUnlocked, nextDrafts, nextTaskGrades, [
      `progress.taskDrafts.${id}`,
      `progress.taskGrades.${id}`,
    ]);
  }

  function unlockedStage(id: number) {
    if (completed.includes(id) || quizPassed.includes(id)) return 5;
    return Math.max(1, Math.min(5, stageUnlocked[id] ?? 1));
  }

  function activeStage(id: number) {
    return Math.max(1, Math.min(unlockedStage(id), activeStages[id] ?? unlockedStage(id)));
  }

  function advanceStage(id: number, stage: number) {
    const nextStage = Math.min(5, stage + 1);
    const nextUnlocked = { ...stageUnlocked, [id]: Math.max(unlockedStage(id), nextStage) };
    setStageUnlocked(nextUnlocked);
    setActiveStages((current) => ({ ...current, [id]: nextStage }));
    saveProgress(completed, quizPassed, nextUnlocked, taskDrafts, taskGrades, [`progress.stageUnlocked.${id}`]);
  }

  function selectStage(id: number, stage: number) {
    if (stage > unlockedStage(id)) return;
    setActiveStages((current) => ({ ...current, [id]: stage }));
  }

  function answerForLevel(id: number, drafts: Record<number, string>) {
    if (!Object.prototype.hasOwnProperty.call(drafts, id)) return supportByLevel[id].starter;
    const savedDraft = drafts[id];
    if (savedDraft.trim() === legacyStarterByLevel[id]?.trim()) return supportByLevel[id].starter;
    return savedDraft;
  }

  async function submitTask(id: number) {
    const answer = answerForLevel(id, taskDraftsRef.current).trim();
    if (answer.length < 30) {
      setGradingErrors((current) => ({ ...current, [id]: "请至少写 30 个字符，包含你的代码或实现思路。" }));
      return;
    }

    setGradingLevel(id);
    setGradingErrors((current) => ({ ...current, [id]: "" }));
    try {
      const response = await fetch("/api/course-grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "enqueue", levelId: id, answer }),
      });
      const result = await response.json() as { submission?: GradeSubmission; error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "DeepSeek 备用批改失败，请稍后重试。");
      }
      if (result.submission) setGradeSubmissions((current) => ({ ...current, [id]: result.submission as GradeSubmission }));
    } catch (error) {
      setGradingErrors((current) => ({
        ...current,
        [id]: error instanceof Error ? error.message : "DeepSeek 备用批改失败，请稍后重试。",
      }));
    } finally {
      setGradingLevel(null);
    }
  }

  function saveCodexChats(nextChats: Record<number, CodexChatMessage[]>, changedLevel: number) {
    setCodexChats(nextChats);
    persistSnapshot({ ...snapshotRef.current, chats: nextChats }, [`chats.${changedLevel}`]);
  }

  function enterLocalLearningMode() {
    window.name = JSON.stringify({
      kind: localTransferKind,
      progress: window.localStorage.getItem(storageKey),
      chats: window.localStorage.getItem(codexChatStorageKey),
    });
    window.location.assign(localLearningUrl);
  }

  async function sendToTutor(level: Level, suggestedMessage?: string, includeHistory = true) {
    const answer = answerForLevel(level.id, taskDraftsRef.current).trim();
    const message = (suggestedMessage ?? codexChatDrafts[level.id] ?? "").trim();
    if (answer.length < 30) {
      setCodexErrors((current) => ({ ...current, [level.id]: "请先在上面的答案框中写至少 30 个字符。" }));
      return;
    }
    if (!message) {
      setCodexErrors((current) => ({ ...current, [level.id]: "请输入想对 Codex 说的话。" }));
      return;
    }

    const previous = codexChats[level.id] ?? [];
    const userMessage: CodexChatMessage = { role: "user", content: message, createdAt: new Date().toISOString() };
    const withUser = { ...codexChats, [level.id]: [...previous, userMessage] };
    saveCodexChats(withUser, level.id);
    setCodexChatDrafts((current) => ({ ...current, [level.id]: "" }));
    setCodexBusyLevel(level.id);
    setCodexErrors((current) => ({ ...current, [level.id]: "" }));

    try {
      const hostedTutor = window.location.origin !== localLearningOrigin;
      const chatUrl = hostedTutor ? "/api/learning-chat" : localCodexRequestUrl("/chat");
      const requestInit: RequestInit & { targetAddressSpace?: "local" } = {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level: { id: level.id, title: level.title, task: level.task, acceptance: level.acceptance },
          answer,
          message,
          history: includeHistory ? previous : [],
        }),
      };
      if (!hostedTutor && chatUrl.startsWith("http")) requestInit.targetAddressSpace = "local";
      const response = await fetch(chatUrl, requestInit);
      const result = await response.json() as { reply?: string; grade?: TaskGrade | null; error?: string };
      if (!response.ok || !result.reply) throw new Error(result.error ?? `${hostedTutor ? "DeepSeek" : "本机 Codex"} 没有返回有效回复`);

      const assistantMessage: CodexChatMessage = { role: "assistant", content: result.reply, createdAt: new Date().toISOString() };
      saveCodexChats({ ...withUser, [level.id]: [...withUser[level.id], assistantMessage] }, level.id);
      if (result.grade) {
        const nextGrades = { ...taskGrades, [level.id]: result.grade };
        setTaskGrades(nextGrades);
        if (result.grade.passed) {
          const nextUnlocked = { ...stageUnlocked, [level.id]: 5 };
          setStageUnlocked(nextUnlocked);
          saveProgress(completed, quizPassed, nextUnlocked, taskDrafts, nextGrades, [
            `progress.stageUnlocked.${level.id}`,
            `progress.taskGrades.${level.id}`,
          ]);
        } else {
          saveProgress(completed, quizPassed, stageUnlocked, taskDrafts, nextGrades, [`progress.taskGrades.${level.id}`]);
        }
      }
    } catch (error) {
      if (error instanceof TypeError && window.location.origin === localLearningOrigin) {
        setLocalCodexStatus("blocked");
        setLocalCodexMessage("对话请求被浏览器拦截。请重新允许本站访问本地网络后再试。");
      }
      setCodexErrors((current) => ({ ...current, [level.id]: error instanceof Error ? error.message : "学习助教调用失败" }));
    } finally {
      setCodexBusyLevel(null);
    }
  }

  function checkQuiz(id: number) {
    const selected = quizSelections[id];
    const quiz = supportByLevel[id].quiz;
    if (selected === undefined) {
      setQuizFeedback((current) => ({ ...current, [id]: "请先选择一个答案，再点击检查。" }));
      return;
    }

    if (selected === quiz.correct) {
      const nextQuizPassed = quizPassed.includes(id) ? quizPassed : [...quizPassed, id].sort((a, b) => a - b);
      setQuizPassed(nextQuizPassed);
      setQuizFeedback((current) => ({ ...current, [id]: `答对了。${quiz.explanation}` }));
      saveProgress(completed, nextQuizPassed, stageUnlocked, taskDrafts, taskGrades, ["progress.quizPassed"]);
      return;
    }

    setQuizFeedback((current) => ({ ...current, [id]: `还没答对。${quiz.explanation}` }));
  }

  function completeLevel(id: number) {
    if (!completed.includes(id) && !quizPassed.includes(id)) return;
    const next = completed.includes(id)
      ? completed.filter((item) => item !== id)
      : [...completed, id].sort((a, b) => a - b);
    setCompleted(next);
    saveProgress(next, quizPassed, stageUnlocked, taskDrafts, taskGrades, [`progress.completed.${id}`]);
    if (!completed.includes(id) && id < levels.length) {
      const nextLevel = levels.find((level) => level.id === id + 1);
      const nextChapter = getChapterForLevel(id + 1);
      if (nextLevel && nextChapter?.id === currentChapter?.id) {
        setOpenId(id + 1);
        window.setTimeout(() => document.getElementById(`level-${id + 1}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
      } else if (nextChapter) {
        window.location.href = `/courses/python-framework/chapters/${nextChapter.id}#level-${id + 1}`;
      }
    }
  }

  async function resetProgress() {
    const online = window.location.origin !== localLearningOrigin;
    if (!window.confirm(online
      ? "确定清空此账号在所有电脑上的学习进度、草稿和助教对话吗？服务器里的批改队列不会删除。"
      : "确定清空这台电脑上的学习进度、草稿和助教对话吗？")) return;
    if (online) {
      setCloudSyncStatus("saving");
      setCloudSyncMessage("正在清空账号学习记录…");
      try {
        const response = await fetch("/api/learning-sync", { method: "DELETE" });
        const result = await response.json() as LearningSyncResponse;
        if (!response.ok) throw new Error(result.error ?? "云端记录清空失败");
        syncRevisionRef.current = 0;
      } catch (error) {
        setCloudSyncStatus("offline");
        setCloudSyncMessage(error instanceof Error ? error.message : "云端记录清空失败");
        return;
      }
    }
    setCompleted([]);
    setQuizPassed([]);
    setQuizSelections({});
    setQuizFeedback({});
    setStageUnlocked({});
    setActiveStages({});
    setTaskDrafts({});
    setTaskGrades({});
    setGradingErrors({});
    setCodexChats({});
    setCodexChatDrafts({});
    setCodexErrors({});
    setOpenId(currentChapter?.levelIds[0] ?? 1);
    snapshotRef.current = emptyLearningState();
    window.localStorage.removeItem(storageKey);
    window.localStorage.removeItem(legacyStorageKey);
    window.localStorage.removeItem(codexChatStorageKey);
    window.localStorage.removeItem(syncMetaStorageKey);
    setCloudSyncStatus(online ? "synced" : "local");
    setCloudSyncMessage(online ? "账号学习记录已清空" : "本机学习记录已清空");
  }

  const nextLevelHref = nextLevel
    ? `/courses/python-framework/chapters/${getChapterForLevel(nextLevel.id)?.id}#level-${nextLevel.id}`
    : "/courses/python-framework/chapters/1";

  return (
    <main className={`course-workspace stock-course ${ready ? "ready" : ""}`}>
      <header className="suite-topbar course-suite-topbar">
        <div>
          <strong>学习中心 · Python 框架基础</strong>
          <span>{currentChapter ? `${currentChapter.title} · 一次专注一个学习步骤` : "四章十关 · 用同一个库存项目学 pytest"}</span>
        </div>
        <div className="suite-live"><i />{currentChapter ? `${completed.filter((id) => currentChapter.levelIds.includes(id)).length} / ${currentChapter.levelIds.length} 关` : `${completed.length} / ${levels.length} 关`}</div>
      </header>
      <header className="hero">
        <nav>
          <a className="brand" href="/learn"><i>PY</i> Python 框架修炼</a>
          <div className="nav-actions">
            <a className="text-button course-back" href={currentChapter ? "/courses/python-framework" : "/learn"}>{currentChapter ? "← 返回章节选择" : "← 返回学习中心"}</a>
            <a className="text-button" href="/grading-queue">在线批改记录</a>
            {canEditCourseContent && <span className="course-editor-permission"><i />课程编辑权限已启用</span>}
            <span className="rank">Python 段位 <b>{rank}</b></span>
            <button className="text-button" onClick={() => void resetProgress()}>重置进度</button>
          </div>
        </nav>
        <div className="hero-grid">
          <section>
            <p className="eyebrow">{currentChapter ? `PYTHON QUEST · CHAPTER ${currentChapter.id}` : "PYTHON FRAMEWORK QUEST"}</p>
            <h1>{currentChapter ? currentChapter.title : <>从库存脚本到<br /><em>pytest 自动化测试</em></>}</h1>
            <p className="lead">{currentChapter?.subtitle ?? "你已经能用 Python 检查库存了。如果第一条用例失败，怎么知道其他用例有没有问题？接着第 8 块的 run_flow，一次解决一个测试难题。"}</p>
            <a className="hero-cta" href={currentChapter ? `#level-${currentChapter.levelIds.find((id) => !completed.includes(id)) ?? currentChapter.levelIds[0]}` : nextLevelHref}>{currentChapter ? "进入本章关卡" : nextLevel ? `继续第 ${nextLevel.id} 关` : "回看四章"} <span>→</span></a>
          </section>
          <aside className="progress-card">
            <div className="progress-top"><span>Python 当前进度</span><strong>{progress}%</strong></div>
            <div className="bar"><i style={{ width: `${progress}%` }} /></div>
            <p>{completed.length} / {levels.length} 关已通过</p>
            <div className={`course-sync-state ${cloudSyncStatus}`} role="status" aria-live="polite">
              <i aria-hidden="true" />
              <span>{cloudSyncMessage}</span>
              {cloudSyncStatus === "offline" && (
                <button type="button" onClick={() => void pushStateToCloud()}>重试</button>
              )}
            </div>
            <ol>{levels.map((level) => <li className={completed.includes(level.id) ? "lit" : ""} key={level.id} title={level.title}>{level.id}</li>)}</ol>
          </aside>
        </div>
      </header>

      {!currentChapter && <section className="principles" aria-label="学习方法">
        <article><b>01</b><div><h2>复用库存流程</h2><p>库存从 10 到 8、13、15。三次调整，一条完整用例。</p></div></article>
        <article><b>02</b><div><h2>故意让第一条失败</h2><p>把第一步预期写成 9，看看另外两条独立用例能不能继续跑。</p></div></article>
        <article><b>03</b><div><h2>只重跑失败项</h2><p>改回 8，用 pytest 的 --lf 重跑失败用例，再检查全部结果。</p></div></article>
      </section>}

      {!currentChapter && <section className="framework-prelude" aria-labelledby="framework-prelude-title">
        <div className="framework-prelude-copy">
          <p>START HERE · STEP 00</p>
          <h2 id="framework-prelude-title">先完成 8 块课前积木</h2>
          <span>第一次接触 Runner？从普通加减法开始，把库存调整写成 run_flow，再进入四章正式课程。已经做完积木就直接从下方第一关开始。</span>
          <small>课前预备 · 8 个可运行例子 · 不计入正式课程进度</small>
        </div>
        <div className="framework-prelude-flow" aria-label="课前积木学习顺序">
          <span>普通计算</span><i>→</i><span>函数</span><i>→</i><span>断言</span><i>→</i><span>多组数据</span><i>→</i><span>Runner</span>
        </div>
        <a href="/courses/python-framework/building-blocks">从第 1 块开始 <b>→</b></a>
      </section>}

      <section className="map-section" id="roadmap">
        <div className="section-heading">
          <p>{currentChapter ? "CHAPTER LEVELS" : "THE ROADMAP"}</p>
          <h2>{currentChapter ? `${currentChapter.shortTitle} · 本章关卡` : "四章修炼地图"}</h2>
          <span>{currentChapter ? "每关一次只展开一个学习步骤，完成后自动进入下一步。" : "做完积木后，从第 1 关开始。四章共用一个库存项目，每一关都可以单独验证。"}</span>
        </div>

        {!currentChapter ? (
          <>
          <div className="stock-entry">
            <a href={nextLevelHref}>{nextLevel ? nextLevel.id === 1 ? "已完成积木，进入库存第 1 关" : "继续库存第 " + nextLevel.id + " 关" : "回顾库存测试"} <span aria-hidden="true">→</span></a>
          </div>
          <StockPracticeDownload />
          <div className="chapter-grid">
            {pythonCourseChapters.map((chapter) => {
              const chapterCompleted = chapter.levelIds.filter((id) => completed.includes(id)).length;
              const chapterUnlocked = chapter.id === 1 || completed.includes(chapter.levelIds[0] - 1);
              return (
                <article className={`chapter-card ${chapterCompleted === chapter.levelIds.length ? "complete" : ""} ${!chapterUnlocked ? "locked" : ""}`} key={chapter.id}>
                  <span>CHAPTER {String(chapter.id).padStart(2, "0")}</span>
                  <h3>{chapter.title}</h3>
                  <p>{chapter.subtitle}</p>
                  <ol className="stock-lessons" start={chapter.levelIds[0]}>
                    {chapter.levelIds.map((id) => <li key={id}>{levels[id - 1].title}</li>)}
                  </ol>
                  <div><b>{chapterCompleted} / {chapter.levelIds.length} 关完成</b><i>{chapter.levelIds.map((id) => `L${id}`).join(" · ")}</i></div>
                  {chapterUnlocked
                    ? <a href={`/courses/python-framework/chapters/${chapter.id}`}>进入本章 <b>→</b></a>
                    : <span className="chapter-locked-label">完成上一章后解锁</span>}
                </article>
              );
            })}
          </div>
          </>
        ) : <div className="quest-map">
          {visibleLevels.map((level) => {
            const done = completed.includes(level.id);
            const support = supportByLevel[level.id];
            const knowledge = knowledgeByLevel[level.id];
            const inlineKnowledgeTerms = new Set(inlineTokensFor(level.code, knowledge).map((entry) => entry.item.term));
            const supplementalKnowledge = knowledge.filter((item) => !inlineKnowledgeTerms.has(item.term));
            const passedQuiz = quizPassed.includes(level.id);
            const unlocked = isUnlocked(level.id);
            const open = openId === level.id;
            const stage = activeStage(level.id);
            const maxStage = unlockedStage(level.id);
            const gradeSubmission = gradeSubmissions[level.id];
            const currentDraft = answerForLevel(level.id, taskDrafts);
            const grade = taskGrades[level.id]
              ?? (gradeSubmission?.answer.trim() === currentDraft.trim() ? gradeSubmission.grade : null);
            const gradeStatusIndex = gradeSubmission?.status === "completed" ? 3 : gradeSubmission?.status === "judging" ? 2 : gradeSubmission ? 1 : 0;
            const hostedTutor = cloudSyncStatus !== "local";
            const tutorAvailable = hostedTutor || localCodexStatus === "ready";
            const tutorName = hostedTutor ? "DeepSeek" : "Codex";
            const beginnerKey = `${lessonContentPrefix}.level-${level.id}.before-you-start`;
            const beginnerContent = editableContent(beginnerKey, { text: support.beforeYouStart });
            const objectiveKey = `${lessonContentPrefix}.level-${level.id}.objective`;
            const objectiveContent = editableContent(objectiveKey, { text: level.objective });
            const aiLensKey = `${lessonContentPrefix}.level-${level.id}.ai-lens`;
            const aiLensContent = editableContent(aiLensKey, { text: level.aiLens });
            return (
              <div key={level.id}>
                <article id={`level-${level.id}`} className={`level ${done ? "done" : ""} ${!unlocked ? "locked" : ""} ${open ? "open" : ""}`}>
                  <div className="seal">{done ? "✓" : unlocked ? level.id : "×"}</div>
                  <div className="level-copy">
                    <button className="level-header" disabled={!unlocked} onClick={() => setOpenId(open ? 0 : level.id)} aria-expanded={open}>
                      <div>
                        <span className="level-no">LEVEL {String(level.id).padStart(2, "0")} <i>· {level.estimated}</i></span>
                        <h3>{level.title}</h3>
                        <p>{unlocked ? level.tagline : `通过第 ${level.id - 1} 关后解锁`}</p>
                      </div>
                      <span className="expand">{unlocked ? (open ? "−" : "+") : "锁"}</span>
                    </button>
                    {open && unlocked && (
                      <div className="level-body">
                        <LearningStepNav active={stage} unlocked={maxStage} onSelect={(step) => selectStage(level.id, step)} />
                        <CourseNotePanel
                          courseId={courseId}
                          chapterId={currentChapter.id}
                          levelId={level.id}
                          levelTitle={level.title}
                          online={cloudSyncStatus !== "local"}
                        />
                        <ProjectTrackLink courseId={courseId} levelId={level.id} lessonTitle={level.title} compact />
                        {stage === 1 && <section className="stage-panel">
                          <div className="beginner-note editable-course-content"><b>这一关要解决什么问题</b><p>{beginnerContent.text}</p>{contentEditor(level.id, "before-you-start", beginnerKey, [{ name: "text", label: "入门说明", value: beginnerContent.text, multiline: true }])}</div>
                          {level.id === 1 && <><StockComparison /><StockPracticeDownload /></>}
                          <div className="glossary-grid">
                            {support.glossary.map((sourceItem, index) => {
                              const contentKey = `${lessonContentPrefix}.level-${level.id}.glossary-${index + 1}`;
                              const item = editableContent(contentKey, sourceItem);
                              return <article className="editable-glossary-card" key={`${level.id}-glossary-${index}`}>
                                <button
                                  className="glossary-card"
                                  type="button"
                                  onClick={() => setActiveKnowledge({
                                    term: item.term,
                                    plain: item.meaning,
                                    role: `这是第 ${level.id} 关会反复遇到的术语。先理解它的含义，再回到例子中找它出现的位置。`,
                                  })}
                                >
                                  <span><b>{item.term}</b><i>点开解释</i></span>
                                  <em className="glossary-origin">{knowledgeOrigin(item.term)}</em>
                                  <p>{item.meaning}</p>
                                </button>
                                {contentEditor(level.id, "glossary", contentKey, [
                                  { name: "term", label: "术语", value: item.term },
                                  { name: "meaning", label: "小白解释", value: item.meaning, multiline: true },
                                ])}
                              </article>;
                            })}
                          </div>
                          <button className="stage-continue" type="button" onClick={() => advanceStage(level.id, 1)}>概念看懂了，进入“看数据” →</button>
                        </section>}
                        {stage === 2 && <section className="stage-panel">
                          {level.id === 3 && <><StockComparison /><StockPracticeDownload /></>}
                          <section className="example-panel">
                            <div className="stage-intro"><span>先看它长什么样</span><h4>{support.exampleTitle}</h4></div>
                            <pre className="annotated-code"><code>{codeWithComments(support.example, support.walkthrough.map((text, index) => editableContent(`${lessonContentPrefix}.level-${level.id}.walkthrough-${index + 1}`, { text }).text), walkthroughAnchors["python-framework-example"][level.id - 1])}</code></pre>
                            {support.walkthrough.map((text, index) => {
                              const contentKey = `${lessonContentPrefix}.level-${level.id}.walkthrough-${index + 1}`;
                              const step = editableContent(contentKey, { text });
                              return <span key={contentKey}>{contentEditor(level.id, "walkthrough", contentKey, [{ name: "text", label: `代码注释 ${index + 1}`, value: step.text, multiline: true }])}</span>;
                            })}
                          </section>
                          <button className="stage-continue" type="button" onClick={() => advanceStage(level.id, 2)}>数据结构看懂了，进入“逐行理解” →</button>
                        </section>}
                        {stage === 3 && <section className="stage-panel">
                          <div className="chips">{level.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>
                          <div className="objective editable-course-content"><b>本关目标</b><p>{objectiveContent.text}</p>{contentEditor(level.id, "objective", objectiveKey, [{ name: "text", label: "本关目标", value: objectiveContent.text, multiline: true }])}</div>
                          <div className="lesson-grid">
                          {canEditCourseContent && <section>
                            {level.lessons.map((text, index) => {
                              const contentKey = `${lessonContentPrefix}.level-${level.id}.lesson-${index + 1}`;
                              const lesson = editableContent(contentKey, { text });
                              return <span key={contentKey}>{contentEditor(level.id, "lesson", contentKey, [{ name: "text", label: `代码注释 ${index + 1}`, value: lesson.text, multiline: true }])}</span>;
                            })}
                          </section>}
                          <aside className="ai-lens editable-course-content"><span>再试一次</span><p>{aiLensContent.text}</p>{contentEditor(level.id, "ai-lens", aiLensKey, [{ name: "text", label: "动手实验", value: aiLensContent.text, multiline: true }])}</aside>
                          </div>
                          <section className="answer-prerequisites">
                            <div className="stage-intro"><span>写答案前必须会</span><h4>这次会用到的写法</h4></div>
                            <div>
                              {support.answerPrerequisites.map((sourceItem, index) => {
                                const contentKey = `${lessonContentPrefix}.level-${level.id}.prerequisite-${index + 1}`;
                                const item = editableContent(contentKey, sourceItem);
                                return <article className="editable-course-content" key={`${level.id}-prerequisite-${index}`}>
                                  <b>{item.title}</b><p>{item.explanation}</p><code>{item.example}</code>
                                  {contentEditor(level.id, "prerequisite", contentKey, [
                                    { name: "title", label: "标题", value: item.title },
                                    { name: "explanation", label: "完整说明", value: item.explanation, multiline: true },
                                    { name: "example", label: "代码或简短示例", value: item.example, code: true },
                                  ])}
                                </article>;
                              })}
                            </div>
                          </section>
                          <div className="code-wrap interactive-code-wrap">
                          <div><span>PYTHON / YAML</span><i>带虚线的代码可以点击解释</i></div>
                          <pre className="annotated-code"><code><InteractiveCode code={codeWithComments(level.code, level.lessons.map((text, index) => editableContent(`${lessonContentPrefix}.level-${level.id}.lesson-${index + 1}`, { text }).text), walkthroughAnchors[courseId][level.id - 1])} knowledge={knowledge} onOpen={setActiveKnowledge} /></code></pre>
                          </div>
                          {supplementalKnowledge.length > 0 && (
                          <details className="compact-disclosure supplement-disclosure">
                            <summary>
                              <span><b>补充基础知识</b><small>这些概念不对应某一个代码词，先收起避免打断主线</small></span>
                              <i>展开 {supplementalKnowledge.length} 项</i>
                            </summary>
                            <div className="knowledge-buttons">
                              {supplementalKnowledge.map((item) => (
                                <button type="button" key={item.term} onClick={() => setActiveKnowledge(item)}>
                                  <code>{item.term}</code><span>?</span>
                                </button>
                              ))}
                            </div>
                          </details>
                          )}
                          <button className="stage-continue" type="button" onClick={() => advanceStage(level.id, 3)}>代码理解完成，进入“动手练” →</button>
                        </section>}
                        {stage === 4 && <section className="stage-panel"><div className="task task-with-input">
                          <div className="task-title"><span>通关任务</span><b>{level.reward}</b></div>
                          <p>{level.task}</p>
                          {level.taskContext && <aside className="task-contract" aria-label="题目背景与固定契约">
                            <b>题目背景与固定契约</b>
                            <p>{level.taskContext}</p>
                            {level.taskContract && <ul>{level.taskContract.map((item) => <li key={item}>{item}</li>)}</ul>}
                          </aside>}
                          {hostedTutor ? <aside className="model-setup-notice local-codex-notice" role="status">
                            <b><i /> DeepSeek 在线助教已启用</b>
                            <p>无需连接本机服务。可以直接即时批改、追问“为什么错”或只要一点提示；答案、结果和对话会随账号同步。</p>
                          </aside> : localCodexStatus === "ready" ? <aside className="model-setup-notice local-codex-notice" role="status">
                            <b><i /> 本机 Codex 已连接</b>
                            <p>当前是本机学习模式，聊天框会使用本机已登录的 Codex。</p>
                          </aside> : <aside className="model-setup-notice queue-mode-notice" role="status">
                            <b>{localCodexStatus === "checking"
                              ? "正在请求连接本机 Codex…"
                              : localCodexStatus === "not_ready"
                                ? "本机服务已启动，Codex 还未就绪"
                                : "网页尚未连上本机 Codex"}</b>
                            <p>{localCodexMessage || "首次使用时，浏览器会询问是否允许访问本地网络；请选择允许。授权只用于连接本机 127.0.0.1。"}</p>
                            {localCodexStatus !== "checking" && <button type="button" className="open-local-learning" onClick={enterLocalLearningMode}>进入本机学习模式</button>}
                            {localCodexStatus !== "checking" && <button type="button" className="retry-local-codex" onClick={() => {
                              void checkLocalCodex(20_000, true);
                            }}>允许并重新连接</button>}
                            <a className="check-local-codex" href={localCodexHealthUrl} target="_blank" rel="noreferrer">检查本机服务</a>
                            <a href="/grading-queue">暂时使用 DeepSeek 在线备用批改</a>
                            <details className="local-codex-help">
                              <summary>没有出现授权窗口？</summary>
                              <ol>
                                <li>Codex 内嵌浏览器不显示授权窗口时，选择“进入本机学习模式”。</li>
                                <li>页面会在当前浏览器打开本机版本，并带上已有课程进度、答案和对话。</li>
                                <li>若本机版本也打不开，再使用“检查本机服务”确认后台状态。</li>
                              </ol>
                            </details>
                          </aside>}
                          <aside className="starter-policy" aria-label="项目练习填写说明">
                            <b>框架代码已经放进编辑器</b>
                            <p>完成 <code>TODO（你来完成）</code> 标注的部分。网页草稿和 VS Code 文件分别保存。如果还看到旧题，请先备份草稿，再点“恢复最新版起步代码”。</p>
                          </aside>
                          <StockPracticeDownload />
                          <p className="stock-save">{support.practiceFile
                            ? <>在 VS Code 中把代码保存到 <code>{support.practiceFile}</code>，然后在终端运行本关命令。</>
                            : "终章项目已按文件名拆好。把每段代码保存到分隔线上写明的文件中，运行测试会自动写入 JSON。"}</p>
                            <div className="verification-grid">
                              <article className="verify-card"><span>在练习包根目录运行</span><code>{support.verifyCommand}</code></article>
                              <article className="verify-card"><span>通过时会看到</span><pre><code>{support.expected}</code></pre></article>
                            </div>
                          <details className="help-panel compact-task-help">
                            <summary>查看起步代码与验收标准</summary>
                            <div className="starter-wrap"><h4>编辑器默认框架（只修改 TODO）</h4><pre><code>{support.starter}</code></pre></div>
                            <div><b>验收标准</b><ul>{level.acceptance.map((item) => <li key={item}>{item}</li>)}</ul></div>
                          </details>
                          <Suspense fallback={<div className="editor-loading" role="status">正在启动 Python IDE 检查器…</div>}>
                            <PythonAnswerEditor
                              levelId={level.id}
                              fileName={support.practiceFile}
                              value={currentDraft}
                              starter={support.starter}
                              onChange={(value) => updateTaskDraft(level.id, value)}
                            />
                          </Suspense>
                          {tutorAvailable ? <section className="local-codex-chat" aria-label={`与${tutorName}学习助教对话`}>
                            <header><div><i>{hostedTutor ? "DS" : "CODEX"}</i><span><b>即时学习助教</b><small>{hostedTutor ? "由 DeepSeek 在线提供 · 对话随账号同步" : "使用当前 Codex 登录额度"}</small></span></div><em>{hostedTutor ? "在线" : "本机在线"}</em></header>
                            <div className="codex-chat-messages" aria-live="polite">
                              {(codexChats[level.id] ?? []).length === 0 && <div className="codex-chat-empty">
                                <b>答案写好以后，可以直接这样问我：</b>
                                <p>“请逐条检查验收标准，并告诉我第一处需要修改的地方。”</p>
                              </div>}
                              {(codexChats[level.id] ?? []).map((message, messageIndex) => <article className={message.role} key={`${message.createdAt}-${messageIndex}`}>
                                <b>{message.role === "assistant" ? tutorName : "你"}</b><p>{message.content}</p>
                              </article>)}
                              {codexBusyLevel === level.id && <article className="assistant thinking"><b>{tutorName}</b><p>正在阅读你的答案并对照验收标准…</p></article>}
                            </div>
                            <div className="codex-quick-actions">
                              <button type="button" disabled={codexBusyLevel === level.id} onClick={() => void sendToTutor(level, "请批改我当前的答案，逐条检查验收标准，并先告诉我最需要修改的一处。", false)}>立即批改当前答案</button>
                              <button type="button" disabled={codexBusyLevel === level.id} onClick={() => void sendToTutor(level, "先不要给完整答案，请根据我当前的实现给一个下一步提示。")}>只给我一点提示</button>
                            </div>
                            <label className="codex-chat-composer">
                              <span>继续和{tutorName}对话</span>
                              <textarea
                                value={codexChatDrafts[level.id] ?? ""}
                                onChange={(event) => setCodexChatDrafts((current) => ({ ...current, [level.id]: event.target.value }))}
                                onKeyDown={(event) => {
                                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                                    event.preventDefault();
                                    void sendToTutor(level);
                                  }
                                }}
                                placeholder="例如：为什么缺少 data 时要抛出 KeyError？"
                              />
                              <small>Ctrl/⌘ + Enter 发送，也可以点击右侧按钮</small>
                              <button type="button" disabled={codexBusyLevel === level.id || !(codexChatDrafts[level.id] ?? "").trim()} onClick={() => void sendToTutor(level)}>{codexBusyLevel === level.id ? "思考中…" : "发送"}</button>
                            </label>
                            {codexErrors[level.id] && <p className="grading-error" role="alert">{codexErrors[level.id]}</p>}
                          </section> : <>
                            {gradeSubmission && <ol className="grading-steps" aria-label="异步批改状态">
                              {([
                                [1, "待评判", "答案已保存"],
                                [2, "评判中", "DeepSeek 正在检查"],
                                [3, "已完成", "结果已回填"],
                              ] as const).map(([index, label, hint]) => <li className={`${gradeStatusIndex === index ? "active" : ""} ${gradeStatusIndex > index ? "done" : ""}`} key={label}>
                                <b>{gradeStatusIndex > index ? "✓" : index}</b><span><strong>{label}</strong><small>{hint}</small></span>
                              </li>)}
                            </ol>}
                            <button className="model-grade-button" type="button" disabled={gradingLevel === level.id || queueLoading || gradeSubmission?.status === "judging"} onClick={() => submitTask(level.id)}>
                              {queueLoading ? "正在连接在线批改…" : gradingLevel === level.id ? "DeepSeek 正在批改…" : gradeSubmission?.status === "judging" ? "DeepSeek 评判中，请稍后回来查看" : gradeSubmission?.status === "pending" ? "重新提交给 DeepSeek" : gradeSubmission?.status === "completed" ? "修改答案后重新批改" : "使用 DeepSeek 备用批改"}
                            </button>
                            {queueError && <p className="grading-error" role="alert">{queueError}</p>}
                            {gradingErrors[level.id] && <p className="grading-error" role="alert">{gradingErrors[level.id]}</p>}
                          </>}
                          {grade && <section className={`grade-card ${grade.passed ? "passed" : "needs-work"}`}>
                            <div><strong>{grade.score}</strong><span>分<br />{grade.passed ? "通过" : "继续完善"}</span></div>
                            <p>{grade.summary}</p>
                            <ul>{grade.criteria.map((item) => <li key={item.criterion}><b>{item.met ? "✓" : "×"} {item.criterion}</b><span>{item.evidence}</span></li>)}</ul>
                            {grade.improvements.length > 0 && <aside><b>下一步怎么改</b>{grade.improvements.map((item) => <p key={item}>{item}</p>)}</aside>}
                          </section>}
                          {grade?.passed && <button className="stage-continue" type="button" onClick={() => advanceStage(level.id, 4)}>批改已通过，进入“自动小测” →</button>}
                          <details className="help-panel">
                            <summary>仍然卡住？查看提示和参考答案</summary>
                            <div><b>提示</b><p>{support.hint}</p></div>
                            <div><b>参考答案</b><pre><code>{support.referenceAnswer}</code></pre></div>
                          </details>
                        </div></section>}
                        {stage === 5 && <section className="stage-panel"><div className="task final-check">
                          <section className={`quiz ${passedQuiz ? "passed" : ""}`}>
                            <span className="quiz-kicker">本关小测 · 自动判定</span>
                            <h4>{support.quiz.question}</h4>
                            <div className="quiz-options">
                              {support.quiz.options.map((option, optionIndex) => (
                                <label className={quizSelections[level.id] === optionIndex ? "selected" : ""} key={option}>
                                  <input
                                    type="radio"
                                    name={`quiz-${level.id}`}
                                    checked={quizSelections[level.id] === optionIndex}
                                    onChange={() => {
                                      setQuizSelections((current) => ({ ...current, [level.id]: optionIndex }));
                                      setQuizFeedback((current) => ({ ...current, [level.id]: "" }));
                                    }}
                                  />
                                  <span>{option}</span>
                                </label>
                              ))}
                            </div>
                            <button className="check-button" type="button" onClick={() => checkQuiz(level.id)}>{passedQuiz ? "✓ 已答对，可以继续通关" : "检查答案"}</button>
                            {quizFeedback[level.id] && <p className={`quiz-feedback ${passedQuiz ? "correct" : "incorrect"}`} role="status">{quizFeedback[level.id]}</p>}
                          </section>
                          <button className="complete-button" disabled={!done && !passedQuiz} onClick={() => completeLevel(level.id)}>
                            {done ? "✓ 已通关，点击撤销" : passedQuiz ? (level.id === 10 ? "记录 Boss 战通关，正式出师" : "小测已通过，记录本关通关") : "先通过本关小测"}
                          </button>
                          {level.id === 10 && done && <aside className="boss-reward-card">
                            <span>LEVEL 10 REWARD · 已解锁</span>
                            <div>
                              <h4>声明式 pytest 框架全景笔记</h4>
                              <p>完整执行流程图、框架角色边界、核心数据结构、工程目录树，以及数据库配置和清理链路。</p>
                            </div>
                            <a href="/courses/python-framework/rewards/framework-flow-notes">打开 HTML 通关笔记 →</a>
                          </aside>}
                        </div></section>}
                      </div>
                    )}
                  </div>
                </article>
              </div>
            );
          })}
        </div>}
        {currentChapter && <nav className="chapter-pager" aria-label="章节导航">
          {currentChapter.id > 1 ? <a href={`/courses/python-framework/chapters/${currentChapter.id - 1}`}>← 上一章</a> : <span />}
          <a href="/courses/python-framework">四章总览</a>
          {currentChapter.id < pythonCourseChapters.length ? <a href={`/courses/python-framework/chapters/${currentChapter.id + 1}`}>下一章 →</a> : <span />}
        </nav>}
      </section>

      {activeKnowledge && <KnowledgeDialog knowledge={activeKnowledge} onClose={() => setActiveKnowledge(null)} />}

      <footer>
        <p>PYTHON FRAMEWORK QUEST</p>
        <h2>{completed.length === levels.length ? "Python 已出师。回到首页，选择下一条修炼路线。" : "看懂只是第一步，能独立完成任务才算真正掌握。"}</h2>
        <span>学习进度、答案、对话和 DeepSeek 批改结果会按账号同步；本机模式仍保留浏览器缓存。</span>
      </footer>
    </main>
  );
}
