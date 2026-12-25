---
"@allons-y/opx-lint-js": major
---

Remove `@stylistic/eslint-plugin` and its formatting rules. The bundled config now holds only code-quality rules; enable `@allons-y/opx-format` to format with Prettier.

Without `@allons-y/opx-format`, `opx lint` no longer checks indentation, quotes, semicolons, trailing commas or the final newline. Enable it with `opx enable format`.
