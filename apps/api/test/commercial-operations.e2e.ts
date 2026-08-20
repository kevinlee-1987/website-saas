// Commercialization node 5: production health, release identity and metrics seam.

const BASE = process.env.API_BASE ?? 'http://localhost:3001';
let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, extra?: unknown): void {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}`, extra ?? '');
  }
}

async function json(path: string, headers?: Record<string, string>) {
  const response = await fetch(`${BASE}${path}`, { headers });
  return { response, body: await response.json() };
}

async function main() {
  console.log('=== 节点 5：生产健康、发布标识与监控 ===');

  const live = await json('/health');
  check('liveness 返回 200', live.response.status === 200, live.body);
  check('liveness 带 release 与 ISO 时间',
    typeof live.body?.release === 'string' &&
    live.body.release.length > 0 &&
    !Number.isNaN(Date.parse(live.body?.timestamp)),
    live.body,
  );

  const ready = await json('/health/ready');
  check('readiness 返回 200', ready.response.status === 200, ready.body);
  check('readiness 同时验证 DB 与 migration',
    ready.body?.db === 'up' &&
    ready.body?.migration === 'up' &&
    typeof ready.body?.requiredMigration === 'string' &&
    ready.body.requiredMigration.length > 0 &&
    typeof ready.body?.dbLatencyMs === 'number',
    ready.body,
  );

  const requestId = `acceptance-${Date.now()}`;
  const correlated = await json('/health', { 'x-request-id': requestId });
  check('响应回显 requestId 便于日志串联',
    correlated.response.headers.get('x-request-id') === requestId,
    correlated.response.headers.get('x-request-id'),
  );

  const metricsResponse = await fetch(`${BASE}/metrics`);
  const metrics = await metricsResponse.text();
  check('Prometheus metrics 端点可抓取',
    metricsResponse.status === 200 &&
    metricsResponse.headers.get('content-type')?.includes('text/plain'),
    metricsResponse.status,
  );
  check('metrics 包含进程与 HTTP 低基数指标',
    metrics.includes('process_uptime_seconds') &&
    metrics.includes('http_requests_total') &&
    metrics.includes('http_request_duration_ms_sum'),
    metrics.slice(0, 500),
  );

  console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
