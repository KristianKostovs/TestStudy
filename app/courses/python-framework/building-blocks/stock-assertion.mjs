import { pythonLanguage } from "@codemirror/lang-python";

const increaseCall = /^adjust_stock\s*\(\s*10\s*,\s*5\s*,?\s*\)$/;

function ungroup(node) {
  while (node?.name === "ParenthesizedExpression") node = node.firstChild.nextSibling;
  return node;
}

/** Check the second stock case in the lesson's top-level Python statements. */
export function hasStockIncreaseAssertion(draft) {
  const increaseByVariable = new Map();
  const source = (node) => node ? draft.slice(node.from, node.to) : "";
  const isIncrease = (node) => {
    const expression = source(ungroup(node));
    return increaseByVariable.get(expression) === true || increaseCall.test(expression);
  };
  let found = false;

  pythonLanguage.parser.parse(draft).iterate({
    enter({ node }) {
      if (node.name === "Script" || node.name === "StatementGroup") return;
      if (node.name === "AssignStatement" || node.name === "UpdateStatement") {
        const target = node.firstChild;
        if (target?.name === "VariableName") {
          const value = target.nextSibling?.name === "AssignOp" ? target.nextSibling.nextSibling : null;
          increaseByVariable.set(source(target), Boolean(value && !value.nextSibling && isIncrease(value)));
        }
      } else if (node.name === "DeleteStatement") {
        for (const target of node.getChildren("VariableName")) increaseByVariable.delete(source(target));
      } else if (node.name === "AssertStatement") {
        const comparison = ungroup(node.firstChild.nextSibling);
        if (comparison?.name === "BinaryExpression" && source(comparison.getChild("CompareOp")) === "==") {
          const left = ungroup(comparison.firstChild);
          const right = ungroup(comparison.lastChild);
          if ((isIncrease(left) && source(right) === "15") || (source(left) === "15" && isIncrease(right))) {
            found = true;
          }
        }
      }
      return false;
    },
  });
  return found;
}
