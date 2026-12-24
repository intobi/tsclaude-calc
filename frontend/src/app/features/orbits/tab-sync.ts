import { Signal, signal } from '@angular/core';
import { Point } from './orbit-geometry';

/** Every open /orbits page on this machine (same origin) talks on this channel. */
export const ORBITS_CHANNEL = 'orbits';

/** How often a tab re-announces its sphere, even when it has not moved. */
export const HEARTBEAT_MS = 100;

/**
 * A peer that stays silent this long is treated as closed (closing normally says "bye" at once, so
 * this only catches crashed tabs). Generous on purpose: Chrome throttles timers in tabs hidden for
 * more than 5 minutes to once per minute.
 */
export const PEER_TIMEOUT_MS = 90_000;

/** A sphere owned by another tab, in screen coordinates. */
export interface Peer extends Point {
  id: string;
}

/** The part of `BroadcastChannel` that `TabSync` uses (tests pass a fake). */
export interface TabChannel {
  postMessage(message: unknown): void;
  close(): void;
  onmessage: ((event: MessageEvent) => void) | null;
}

/** Where `pagehide`, `pageshow` and `visibilitychange` are listened to (the window in the app). */
export type PageEvents = Pick<Window, 'addEventListener' | 'removeEventListener'>;

type TabMessage = { type: 'state'; id: string; x: number; y: number } | { type: 'bye'; id: string };

/** Random tab id; unlike `crypto.randomUUID`, this also works on plain HTTP outside localhost. */
function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(16)).join('-');
}

function isTabMessage(data: unknown): data is TabMessage {
  if (typeof data !== 'object' || data === null) return false;
  const message = data as Record<string, unknown>;
  if (typeof message['id'] !== 'string') return false;
  if (message['type'] === 'bye') return true;
  return (
    message['type'] === 'state' && Number.isFinite(message['x']) && Number.isFinite(message['y'])
  );
}

/**
 * Lets the open tabs of the same page find each other: each tab announces where its sphere is
 * (on every move and on a heartbeat) and keeps the list of the other tabs' spheres.
 */
export class TabSync {
  private readonly peerMap = new Map<string, Peer & { seenAt: number }>();
  private readonly peerList = signal<Peer[]>([]);
  private heartbeat?: ReturnType<typeof setInterval>;
  /** `null` while the page is hidden for good, in the back/forward cache or destroyed. */
  private channel: TabChannel | null = null;
  private position: Point | null = null;

  /** The spheres of the other open tabs. */
  readonly peers: Signal<Peer[]> = this.peerList.asReadonly();

  constructor(
    private readonly openChannel: () => TabChannel = () => new BroadcastChannel(ORBITS_CHANNEL),
    private readonly page: PageEvents = window,
    readonly id: string = randomId(),
  ) {
    this.connect();
    this.page.addEventListener('pagehide', this.onPageHide);
    this.page.addEventListener('pageshow', this.onPageShow);
    this.page.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  /** Moves this tab's sphere; other tabs hear about it right away. */
  setPosition(position: Point) {
    const moved = this.position?.x !== position.x || this.position?.y !== position.y;
    this.position = { x: position.x, y: position.y };
    if (moved) this.announce();
  }

  /** Says goodbye to the other tabs and stops listening. Safe to call more than once. */
  destroy() {
    this.disconnect();
    this.page.removeEventListener('pagehide', this.onPageHide);
    this.page.removeEventListener('pageshow', this.onPageShow);
    this.page.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private readonly onPageHide = () => this.disconnect();
  /** Going back can restore the page from the back/forward cache with this object still alive. */
  private readonly onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) this.connect();
  };
  private readonly onVisibilityChange = () => this.announce();

  private connect() {
    if (this.channel) return;
    this.channel = this.openChannel();
    this.channel.onmessage = (event) => this.receive(event.data);
    this.heartbeat = setInterval(() => this.tick(), HEARTBEAT_MS);
    this.announce();
  }

  private disconnect() {
    if (!this.channel) return;
    this.post({ type: 'bye', id: this.id });
    clearInterval(this.heartbeat);
    this.channel.onmessage = null;
    this.channel.close();
    this.channel = null;
    this.peerMap.clear();
    this.publish();
  }

  private tick() {
    this.announce();
    const oldest = Date.now() - PEER_TIMEOUT_MS;
    let pruned = false;
    for (const [id, peer] of this.peerMap) {
      if (peer.seenAt < oldest) {
        this.peerMap.delete(id);
        pruned = true;
      }
    }
    if (pruned) this.publish();
  }

  private announce() {
    if (this.position) this.post({ type: 'state', id: this.id, ...this.position });
  }

  private post(message: TabMessage) {
    this.channel?.postMessage(message);
  }

  private receive(data: unknown) {
    if (!isTabMessage(data) || data.id === this.id) return;
    if (data.type === 'bye') {
      if (this.peerMap.delete(data.id)) this.publish();
      return;
    }
    const isNew = !this.peerMap.has(data.id);
    this.peerMap.set(data.id, { id: data.id, x: data.x, y: data.y, seenAt: Date.now() });
    this.publish();
    // A newcomer learns about this tab immediately instead of waiting for the next heartbeat.
    if (isNew) this.announce();
  }

  private publish() {
    this.peerList.set([...this.peerMap.values()].map(({ id, x, y }) => ({ id, x, y })));
  }
}
