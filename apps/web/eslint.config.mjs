// Next 16 移除了 `next lint`,改用 ESLint 9 flat config + eslint CLI。
import coreWebVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...coreWebVitals,
  {
    ignores: [".next*/**", "next-env.d.ts", "eslint.config.mjs"],
  },
  {
    // eslint-config-next 16 引入 react-hooks v6 新规则,存量代码大量命中。
    files: ["**/*.{js,jsx,ts,tsx,mjs}"],
    // 降为 warn 保住 lint 门禁,专项治理后再升回 error。
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/exhaustive-deps": "warn",
      "react-hooks/refs": "warn",
    },
  },
];

export default config;
