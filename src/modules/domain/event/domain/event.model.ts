import { EventRecord, UnsavedEventRecord } from './event.record';

type CreateEventData<T> = Pick<
  EventRecord<T>,
  'event' | 'type' | 'payload_id' | 'data'
>;

type EventData<T> = CreateEventData<T> &
  Partial<Pick<EventRecord<T>, 'id' | 'created_at'>>;

export class Event<T = Record<string, unknown>> {
  public readonly id?: number;
  public readonly event: string;
  public readonly type: string;
  public readonly payloadId: string;
  public readonly data: T;
  public readonly createdAt: Date;

  constructor({
    id,
    event,
    type,
    payload_id,
    data,
    created_at = new Date(),
  }: EventData<T>) {
    this.id = id;
    this.event = event;
    this.type = type;
    this.payloadId = payload_id;
    this.data = data;
    this.createdAt = created_at;
  }

  public static create<T>(data: CreateEventData<T>): Event<T> {
    return new Event(data);
  }

  public static fromRecord<T>(record: EventRecord<T>): Event<T> {
    return new Event(record);
  }

  public toRecord(): UnsavedEventRecord<T> {
    return {
      id: this.id,
      event: this.event,
      type: this.type,
      payload_id: this.payloadId,
      data: this.data,
      created_at: this.createdAt,
    };
  }
}
