import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  globalIgnores([
    ".next/**",
    "legacy/**",
    "out/**",
    "build/**",
    "coverage/**",
    "dist/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
