import { Injectable } from '@nestjs/common';
import { collectDefaultMetrics, Registry } from 'prom-client';

@Injectable()
export class MetricsService {
  // Each app instance has its own registry, so metrics are never registered twice
  // (important when Jest creates the app again for every test).
  private readonly registry = new Registry();

  constructor() {
    this.registry.setDefaultLabels({ app: 'boonese-gaming' });

    // Default Node.js metrics, including:
    // - process_resident_memory_bytes  -> Memory Usage panel
    // - process_start_time_seconds     -> Process Uptime panel
    // - process_cpu_seconds_total      -> System CPU Usage panel
    collectDefaultMetrics({ register: this.registry });
  }

  getContentType(): string {
    return this.registry.contentType;
  }

  getMetrics(): Promise<string> {
    return this.registry.metrics();
  }
}
