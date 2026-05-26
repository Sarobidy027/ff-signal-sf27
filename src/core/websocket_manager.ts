// ============================================================
// ff-signal-sf1 — WebSocket Manager (CORRIGÉ)
// ============================================================

import { ConnectionPool } from '../websocket/connection_pool';
import { DataMerger } from '../websocket/data_merger';
import { ReconnectManager } from '../websocket/reconnect_manager';
import { StreamSubscriber } from '../websocket/stream_subscriber';
import { HeartbeatMonitor } from '../websocket/heartbeat_monitor';
import { Config } from './config_loader';
import { logger } from '../utils/logger';

export class WebSocketManager {
  private connectionPool: ConnectionPool;
  private dataMerger: DataMerger;
  private reconnectManager: ReconnectManager;
  private streamSubscriber: StreamSubscriber;
  private heartbeatMonitor: HeartbeatMonitor;
  private isConnected: boolean = false;
  
  constructor(
    connectionPool: ConnectionPool,
    dataMerger: DataMerger,
    reconnectManager: ReconnectManager,
    streamSubscriber: StreamSubscriber,
    heartbeatMonitor: HeartbeatMonitor
  ) {
    this.connectionPool = connectionPool;
    this.dataMerger = dataMerger;
    this.reconnectManager = reconnectManager;
    this.streamSubscriber = streamSubscriber;
    this.heartbeatMonitor = heartbeatMonitor;
  }
  
  async connectAll(): Promise < void > {
    logger.info('🔌 Connexion aux providers...');
    
    try {
      // Étape 1 : Connecter les providers
      await this.connectionPool.connectAll();
      logger.info('✅ Providers connectés');
      
      // Étape 2 : Attendre que les connexions soient stables
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      // Étape 3 : Souscrire aux symboles
      await this.streamSubscriber.subscribeAll();
      logger.info('✅ Souscriptions terminées');
      
      this.isConnected = true;
    } catch (error: any) {
      logger.error(`❌ Erreur connexion: ${error.message}`);
      this.isConnected = false;
    }
  }
  
  async disconnectAll(): Promise < void > {
    await this.connectionPool.closeAll();
    this.isConnected = false;
  }
  
  getConnectionStatus(): Map < string, boolean > {
    return this.connectionPool.getStatus();
  }
  
  isReady(): boolean {
    return this.isConnected;
  }
}