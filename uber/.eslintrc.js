// https://docs.expo.dev/guides/using-eslint/
module.exports = {
  extends: ["expo", "prettier"],
  plugins: ["prettier", "import"],
  rules: {
    // Keep the core rule here. The installed Expo ESLint runner resolves ESLint 9
    // from the workspace root, while this TypeScript rule wraps that core rule
    // without supplying its default options, which crashes lint at rule load.
    "@typescript-eslint/no-unused-expressions": "off",
    "no-unused-expressions": "error",
    "prettier/prettier": ["error", { endOfLine: "auto" }],
    "import/order": [
      "error",
      {
        groups: [
          "builtin",
          "external",
          "internal",
          "parent",
          "sibling",
          "index",
          "object",
          "type",
        ],
        "newlines-between": "always",
        alphabetize: {
          order: "asc",
          caseInsensitive: true,
        },
      },
    ],
  },
};
