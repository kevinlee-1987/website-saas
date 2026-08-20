import { Injectable } from '@nestjs/common';

interface HttpMetric {
  count: number;
  durationMs: number;
}

@Injectable()
export class MetricsService {
  private readonly http = new Map<string, HttpMetric>();

  observeHttp(method: string, status: number, durationMs: number): void {
    const normalizedMethod = method.toUpperCase().slice(0, 12);
    const statusClass = `${Math.floor(status / 100)}xx`;
    const key = `${normalizedMethod}|${statusClass}`;
    const current = this.http.get(key) ?? { count: 0, durationMs: 0 };
    current.count += 1;
    current.durationMs += Math.max(0, durationMs);
    this.http.set(key, current);
  }

  render(): string {
    const memory = process.memoryUsage();
    const lines = [
      '# HELP process_uptime_seconds Process uptime in seconds.',
      '# TYPE process_uptime_seconds gauge',
      `process_uptime_seconds ${process.uptime().toFixed(3)}`,
      '# HELP process_resident_memory_bytes Resident memory size in bytes.',
      '# TYPE process_resident_memory_bytes gauge',
      `process_resident_memory_bytes ${memory.rss}`,
      '# HELP http_requests_total Total HTTP responses by method and status class.',
      '# TYPE http_requests_total counter',
      '# HELP http_request_duration_ms_sum Total response duration in milliseconds.',
      '# TYPE http_request_duration_ms_sum counter',
      '# HELP http_request_duration_ms_count Number of measured HTTP responses.',
      '# TYPE http_request_duration_ms_count counter',
    ];
    for (const [key, value] of [...this.http.entries()].sort()) {
      const [method, statusClass] = key.split('|');
      const labels = `{method="${method}",status_class="${statusClass}"}`;
      lines.push(`http_requests_total${labels} ${value.count}`);
      lines.push(`http_request_duration_ms_sum${labels} ${value.durationMs}`);
      lines.push(`http_request_duration_ms_count${labels} ${value.count}`);
    }
    return `${lines.join('\n')}\n`;
  }
}

