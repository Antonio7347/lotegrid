import { Client, type IMessage, type StompSubscription } from "@stomp/stompjs";
import { getAccessToken } from "./client";

type MessageHandler<T> = (payload: T) => void;

class LoteGridStompManager {
  private client: Client | null = null;
  private connected = false;
  private generation = 0;
  private listeners = new Set<(connected: boolean) => void>();
  private subscriptions = new Map<
    string,
    { callbacks: Set<MessageHandler<unknown>>; stompSub: StompSubscription | null }
  >();

  private resolveWsUrl(): string {
    const configured = import.meta.env.VITE_WS_URL || "/ws";
    if (configured.startsWith("ws://") || configured.startsWith("wss://")) {
      return configured;
    }
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${window.location.host}${configured}`;
  }

  private isClientReady(): boolean {
    return Boolean(this.client && this.connected && this.client.connected);
  }

  public connect(): void {
    if (this.client?.active) return;

    const myGen = ++this.generation;
    const token = getAccessToken();
    const client = new Client({
      brokerURL: this.resolveWsUrl(),
      connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      reconnectDelay: 4000,
      heartbeatIncoming: 15000,
      heartbeatOutgoing: 15000,
      onConnect: () => {
        if (myGen !== this.generation || this.client !== client) return;
        this.connected = true;
        this.emitStatus(true);
        this.resubscribeAll();
      },
      onDisconnect: () => {
        if (myGen !== this.generation) return;
        this.connected = false;
        this.emitStatus(false);
      },
      onWebSocketClose: () => {
        if (myGen !== this.generation) return;
        this.connected = false;
        this.emitStatus(false);
      },
      onStompError: () => {
        if (myGen !== this.generation) return;
        this.connected = false;
        this.emitStatus(false);
      },
    });

    this.client = client;
    client.activate();
  }

  public reconnectWithFreshAuth(): void {
    // Mark disconnected synchronously before deactivating so concurrent subscribe() calls queue safely
    this.generation++;
    this.connected = false;
    this.emitStatus(false);

    const oldClient = this.client;
    this.client = null;
    this.subscriptions.forEach((entry) => {
      entry.stompSub = null;
    });

    if (oldClient) {
      void oldClient
        .deactivate()
        .catch(() => {})
        .finally(() => {
          this.connect();
        });
    } else {
      this.connect();
    }
  }

  public onConnectionChange(listener: (connected: boolean) => void): () => void {
    this.listeners.add(listener);
    listener(this.connected);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public subscribe<T>(destination: string, callback: MessageHandler<T>): () => void {
    this.connect();
    let entry = this.subscriptions.get(destination);
    if (!entry) {
      entry = { callbacks: new Set(), stompSub: null };
      this.subscriptions.set(destination, entry);
      if (this.isClientReady()) {
        entry.stompSub = this.attachSubscription(destination, entry.callbacks);
      }
    }
    entry.callbacks.add(callback as MessageHandler<unknown>);

    return () => {
      const current = this.subscriptions.get(destination);
      if (!current) return;
      current.callbacks.delete(callback as MessageHandler<unknown>);
      if (current.callbacks.size === 0) {
        try {
          current.stompSub?.unsubscribe();
        } catch {
          // Ignore if connection already closed
        }
        this.subscriptions.delete(destination);
      }
    };
  }

  private resubscribeAll(): void {
    if (!this.isClientReady()) return;
    this.subscriptions.forEach((entry, destination) => {
      try {
        entry.stompSub?.unsubscribe();
      } catch {
        // Ignore stale subscription
      }
      entry.stompSub = this.attachSubscription(destination, entry.callbacks);
    });
  }

  private attachSubscription(
    destination: string,
    callbacks: Set<MessageHandler<unknown>>
  ): StompSubscription | null {
    if (!this.isClientReady() || !this.client) return null;
    try {
      return this.client.subscribe(destination, (msg: IMessage) => {
        try {
          const parsed = JSON.parse(msg.body) as unknown;
          callbacks.forEach((cb) => cb(parsed));
        } catch {
          // Ignore malformed JSON frame
        }
      });
    } catch {
      return null;
    }
  }

  private emitStatus(status: boolean): void {
    this.listeners.forEach((l) => l(status));
  }
}

export const stompManager = new LoteGridStompManager();
