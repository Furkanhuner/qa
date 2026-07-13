import { Controller, Get, HttpException, HttpStatus } from '@nestjs/common';
import type { HealthResponseDto } from '@qratix/shared';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  async check(): Promise<HealthResponseDto> {
    const db = await this.healthService.checkDb();
    const response: HealthResponseDto = { status: db === 'ok' ? 'ok' : 'error', db };

    if (db === 'error') {
      // Nest returns whatever object is passed as the HttpException body,
      // so the client still receives the HealthResponseDto shape — just
      // with a 503 status instead of the default 200.
      throw new HttpException(response, HttpStatus.SERVICE_UNAVAILABLE);
    }

    return response;
  }
}
