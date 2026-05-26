// ============================================================
// ff-signal-sf1 — Provider Priority (iTick + Binance, sans redondance)
// ============================================================

import { Instrument } from './instruments';
import { Config } from '../core/config_loader';

export interface ProviderAssignment {
  instrument: Instrument;
  provider: {
    name: string;
    wsUrl: string;
    symbolFormat: string;
    key ? : string;
  };
}

export function buildProviderAssignments(
  instruments: Instrument[],
  config: Config
): ProviderAssignment[] {
  return instruments.map((instrument) => {
    const isForex = instrument.assetClass === 'forex' || instrument.assetClass === 'metal';
    
    return {
      instrument,
      provider: {
        name: isForex ? 'itick' : 'binance',
        wsUrl: isForex ?
          config.providers.forex.primary.ws_url :
          config.providers.crypto.primary.ws_url,
        symbolFormat: isForex ?
          (instrument.itickSymbol || instrument.symbol) :
          (instrument.binanceSymbol || instrument.symbol),
        key: isForex ? config.providers.forex.primary.key : undefined,
      },
    };
  });
}

export function getProviderUrl(provider: string, config: Config): string {
  switch (provider) {
    case 'itick':
      return config.providers.forex.primary.ws_url;
    case 'binance':
      return config.providers.crypto.primary.ws_url;
    default:
      return '';
  }
}