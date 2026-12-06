from stock_cases import make_cases

flows = make_cases()
# 故意写错一次，观察失败报告后把 9 改回 8。只影响两个 demo。
flows["chain"]["steps"][0]["expected"] = 9
