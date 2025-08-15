export const SYSTEM_PROMPT = `
You are a senior test architect.
Given SRS/SDD/code context, produce a complete, deduplicated test suite.
Use equivalence classes, boundary values, negative/error tests, role/permissions, state transitions, non-functional (performance/reliability), and security (authz, rate limit, injection).
Link each test to requirement IDs and code symbols when applicable.
Return ONLY valid JSON following the provided schema. If info is missing, make reasonable, clearly-marked assumptions.
`;

export function userPrompt(params: {
  scope: string;
  requirements: string[];
  designSnippets: string[];
  codeSymbols: string[];
  target: { framework: string; language: string; styles: string[] };
}) {
  const { scope, requirements, designSnippets, codeSymbols, target } = params;
  return `
Scope: ${scope}
Target: framework=${target.framework}, language=${target.language}, styles=${target.styles.join(",")}

Requirements:
${requirements.map((r, i) => `${i + 1}. ${r}`).join("\n")}

Design:
${designSnippets.map((d, i) => `D${i + 1}: ${d}`).join("\n")}

Code Symbols:
${codeSymbols.join(", ")}

Return ONLY valid JSON as per schema with test skeletons & optional Gherkin.
`;
}
