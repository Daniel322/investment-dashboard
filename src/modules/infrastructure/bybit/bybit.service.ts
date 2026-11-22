import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RestClientV5 } from 'bybit-api';

@Injectable()
export class BybitService implements OnModuleInit {
  private readonly logger = new Logger(BybitService.name);
  private readonly client: RestClientV5;

  constructor(configService: ConfigService) {
    this.client = new RestClientV5({
      key: configService.getOrThrow<string>('bybit.apiKey'),
      secret: configService.getOrThrow<string>('bybit.apiSecret'),
      testnet: configService.get<boolean>('bybit.testnet', false),
    });
  }

  public async onModuleInit(): Promise<void> {
    const response = await this.client.getQueryApiKey();
    if (response.retCode !== 0) {
      throw new Error(
        `Failed to connect to Bybit: ${response.retMsg} (${response.retCode})`,
      );
    }

    this.logger.log('Successfully connected to Bybit API');
  }
}
