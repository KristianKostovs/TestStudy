from runner import run_flow
from demo_data import flows

for name, flow in flows.items():
    print(name)
    run_flow(flow)
