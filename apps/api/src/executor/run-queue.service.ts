import { Injectable } from '@nestjs/common';

/**
 * In-process job queue (Section 2/10: no Redis/BullMQ in v1). Concurrency 1
 * means test runs execute strictly one at a time. A NestJS provider is a
 * per-module singleton by default, so as long as ExecutorModule is only
 * imported once (it is — from AppModule) this is a single queue for the
 * whole process.
 *
 * p-queue v8 ships ESM-only (`"type": "module"`, no `require` export
 * condition), while apps/api compiles under `module: nodenext` with a
 * CommonJS package.json. A static `import PQueue from 'p-queue'` would
 * therefore fail to typecheck (TS1479: an ESM-only module can't be
 * imported with `require`). A dynamic `import()` sidesteps that — it
 * compiles to an async `import()` call regardless of module target, which
 * Node's CJS loader can call into an ESM module.
 */
@Injectable()
export class RunQueueService {
  private queuePromise: Promise<import('p-queue').default> | null = null;

  private getQueue(): Promise<import('p-queue').default> {
    if (!this.queuePromise) {
      this.queuePromise = import('p-queue').then(({ default: PQueue }) => new PQueue({ concurrency: 1 }));
    }
    return this.queuePromise;
  }

  async enqueue<T>(task: () => Promise<T>): Promise<T> {
    const queue = await this.getQueue();
    return queue.add(task) as Promise<T>;
  }
}
