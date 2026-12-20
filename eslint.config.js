import globals from "globals";
import react from "eslint-plugin-react";
export default [{
  files: ["src/**/*.{js,jsx}"],
  languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.browser }, parserOptions: { ecmaFeatures: { jsx: true } } },
  plugins: { react },
  rules: { "no-undef": "error", "react/jsx-no-undef": "error", "react/jsx-uses-vars": "error", "react/jsx-uses-react": "error", "no-dupe-keys": "error", "no-unreachable": "error", "react/jsx-key": "warn" },
}];
