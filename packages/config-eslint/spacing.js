export const spacingRules = {
  "padding-line-between-statements": [
    "error",
    { blankLine: "always", prev: "*", next: "return" },
    { blankLine: "always", prev: "*", next: "throw" },
    { blankLine: "always", prev: "*", next: "block-like" },
    { blankLine: "always", prev: "block-like", next: "*" },
    { blankLine: "always", prev: "multiline-const", next: "*" },
    { blankLine: "always", prev: "multiline-let", next: "*" },
    { blankLine: "always", prev: "multiline-expression", next: "*" },
  ],
};
