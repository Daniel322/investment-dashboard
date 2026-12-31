import { AppError } from '@common/errors/app.error';
import { IPositionSources, PositionSource } from './position-source.interface';

/** Реестр источников позиций по имени. */
export class PositionSources implements IPositionSources {
  private readonly byName = new Map<string, PositionSource>();

  /** Повтор имени — ошибка сборки, поэтому бросается исключение. */
  constructor(sources: readonly PositionSource[]) {
    for (const source of sources) {
      if (this.byName.has(source.name)) {
        throw new AppError(`Two position sources claim name "${source.name}"`);
      }

      this.byName.set(source.name, source);
    }
  }

  public get names(): readonly string[] {
    return [...this.byName.keys()];
  }

  public forSource(name: string): PositionSource | undefined {
    return this.byName.get(name);
  }
}
