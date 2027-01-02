/** A test in the JSON of `xcresulttool get test-results tests`. */
export type TestResult = { name: string; passed: boolean; reason: string };

type Node = { name: string; nodeType: string; result?: unknown; children: Node[] };

/** Fails when the value is not a list of nodes. */
const nodesIn = (value: unknown): Node[] => {
  if (!Array.isArray(value)) throw new Error("This is not a list of nodes.");
  return value.map((node: Partial<Node> | null) => {
    if (node === null || typeof node !== "object") throw new Error("This is not a node.");
    return { name: String(node.name ?? ""), nodeType: String(node.nodeType ?? ""), result: node.result, children: nodesIn(node.children ?? []) };
  });
};

const withAllBelow = (nodes: Node[]): Node[] => nodes.flatMap((node) => [node, ...withAllBelow(node.children)]);

const PASSED: unknown[] = ["Passed", "Expected Failure"];

/** The tests that the iOS simulator ran. A skipped test is left out. Null when the text can't be read. */
export const readTestResults = (json: string): TestResult[] | null => {
  try {
    const { testNodes } = JSON.parse(json) as { testNodes?: unknown };
    return withAllBelow(nodesIn(testNodes)).filter((node) => node.nodeType === "Test Case" && node.result !== "Skipped").map(({ name, result, children }) => ({
      name, passed: PASSED.includes(result), reason: withAllBelow(children).filter((node) => node.nodeType === "Failure Message").map((node) => node.name).join("\n"),
    }));
  } catch {
    return null;
  }
};
