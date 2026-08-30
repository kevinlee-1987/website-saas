import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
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
  it("provisions the Web storefront and domain-routing fixtures for API e2e", () => {
    const workflow = readFileSync(
      path.resolve(__dirname, "../../../../.github/workflows/ci.yml"),
      "utf8",
    );
    const apiTestsJob = workflow.match(/\n  api-tests:[\s\S]*?\n  web-build:/)?.[0];
    expect(apiTestsJob).toBeTruthy();
    for (const key of [
      "CF_FALLBACK_ORIGIN",
      "NEXT_PUBLIC_API_BASE",
      "NEXT_PUBLIC_DEMO_SITE_URL",
      "NEXT_PUBLIC_CONTACT_URL",
    ]) {
      expect(apiTestsJob).toMatch(new RegExp(`^\\s+${key}:\\s*\\S+`, "m"));
    }
    expect(apiTestsJob).toMatch(/npm install --prefix apps\/web/);
    expect(apiTestsJob).toMatch(/npm run build:web/);
    expect(apiTestsJob).toMatch(/npm --prefix apps\/web run start/);
  });

  it("supplies every public build value in the CI web-build job", () => {
    const workflow = readFileSync(
      path.resolve(__dirname, "../../../../.github/workflows/ci.yml"),
      "utf8",
    );
    const webBuildJob = workflow.match(/\n  web-build:[\s\S]*?\n  container-build:/)?.[0];
    expect(webBuildJob).toBeTruthy();
    for (const key of [
      "NEXT_PUBLIC_API_BASE",
      "NEXT_PUBLIC_DEMO_SITE_URL",
      "NEXT_PUBLIC_CONTACT_URL",
    ]) {
      expect(webBuildJob).toMatch(new RegExp(`^\\s+${key}:\\s*\\S+`, "m"));
    }
  });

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
