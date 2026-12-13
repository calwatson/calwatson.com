import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

const d3Restriction = {
  name: "d3",
  message:
    "Import modular d3-* packages (d3-force, d3-selection, d3-zoom, d3-drag, d3-shape, d3-transition, d3-array), never the monolithic d3 bundle.",
};

const definiteAssignmentRestriction = {
  selector: "VariableDeclarator[definite=true]",
  message:
    "Avoid definite-assignment `let x!:` bindings; reorder initialization so the binding can be `const` without suppressing prefer-const.",
};

const domEventTypeName =
  "/^(?:Element|HTMLElement|SVGElement|HTML\\w+Element|SVG\\w+Element|Event|MouseEvent|PointerEvent|KeyboardEvent|TouchEvent|Node)$/";

const domEventAssertionRestriction = {
  selector: [
    `TSAsExpression > TSTypeReference.typeAnnotation > Identifier.typeName[name=${domEventTypeName}]`,
    `TSAsExpression > TSUnionType.typeAnnotation > TSTypeReference > Identifier.typeName[name=${domEventTypeName}]`,
  ].join(", "),
  message:
    "Avoid DOM/Event `as` casts; narrow with `instanceof` or use requireElement()/requireSelector() from src/util.ts.",
};

export default tseslint.config(
  { ignores: ["dist", "node_modules", "playwright-report", "test-results"] },
  { linterOptions: { reportUnusedDisableDirectives: "error" } },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    rules: {
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "no-duplicate-imports": "error",
      "no-restricted-imports": [
        "error",
        {
          paths: [
            d3Restriction,
            {
              name: "@vercel/analytics",
              message:
                "Import initAnalytics() from src/analytics.ts so Web Analytics stays same-origin and runs once at startup.",
            },
          ],
        },
      ],
      "no-restricted-syntax": ["error", definiteAssignmentRestriction],
    },
  },
  {
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        definiteAssignmentRestriction,
        domEventAssertionRestriction,
      ],
    },
  },
  {
    files: ["src/analytics.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [d3Restriction],
        },
      ],
    },
  },
);
