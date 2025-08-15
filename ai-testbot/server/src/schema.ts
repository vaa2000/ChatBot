import Ajv from "ajv";
import addFormats from "ajv-formats";

export const TestSuiteSchema = {
  type: "object",
  properties: {
    version: { type: "string" },
    artifact_ids: { type: "array", items: { type: "string" } },
    tests: {
      type: "array",
      items: {
        type: "object",
        required: ["id","title","type","priority","steps","expected","coverage","automation"],
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          type: { enum: ["unit","api","integration","e2e","property","performance","security"] },
          preconditions: { type: "array", items: { type: "string" } },
          steps: { type: "array", items: { type: "string" } },
          input: { type: "object" },
          expected: { type: "array", items: { type: "string" } },
          priority: { enum: ["P0","P1","P2"] },
          coverage: {
            type: "object",
            properties: {
              requirements: { type: "array", items: { type: "string" } },
              design_refs: { type: "array", items: { type: "string" } },
              code_symbols: { type: "array", items: { type: "string" } }
            },
            required: ["requirements","design_refs","code_symbols"]
          },
          automation: {
            type: "object",
            properties: {
              framework: { enum: ["pytest","jest","junit","nunit","robot","postman"] },
              language: { enum: ["python","typescript","javascript","java","csharp"] },
              skeleton: { type: "string" },
              gherkin: { type: "string" }
            },
            required: ["framework","language","skeleton"]
          },
          rationale: { type: "string" }
        }
      }
    }
  },
  required: ["version","tests"]
} as const;

export const ajv = new Ajv({ allErrors: true, strict: false, verbose: true });
addFormats(ajv);
export const validateSuite = ajv.compile(TestSuiteSchema as any);
