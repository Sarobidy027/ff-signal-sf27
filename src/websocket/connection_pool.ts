// ============================================================
// ff-signal-sf1 — Connection Pool (iTick + Binance)
// ============================================================

import { BaseProvider } from '../data/market_providers/base_provider';
import { BinanceProvider } from '../data/market_providers/binance_provider';
import { ITickProvider } from '../data/market_providers/itick_provider';
import { Config } from '../core/config_loader';
import { logger } from '../utils/logger';

export class ConnectionPool {
  private providers: Map < string, BaseProvider > ;
  private connectionStatus: Map < string, boolean > ;
  
  constructor(config: Config) {
    this.providers = new Map();
    this.connectionStatus = new Map();
    
    // iTick (Forex + Or)
    const itickConfig = {
      name: 'iTick',
      wsUrl: config.providers.forex.primary.ws_url,
      apiUrl: config.providers.forex.primary.api_url,
      key: config.providers.forex.primary.key,
    };
    this.providers.set('itick', new ITickProvider(itickConfig));
    this.connectionStatus.set('itick', false);
    
    // Binance (Crypto)
    const binanceConfig = {
      name: 'Binance',
      wsUrl: config.providers.crypto.primary.ws_url,
      apiUrl: config.providers.crypto.primary.api_url,
    };
    this.providers.set('binance', new BinanceProvider(binanceConfig));
    this.connectionStatus.set('binance', false);
  }
  
  async connectAll(): Promise < void > {
    logger.info('🔌 Connexion aux providers...');
    
    // Binance d'abord (le plus fiable)
    try {
      const binance = this.providers.get('binance') !;
      await binance.connect();
      this.connectionStatus.set('binance', true);
      logger.info('✅ Binance connecté');
    } catch (error: any) {
      logger.error(`❌ Binance échec: ${error?.message || 'erreur inconnue'}`);
      this.connectionStatus.set('binance', false);
    }
    
    // iTick ensuite
    try {
      const itick = this.providers.get('itick') !;
      await itick.connect();
      this.connectionStatus.set('itick', true);
      logger.info('✅ iTick connecté');
    } catch (error: any) {
      logger.error(`❌ iTick échec: ${error?.message || 'erreur inconnue'}`);
      this.connectionStatus.set('itick', false);
    }
    
    const connected = this.getActiveProviders();
    logger.info(`📊 Providers connectés: ${connected.length}/2 (${connected.join(', ') || 'aucun'})`);
  }
  
  async closeAll(): Promise < void > {
    for (const [name, provider] of this.providers) {
      try { provider.close(); } catch {}
      this.connectionStatus.set(name, false);
    }
  }
  
  getProvider(name: string): BaseProvider | undefined {
    return this.providers.get(name);
  }
  
  getStatus(): Map < string, boolean > {
    return new Map(this.connectionStatus);
  }
  
  getActiveProviders(): string[] {
    return Array.from(this.connectionStatus.entries())
      .filter(([_, connected]) => connected)
      .map(([name]) => name);
  }
}