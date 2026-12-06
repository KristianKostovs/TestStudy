import pytest
from runner import run_flow
from demo_data import flows


@pytest.mark.parametrize("name", list(flows))
def test_stock(name):
    run_flow(flows[name])
