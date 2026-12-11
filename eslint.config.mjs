import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

// Static checks the type checker does not cover: React Hooks rules, and which
// module may import which. Formatting stays with Prettier, types with tsc.

/** Each module may import only itself and the dependencies listed here. */
const allowedImports = {
  core: [],
  libraries: ["@scalengi/modeling-core"],
  bpmn: ["@scalengi/modeling-core", "@xmldom/xmldom"],
  layout: ["@scalengi/modeling-core", "@scalengi/modeling-bpmn"],
  "diagram-xml": ["@scalengi/modeling-core", "@xmldom/xmldom"],
  archimate: ["@scalengi/modeling-core", "@xmldom/xmldom"],
  uml: [
    "@scalengi/modeling-core",
    "@scalengi/modeling-libraries",
    "@xmldom/xmldom",
  ],
  react: [
    "@scalengi/modeling-core",
    "@xyflow/react",
    "html-to-image",
    "lucide-react",
    "react",
    "react-dom",
  ],
};
const escape = (name) => name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const boundaries = Object.entries(allowedImports).map(([name, allowed]) => ({
  files: [`packages/${name}/src/**/*.{ts,tsx}`],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            regex: `^(?!\\.|(${allowed.map(escape).join("|") || "$^"})(/|$))`,
            message: `packages/${name} may only import ${allowed.join(", ") || "its own files"}. See eslint.config.mjs.`,
          },
        ],
      },
    ],
  },
}));

export default [
  {
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      ".tools/**",
      ".claude/**",
      "references/**",
    ],
  },
  {
    files: ["packages/*/src/**/*.{ts,tsx}", "apps/*/src/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
  ...boundaries,
  {
    // Applications use the packages through their public entry points.
    files: ["apps/*/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "packages/[^/]+/(src|dist)",
              message: "Import @scalengi/modeling-* instead of package files.",
            },
          ],
        },
      ],
    },
  },
];
