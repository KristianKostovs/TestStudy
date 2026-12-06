"""每次调用都重新建立三条相互独立的库存流程。"""
import json
from pathlib import Path


def make_cases():
    chain = json.loads(Path(__file__).with_name("flow.json").read_text(encoding="utf-8"))
    restock = {
        "initial_available": 10,
        "steps": [{"action": "stock.adjust", "amount": 5, "expected": 15}],
    }
    clear = {
        "initial_available": 10,
        "steps": [{"action": "stock.adjust", "amount": -10, "expected": 0}],
    }
    return {"chain": chain, "restock": restock, "clear": clear}
