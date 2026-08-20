const API = process.env.API_BASE ?? 'http://localhost:3001';
const email = process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@example.com';
const password = process.env.PLATFORM_ADMIN_PASSWORD ?? 'change-me';
let passed = 0, failed = 0;
function check(name: string, ok: boolean) { ok ? (passed++, console.log(`  PASS  ${name}`)) : (failed++, console.log(`  FAIL  ${name}`)); }
async function req(path: string, options: RequestInit = {}) {
  const response = await fetch(`${API}${path}`, { ...options, headers: { 'content-type': 'application/json', ...(options.headers ?? {}) } });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}
async function waitFor(id: string, status: string, headers: Record<string, string>) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const list = await req('/platform/jobs', { headers });
    const job = list.body.items?.find((item: any) => item.id === id);
    if (job?.status === status) return job;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}
async function main() {
console.log('=== 节点 6.3：持久化异步任务 ===');
const login = await req('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
const headers = { authorization: `Bearer ${login.body.token}` };
const key = `jobs-${Date.now()}`;
const first = await req('/platform/jobs', {
  method: 'POST', headers, body: JSON.stringify({ type: 'maintenance.noop', idempotencyKey: key }),
});
check('平台可创建受控运维任务', first.status === 201 && Boolean(first.body.id));
const duplicate = await req('/platform/jobs', {
  method: 'POST', headers, body: JSON.stringify({ type: 'maintenance.noop', idempotencyKey: key }),
});
check('相同幂等键只返回同一个任务', duplicate.status === 201 && duplicate.body.id === first.body.id);
const succeeded = await waitFor(first.body.id, 'SUCCEEDED', headers);
check('Worker 领取并完成任务', succeeded?.attempts === 1 && Boolean(succeeded.completedAt));

const doomed = await req('/platform/jobs', {
  method: 'POST', headers,
  body: JSON.stringify({ type: 'maintenance.fail', idempotencyKey: `${key}-fail`, maxAttempts: 2 }),
});
const dead = await waitFor(doomed.body.id, 'FAILED', headers);
check('失败任务按上限重试后可见', dead?.attempts === 2 && Boolean(dead.lastError));
check('失败任务释放 lease', dead?.lockedAt == null && dead?.lockedBy == null);
const retry = await req(`/platform/jobs/${doomed.body.id}/retry`, { method: 'POST', headers });
check('平台可人工重试失败任务', retry.status === 200 && ['PENDING', 'RUNNING'].includes(retry.body.status));
const deadAgain = await waitFor(doomed.body.id, 'FAILED', headers);
check('人工重试仍遵守最大尝试次数', deadAgain?.attempts === 2);
console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
if (failed) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
