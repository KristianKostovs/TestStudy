import { referenceAnswers } from "./reference-answers";

export type GradingRubric = {
  levelId: number;
  title: string;
  task: string;
  taskContract: string[];
  acceptance: string[];
  referenceAnswer: string;
  authoritativeNotes?: string[];
};

type GradingRubricDefinition = Omit<GradingRubric, "referenceAnswer">;

const gradingRubricDefinitions: GradingRubricDefinition[] = [
  {
    levelId: 1,
    title: "把库存脚本变成第一条测试",
    task: "给第 8 块的 run_flow 写测试，验证三步调整后的库存和步骤记录。",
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
    authoritativeNotes: [
      "runner.run_flow 和 stock_cases.make_cases 由库存练习包提供。chain 取自第 8 块的三步练习，报告中 available 为 15、steps 有 3 条，最后是 before=13、after=15。不得要求重写 Runner 或给出执行日志。",
    ],
  },
  {
    levelId: 2,
    title: "库存不足，为什么测试能通过？",
    task: "用两条测试复现嵌套步骤被改坏的情况，再证明超扣会被拒绝，正常流程仍能跑完。",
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
    authoritativeNotes: [
      "run_flow 对负库存抛 ValueError(\"库存不足\") 并在 finally 打印一行收尾。capsys 在测试函数里由 pytest 注入。",
    ],
  },
  {
    levelId: 3,
    title: "三条用例分开跑，失败后只重跑一条",
    task: "写一次 test_stock，用 parametrize 分别验证连续调整、补货和清零。",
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
    authoritativeNotes: [
      "make_cases() 返回包含 chain、restock、clear 的新字典，由练习包提供。--lf 的失败重跑演示独立于通关作业。",
    ],
  },
  {
    levelId: 4,
    title: "库存少了两件，报告里哪个字段错了？",
    task: "返回一份有类型的库存动作结果，补上对输出和可变默认值的两条测试。",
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
  },
  {
    levelId: 5,
    title: "每条用例都从库存 10 开始",
    task: "为离线库存客户端补上 yield fixture，参数化测试两条独立的库存调整。",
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
    authoritativeNotes: [
      "pytest --collect-only 会导入测试模块、发现测试、解析 fixture 依赖并展开参数化，但不会执行普通 fixture 的 setup/yield/teardown，也不会执行测试函数体。",
      "收集阶段可能执行模块顶层语句、pytest_generate_tests 和其他 collection hooks；真实网络调用必须避免出现在这些位置。",
      "fixture api_client(monkeypatch) 中的代码只在正式测试 setup 时执行。若在构造 HttpClient 前 monkeypatch 了实际网络边界方法，则构造期间通过该方法发起的调用也会被替换。",
      "不得仅凭猜测 HttpClient 构造函数可能联网而扣分；只根据答案中展示的代码和 pytest 的真实生命周期判断。",
      "本关只使用内存库存。两组调整分别是 -2 和 5，预期 8 和 15。",
    ],
  },
  {
    levelId: 6,
    title: "在调整库存之前拦住错误数据",
    task: "补齐 FlowEntry 的模型校验，运行库存动作、库存请求和遗漏执行入口三条测试。",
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
  },
  {
    levelId: 7,
    title: "从动作名到库存请求",
    task: "补齐 run_entry 和 build_request，验证两步之间能传值，下一条测试拿到的是新字典。",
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
  },
  {
    levelId: 8,
    title: "三种库存响应，精确重跑出错的那条",
    task: "用同一个参数化测试验证库存调整的成功、HTTP 500 和 HTTP 200 业务拒绝。",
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
    authoritativeNotes: [
      "本关请求结构由题目明确给定，不得要求学习者猜测未声明字段。",
      "handler 的 request 是 httpx.Request；request.method、request.url、request.content 和 request.headers 由 HTTPX Client 构造。",
      "可执行答案必须 import httpx 和 json；网页编辑器的课程补全不等于 Python 已经导入或安装第三方库。",
    ],
  },
  {
    levelId: 9,
    title: "没有数据库，怎样测库存筛选？",
    task: "用 monkeypatch 接入三条本地库存记录。补全筛选函数，分别测试有货可用和没有合适库存。",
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
  },
  {
    levelId: 10,
    title: "库存清零与服务故障的完整回归",
    task: "把库存清零与 HTTP 500 做成两条独立测试，补齐 YAML 断言、库存恢复和两种结果的核对。",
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
    authoritativeNotes: [
      "以题目给出的五个 action 名和数据流为准，IDE 骨架与参考答案必须一致。",
      "HTTP Client 由 with httpx.Client 管理关闭；teardown.always 负责恢复业务 fixture，不使用 client.close action。",
      "失败分支不得通过 raise_for_status 丢失原始响应，SYSTEM_ERROR 必须进入 evidence.response。",
      "使用输入 500 模拟 HTTP 500。此条预期业务失败，若正确核对错误和恢复则 pytest 应通过。两份 JSON 是产物，无需手写，不要求现场报告。",
    ],
  },
];

export const gradingRubrics: GradingRubric[] = gradingRubricDefinitions.map((rubric) => ({
  ...rubric,
  authoritativeNotes: [
    "任务背景、固定契约、验收标准和可信参考答案是完整判定边界；不得要求学习者猜测未声明的字段、对象行为或外部项目代码。",
    ...(rubric.authoritativeNotes ?? []),
  ],
  referenceAnswer: referenceAnswers[rubric.levelId],
}));

export function getGradingRubric(levelId: number) {
  return gradingRubrics.find((rubric) => rubric.levelId === levelId);
}
