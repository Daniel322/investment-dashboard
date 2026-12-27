import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Event } from '@domain/event/domain/event.model';
import { IEventBus } from '@domain/event/application/bus/event-bus.interface';

/**
 * In-process шина поверх @nestjs/event-emitter: событие получают слушатели
 * с @OnEvent по имени event.event.
 */
@Injectable()
export class EventBus implements IEventBus {
  constructor(private readonly emitter: EventEmitter2) {}

  public async emit<T = Record<string, unknown>>(
    event: Event<T>,
  ): Promise<void> {
    await this.emitter.emitAsync(event.event, event);
  }
}
