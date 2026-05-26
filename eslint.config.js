// ESLint v9 flat config. No plugins — built-in `js.configs.recommended` plus
// a handful of project-specific rules.

import js from "@eslint/js";
import globals from "globals";

export default [
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      // Don't fail the build on unused args/vars that start with `_`.
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-empty": ["error", { allowEmptyCatch: true }],
      "prefer-const": "warn",
      eqeqeq: ["error", "smart"],
    },
  },
];
