// ============================================================
// ff-signal-sf1 — iTick WebSocket Provider (AUTH PAR HEADER)
// ============================================================

import WebSocket from 'ws';
import { BaseProvider, ProviderConfig, ProviderStream } from './base_provider';
import { logger } from '../../utils/logger';

export class ITickProvider extends BaseProvider {
  private pendingSubscriptions: ProviderStream[] = [];
  private apiKey: string;
  private pingInterval: NodeJS.Timeout | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private intentionalClose: boolean = false;
  
  constructor(config: ProviderConfig) {
    super(config, 'itick');
    this.apiKey = config.key || 'bc6ade71f8cd4afda3bfec093337e659eebcc359ab624c27965db9ea532dd297';
    this.maxReconnectAttempts = 10;
  }
  
  async connect(): Promise < void > {
    return new Promise((resolve, reject) => {
      this.cleanup();
      
      const url = this.config.wsUrl;
      logger.info(`🔗 iTick connexion à ${url} (auth par header token)`);
      
      let ws: WebSocket;
      try {
        // Connexion avec header token pour l'authentification
        ws = new WebSocket(url, {
          headers: {
            'token': this.apiKey,
          },
        });
        this.ws = ws;
      } catch (error: any) {
        logger.error(`❌ iTick création WebSocket échouée: ${error.message}`);
        reject(error);
        return;
      }
      
      const connectionTimeout = setTimeout(() => {
        logger.error('❌ iTick timeout connexion (20s)');
        this.intentionalClose = true;
        ws.close();
        reject(new Error('iTick connection timeout'));
      }, 20000);
      
      ws.on('open', () => {
        logger.info('🔗 iTick WebSocket ouvert, attente authentification...');
        // L'authentification est gérée par le header token
        // Le serveur va répondre avec {"code":1,"resAc":"auth","msg":"authenticated"}
      });
      
      ws.on('message', (data: WebSocket.Data) => {
        try {
          const msg = JSON.parse(data.toString());
          
          // Message d'authentification réussie
          if (msg.resAc === 'auth' && msg.code === 1) {
            clearTimeout(connectionTimeout);
            this.connected = true;
            this.reconnectAttempts = 0;
            this.intentionalClose = false;
            logger.info('🔗 iTick authentifié avec succès');
            
            // Ping toutes les 30 secondes
            this.startPing();
            
            // Souscrire aux symboles en attente
            const pending = [...this.pendingSubscriptions];
            this.pendingSubscriptions = [];
            for (const sub of pending) {
              this.subscribe(sub);
            }
            
            this.emit('connected');
            resolve();
            return;
          }
          
          // Message d'erreur d'authentification
          if (msg.resAc === 'auth' && msg.code !== 1) {
            clearTimeout(connectionTimeout);
            logger.error(`❌ iTick authentification échouée: ${msg.msg || 'inconnue'}`);
            this.intentionalClose = true;
            ws.close();
            reject(new Error(`iTick auth failed: ${msg.msg}`));
            return;
          }
          
          // Données de tick/quote
          if (msg.s && msg.ld !== undefined) {
            this.emit('tick', {
              symbol: msg.s,
              price: msg.ld,
              volume: msg.v || 0,
              direction: msg.d,
              bid: msg.b,
              ask: msg.a,
              timestamp: msg.t,
              raw: msg,
            });
          }
          
          // Format quote iTick
          if (msg.tick && msg.data) {
            for (const item of msg.data) {
              this.emit('tick', {
                symbol: item.s || msg.symbol,
                price: item.ld || item.price,
                volume: item.v || 0,
                direction: item.d,
                bid: item.b,
                ask: item.a,
                timestamp: item.t || msg.timestamp,
                raw: item,
              });
            }
          }
        } catch {}
      });
      
      ws.on('error', (error: Error) => {
        clearTimeout(connectionTimeout);
        this.cleanup();
        logger.error(`❌ iTick WebSocket error: ${error?.message || 'erreur vide'}`);
        this.connected = false;
        this.emit('error', error);
        reject(error);
      });
      
      ws.on('close', (code: number, reason: Buffer) => {
        clearTimeout(connectionTimeout);
        this.cleanup();
        this.connected = false;
        
        const reasonStr = reason?.toString() || 'aucune';
        logger.warn(`⚠️  iTick fermé - code: ${code}, raison: ${reasonStr}`);
        
        if (this.intentionalClose) {
          logger.info('🔌 iTick fermeture intentionnelle');
          return;
        }
        
        this.scheduleReconnect();
      });
      
      ws.on('unexpected-response', (req, res) => {
        clearTimeout(connectionTimeout);
        this.cleanup();
        logger.error(`❌ iTick réponse inattendue: ${res.statusCode} ${res.statusMessage}`);
        reject(new Error(`iTick HTTP ${res.statusCode}: ${res.statusMessage}`));
      });
    });
  }
  
  private startPing(): void {
    this.stopPing();
    this.pingInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ ac: 'ping' }));
        } catch {}
      }
    }, 30000);
  }
  
  private stopPing(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }
  
  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      logger.error(`❌ iTick épuisé (${this.reconnectAttempts} tentatives), abandon`);
      return;
    }
    
    const delay = Math.min(2000 * Math.pow(2, this.reconnectAttempts), 60000);
    this.reconnectAttempts++;
    logger.info(`🔄 iTick reconnexion #${this.reconnectAttempts} dans ${delay}ms`);
    
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch((err) => {
        logger.warn(`⚠️  iTick reconnexion échouée: ${err.message}`);
      });
    }, delay);
  }
  
  subscribe(stream: ProviderStream): void {
    const symbolKey = stream.symbol;
    
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      if (!this.pendingSubscriptions.find(s => s.symbol === stream.symbol)) {
        this.pendingSubscriptions.push(stream);
      }
      return;
    }
    
    if (!this.subscriptions.has(symbolKey)) {
      this.subscriptions.add(symbolKey);
      const msg = JSON.stringify({
        ac: 'subscribe',
        params: stream.symbol,
        types: 'quote',
      });
      try {
        this.ws.send(msg, (err) => {
          if (err) {
            logger.warn(`⚠️  iTick échec souscription ${symbolKey}: ${err.message}`);
          } else {
            logger.info(`📡 iTick souscrit à ${symbolKey}`);
          }
        });
      } catch (error: any) {
        logger.warn(`⚠️  iTick exception souscription ${symbolKey}: ${error.message}`);
      }
    }
  }
  
  unsubscribe(stream: ProviderStream): void {
    this.subscriptions.delete(stream.symbol);
  }
  
  private cleanup(): void {
    this.stopPing();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
  
  close(): void {
    this.intentionalClose = true;
    this.cleanup();
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    this.connected = false;
    this.pendingSubscriptions = [];
    this.subscriptions.clear();
  }
}