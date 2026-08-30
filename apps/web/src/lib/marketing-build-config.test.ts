import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

function loadProductionConfig(overrides: Record<string, string | undefined>) {
  const environment: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production" };
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete environment[key];
    else environment[key] = value;
  }
  return spawnSync(
    process.execPath,
    ["-e", "import('./next.config.mjs')"],
    {
      cwd: path.resolve(__dirname, "../.."),
      env: environment,
      encoding: "utf8",
    },
  );
}

describe("production marketing build configuration", () => {
  it("rejects a missing public demo URL", () => {
    const result = loadProductionConfig({
      NEXT_PUBLIC_DEMO_SITE_URL: undefined,
      NEXT_PUBLIC_CONTACT_URL: "https://cal.example.test/demo",
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("NEXT_PUBLIC_DEMO_SITE_URL");
  });

  it("rejects a missing contact URL", () => {
    const result = loadProductionConfig({
      NEXT_PUBLIC_DEMO_SITE_URL: "https://demo.example.test",
      NEXT_PUBLIC_CONTACT_URL: undefined,
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("NEXT_PUBLIC_CONTACT_URL");
  });

  it("accepts valid production destinations", () => {
    const result = loadProductionConfig({
      NEXT_PUBLIC_DEMO_SITE_URL: "https://demo.example.test",
      NEXT_PUBLIC_CONTACT_URL: "mailto:sales@example.test",
    });
    expect(result.status).toBe(0);
  });
});
