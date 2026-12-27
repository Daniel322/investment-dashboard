import { Inject, Injectable, Logger } from '@nestjs/common';
import { IContext } from '@common/context/context.interface';
import { AppError } from '@common/errors/app.error';
import { Result } from '@common/utils/result';
import { Event } from '@domain/event/domain/event.model';
import { EventRecord } from '@domain/event/domain/event.record';
import { IEventRepository } from '@domain/event/infrastructure/repositories/event.repository.interface';
import { IEventBus } from '@domain/event/application/bus/event-bus.interface';
import { IEventPublisher } from './event.publisher.interface';

@Injectable()
export class EventPublisher implements IEventPublisher {
  private readonly logger = new Logger(EventPublisher.name);

  constructor(
    @Inject(IEventRepository)
    private readonly eventRepository: IEventRepository,
    @Inject(IEventBus)
    private readonly eventBus: IEventBus,
  ) {}

  /**
   * Записывает событие в хранилище и после этого передаёт тот же объект события
   * in-process слушателям.
   *
   * Уведомление — best-effort: событие уже сохранено, поэтому сбой слушателей не
   * делает публикацию неуспешной и не вызывает повторной записи. Слушатели
   * дожидаются, поэтому события одного контекста обрабатываются по порядку.
   *
   * Событие, опубликованное внутри транзакции, доходит до слушателей до COMMIT:
   * данные этой транзакции со стороны ещё не видны.
   */
  public async publish<T = Record<string, unknown>>(
    context: IContext,
    event: Event<T>,
  ): Promise<Result<EventRecord<T>, Error>> {
    context.startSection('event.publisher.publish');
    try {
      const saved = await this.eventRepository.save(context, event.toRecord());
      if (saved.isExceptional()) {
        return Result.fail(saved.exception);
      }

      await this.notify(context, event);

      return saved;
    } finally {
      context.endSection('event.publisher.publish');
    }
  }

  private async notify<T>(context: IContext, event: Event<T>): Promise<void> {
    context.startSection('event.publisher.notify');
    try {
      await this.eventBus.emit(event);
    } catch (error) {
      const failure =
        error instanceof Error
          ? error
          : new AppError(String(error), false, { cause: error });
      this.logger.error(
        `Listeners of ${event.event} ${event.payloadId} failed: ${failure.message}`,
        failure.stack,
      );
    } finally {
      context.endSection('event.publisher.notify');
    }
  }
}
