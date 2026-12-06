export const referenceAnswers: Readonly<Record<number, string>> = {
  1: `from runner import run_flow
from stock_cases import make_cases


def test_chain():
    flow = make_cases()["chain"]
    report = run_flow(flow)
    assert report["available"] == 15
    assert len(report["steps"]) == 3
    assert report["steps"][-1] == {"before": 13, "after": 15}`,
  2: `from copy import deepcopy
import pytest
from runner import run_flow
from stock_cases import make_cases


def test_shallow_copy_shares_steps():
    flow = make_cases()["chain"]
    first = flow.copy()
    second = flow.copy()
    first["steps"][0]["amount"] = -20
    assert second["steps"][0]["amount"] == -20


def test_oversell_isolated(capsys):
    flow = make_cases()["chain"]
    first = deepcopy(flow)
    second = deepcopy(flow)
    first["steps"][0]["amount"] = -20
    with pytest.raises(ValueError, match="库存不足"):
        run_flow(first)
    assert capsys.readouterr().out == "收尾\\n"
    assert second["steps"][0]["amount"] == -2
    assert run_flow(second)["available"] == 15`,
  3: `import pytest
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
  4: `from dataclasses import dataclass, field
from typing import Any
from runner import adjust_stock


@dataclass
class ActionResult:
    success: bool
    request: dict[str, Any] | None = None
    response: dict[str, Any] | None = None
    outputs: dict[str, Any] = field(default_factory=dict)
    side_effects: list[str] = field(default_factory=list)


def adjust_stock_action(sku_id: str, adjust_amount: int) -> ActionResult:
    request = {"skuId": sku_id, "adjustAmount": adjust_amount}
    remaining = adjust_stock(10, adjust_amount)
    response = {"success": True, "data": {"remainingStock": remaining}}
    return ActionResult(
        success=response["success"], request=request, response=response,
        outputs={"sku": sku_id, "available": remaining},
        side_effects=[f"{sku_id} 库存变化 {adjust_amount}"],
    )


def test_result():
    result = adjust_stock_action("SKU-001", -2)
    assert result.success is True
    assert result.outputs == {"sku": "SKU-001", "available": 8}


def test_independent_results():
    first = ActionResult(success=True)
    second = ActionResult(success=True)
    first.outputs["available"] = 0
    first.side_effects.append("已清零")
    assert second.outputs == {}
    assert second.side_effects == []`,
  5: `import pytest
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
    yield client
    client.close()
    assert client.closed is True


@pytest.mark.parametrize("amount, expected", [(-2, 8), (5, 15)])
def test_adjust(api_client, amount, expected):
    assert api_client.closed is False
    assert api_client.available == 10
    assert api_client.adjust(amount) == expected`,
  6: `import pytest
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
  7: `import pytest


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
  8: `import json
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
    if amount == 500:
        return httpx.Response(500, json={"success": False, "code": "SYSTEM_ERROR"})
    if amount == 101:
        return httpx.Response(200, json={"success": False, "code": "A4500"})
    assert amount == 10
    return httpx.Response(200, json={"success": True, "data": {"flowNo": "FLOW-001"}})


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
    assert response.status_code == status
    body = response.json()
    assert body["success"] is success
    if success:
        assert body["data"]["flowNo"] == code
    else:
        assert body["code"] == code`,
  9: `from typing import Protocol
import pytest


class StockProvider(Protocol):
    def query_inventory(self, sku_id: str) -> list[dict]: ...


class InventoryProvider:
    def query_inventory(self, sku_id):
        raise RuntimeError("测试时请提供本地库存数据")


def capture_inventory_snapshot(provider: StockProvider, sku_id):
    return provider.query_inventory(sku_id)


def select_available_sku(rows, minimum):
    for row in rows:
        if row["available"] >= minimum and row["locked"] is False:
            return row
    raise LookupError("没有可用库存")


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

    monkeypatch.setattr(source, "query_inventory", fake_query)
    return source


def test_available(provider):
    rows = capture_inventory_snapshot(provider, "SKU-001")
    assert select_available_sku(rows, 10) == rows[2]


def test_unavailable(provider):
    rows = capture_inventory_snapshot(provider, "SKU-001")
    with pytest.raises(LookupError, match="没有可用库存"):
        select_available_sku(rows, 11)`,
  10: `# ===== requirements/BOSS_01/requirement_cases.yaml =====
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
      equals: true
    - source: processing_result.response
      path: data.flowNo
      exists: true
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
    context["resolved_fixture"].outputs.update(snapshot)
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
    assert evidence["success"] is expected_success
    assert evidence["request"]["adjustAmount"] == amount
    assert evidence["teardown"] == [
        {"action": "fixture.restore", "success": True, "available": 10}
    ]
    assert context["resolved_fixture"].outputs["available"] == 10
    if expected_success:
        assert evidence["response"]["data"]["remainingStock"] == 0
        assert evidence["outputs"]["flowNo"] == "FLOW-001"
        assert evidence["error"] is None
    else:
        assert evidence["response"]["code"] == "SYSTEM_ERROR"
        assert evidence["error"] is not None

# ===== evidence/boss_01_after_sale.json =====
{
  "case_id": "boss_01_after_sale",
  "success": true,
  "request": {"skuId": "SKU-001", "adjustAmount": -10},
  "response": {"success": true, "data": {"flowNo": "FLOW-001", "remainingStock": 0}},
  "outputs": {"flowNo": "FLOW-001"},
  "side_effects": ["inventory adjusted", "inventory restored"],
  "error": null,
  "teardown": [{"action": "fixture.restore", "success": true, "available": 10}]
}`,
};
