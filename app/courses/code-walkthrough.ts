/** Anchors are source fragments, not line numbers, so inserting blank lines is safe. */
export const walkthroughAnchors: Record<string, string[][]> = {
  'python-agent-fast-track': [
    ['first_id =', 'open_ids =', 'all_tags ='],
    ['raw =', 'cleaned =', 'ticket_id, summary'],
    ['tickets =', 'for ticket in', 'f"{ticket'],
    ['original =', 'isolated =', 'isolated[', 'print(original[', 'print(isolated[', 'print(original is'],
    ['def find_ticket', '    *,', 'return ticket'],
    ['class TicketNotFoundError', 'raise TicketNotFoundError', 'try:'],
    ['@dataclass', 'self.repository =', 'data = self.repository'],
    ['import os', '"api_url":', '"api_key":'],
    ['def load_tickets', 'with path.open', 'if not isinstance'],
    ['def fetch_ticket', 'response.raise_for_status', 'if not payload.get'],
    ['class TicketQuery', 'query =', 'print(query'],
    ['class TicketState', 'logs: Annotated', 'return {"logs"'],
    ['async def fetch', 'results = await', 'asyncio.run'],
    ['TICKETS =', '@tool', 'print(get_ticket.invoke'],
    ['class State', 'def load_ticket', 'def route'],
    ['TICKETS =', 'state =', 'if state['],
  ],
  'ai-developer-level5': [
    ['def find_records', 'result =', 'for record', 'if record.get', 'result.append', 'return result'],
    ['seen =', 'for row', 'clean.append', 'if key not in'],
    ['def lookup', 'if not device_id', 'if device_id not in', 'return {"status": 200'],
    ['if not isinstance', 'allowed =', 'return value', 'return value'],
    ['def prepare_context', 'if not documents', 'return {"question"', 'def prepare_context'],
    ['def submit_if_confirmed', 'if not confirmed', 'return {"status"', 'return submit'],
    ['if not results', 'successes =', 'return {"count": len', 'def summarize'],
    ['train_ids =', 'leaked =', 'assert not leaked', 'train_ids ='],
    ['return 0 <', 'def can_schedule', 'def can_schedule', 'assert can_schedule'],
  ],
  'python-framework-example': [
    ["\"available\":", "\"steps\":", "\"before\": 13"],
    ["first =", "first[\"steps\"]", "print(second"],
    ["from demo_data", "for name", "run_flow(flow)"],
    ["actual =", "expected =", "assert actual"],
    ["@pytest.fixture", "client =", "yield client", "client.close"],
    ["steps:", "- action", "- request", "- save_as"],
    ["context =", "context[\"resolved_fixture\"] =", "context[\"request\"] ="],
    ["POST ", "10  ->", "500 ->", "101 ->"],
    ["\"available\": 15", "\"available\": 8", "\"available\": 10"],
    ["clear ", "server_error", "pytest "],
  ],
  'python-framework': [
    ["from runner", "def test_chain", "report =", "assert report"],
    ["flow = deepcopy", "with pytest.raises", "run_flow(flow)", "assert capsys"],
    ["@pytest.mark", "(\"chain\"", "flow =", "assert report"],
    ["@dataclass", "outputs:", "assert result.outputs"],
    ["@pytest.fixture", "yield client", "@pytest.mark"],
    ["class FlowEntry", "@model_validator", "if not self.action"],
    ["result = adapters", "context[entry", "def build_request", "@pytest.fixture"],
    ["with httpx.Client", "pytest.param(101", "assert response.status_code"],
    ["source =", "monkeypatch.setattr", "snapshot ="],
    ["common_flow:", "save_as: processing_result", "teardown:"],
  ],
};

export function codeWithComments(code: string, notes: string[], anchors: string[]): string {
  const lines = code.split('\n');
  const comments = new Map<number, string[]>();
  notes.forEach((note, index) => {
    const anchor = anchors[index];
    const found = anchor ? lines.findIndex((line) => line.includes(anchor)) : -1;
    // Preserve user-edited notes even if a later source edit removes an anchor.
    const at = found < 0 ? 0 : found;
    const indent = lines[at].match(/^\s*/)?.[0] ?? '';
    const block = note.split(/\r?\n/).map((text) => `${indent}# ${text}`);
    comments.set(at, [...(comments.get(at) ?? []), ...block]);
  });
  return lines.flatMap((line, index) => [...(comments.get(index) ?? []), line]).join('\n');
}
