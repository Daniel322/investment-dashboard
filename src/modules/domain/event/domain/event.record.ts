export type EventRecord<T = Record<string, unknown>> = {
  id: number;
  event: string;
  type: string;
  payload_id: string;
  data: T;
  created_at: Date;
};

export type UnsavedEventRecord<T = Record<string, unknown>> = Omit<
  EventRecord<T>,
  'id'
> &
  Partial<Pick<EventRecord<T>, 'id'>>;
