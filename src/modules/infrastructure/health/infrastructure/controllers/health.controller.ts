import { Controller, Get } from '@nestjs/common';

/** Ручка здоровья для компоуза: только «жив», базу не проверяет. */
@Controller('health')
export class HealthController {
  @Get()
  public health(): { status: string } {
    return { status: 'ok' };
  }
}
