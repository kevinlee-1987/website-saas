import * as fs from 'fs';
import { join } from 'path';

// 轻量 .env 加载(无第三方依赖)。从工程根向上查找 .env。
// 仅设置未定义的键,不覆盖已存在的进程环境变量。
export function loadRootEnv() {
  const candidates = [
    join(process.cwd(), '.env'),
    join(process.cwd(), '..', '.env'),
    join(process.cwd(), '..', '..', '.env'),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let rest = line.slice(eq + 1).trim();
      let value: string;
      const quote = rest[0];
      if (quote === '"' || quote === "'") {
        // 取到下一个同类引号为止,引号后的内容(如 # 注释)丢弃
        const end = rest.indexOf(quote, 1);
        value = end === -1 ? rest.slice(1) : rest.slice(1, end);
      } else {
        // 未加引号:去掉行内 # 注释
        const hash = rest.indexOf('#');
        value = (hash === -1 ? rest : rest.slice(0, hash)).trim();
      }
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
    return;
  }
}
