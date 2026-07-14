import { Body, Controller, DefaultValuePipe, Get, Param, ParseIntPipe, ParseUUIDPipe, Post, Query, Sse } from '@nestjs/common';
import type { MessageEvent } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { fromEvent, map, takeWhile, type Observable } from 'rxjs';
import { StartRunRequestSchema, type RunEvent, type StartRunRequestDto } from '@qratix/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ExecutorService } from './executor.service';

@Controller()
export class ExecutorController {
  constructor(
    private readonly executor: ExecutorService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @Post('tests/:id/run')
  startRun(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(StartRunRequestSchema)) dto: StartRunRequestDto,
  ) {
    return this.executor.startRun(id, dto);
  }

  @Get('tests/:id/runs')
  listRuns(@Param('id', ParseUUIDPipe) id: string) {
    return this.executor.listRuns(id);
  }

  /** Must be declared before runs/:id so 'recent' isn't parsed as a UUID. */
  @Get('runs/recent')
  listRecent(@Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number) {
    return this.executor.listRecentRuns(Math.min(Math.max(limit, 1), 50));
  }

  @Get('runs/:id')
  getRun(@Param('id', ParseUUIDPipe) id: string) {
    return this.executor.getRun(id);
  }

  @Get('runs/:id/steps/:index/screenshot')
  getScreenshot(@Param('id', ParseUUIDPipe) id: string, @Param('index', ParseIntPipe) index: number) {
    return this.executor.getScreenshotUrl(id, index);
  }

  /**
   * Live run stream (Section 3): forwards events emitted for this run_id as
   * they happen and completes once run_finished is observed (inclusive —
   * the client still receives that final event before the stream closes).
   * No replay: a client that connects after some events already fired
   * simply starts receiving from whatever is emitted next.
   */
  @Sse('runs/:id/stream')
  stream(@Param('id', ParseUUIDPipe) id: string): Observable<MessageEvent> {
    return fromEvent<RunEvent>(this.eventEmitter, `run.${id}`).pipe(
      takeWhile((event) => event.type !== 'run_finished', true),
      map((event) => ({ data: event })),
    );
  }
}
