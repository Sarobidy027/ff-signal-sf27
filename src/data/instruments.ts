// ============================================================
// ff-signal-sf1 — Instruments Configuration (20 paires - sans redondance)
// ============================================================

import { Config } from '../core/config_loader';

export interface Instrument {
  symbol: string;
  assetClass: 'forex' | 'metal' | 'crypto';
  primaryProvider: 'itick' | 'binance';
  itickSymbol ? : string;
  binanceSymbol ? : string;
  fcsSymbol ? : string;
}

export function loadInstruments(config: Config): Instrument[] {
  const instruments: Instrument[] = [];
  
  // Forex → iTick
  for (const pair of config.symbols.forex) {
    instruments.push({
      symbol: pair,
      assetClass: 'forex',
      primaryProvider: 'itick',
      itickSymbol: config.mapping.itick[pair] || pair.replace('/', ''),
    });
  }
  
  // Métaux → iTick
  for (const pair of config.symbols.metals) {
    instruments.push({
      symbol: pair,
      assetClass: 'metal',
      primaryProvider: 'itick',
      itickSymbol: config.mapping.itick[pair] || pair.replace('/', ''),
    });
  }
  
  // Crypto → Binance
  for (const pair of config.symbols.crypto) {
    instruments.push({
      symbol: pair,
      assetClass: 'crypto',
      primaryProvider: 'binance',
      binanceSymbol: config.mapping.binance[pair] || pair.replace('/', '').toLowerCase(),
    });
  }
  
  return instruments;
}

export function getForexInstruments(instruments: Instrument[]): Instrument[] {
  return instruments.filter((i) => i.assetClass === 'forex' || i.assetClass === 'metal');
}

export function getCryptoInstruments(instruments: Instrument[]): Instrument[] {
  return instruments.filter((i) => i.assetClass === 'crypto');
}

export function getInstrumentBySymbol(instruments: Instrument[], symbol: string): Instrument | undefined {
  return instruments.find((i) => i.symbol === symbol);
}