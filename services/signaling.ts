import { io, Socket } from 'socket.io-client';
import { SIGNALING_URL } from '../constants';
import { SignalingOfferPayload, SignalingAnswerPayload, SignalingCandidatePayload } from '../types';

type EventHandler<T = any> = (data: T) => void;

class SignalingService {
  private socket: Socket | null = null;
  private socketId: string | null = null;
  
  // Event listeners storage
  private listeners: { [key: string]: EventHandler[] } = {
    'receiver-joined': [],
    'offer': [],
    'answer': [],
    'candidate': [],
    'connect': [],
    'disconnect': [],
    'error': []
  };

  constructor() {
    this.connect();
  }

  public connect() {
    if (this.socket?.connected) return;

    this.socket = io(SIGNALING_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    this.socket.on('connect', () => {
      console.log('Connected to signaling server:', this.socket?.id);
      this.socketId = this.socket?.id || null;
      this.notify('connect', this.socketId);
    });

    this.socket.on('disconnect', () => {
      console.log('Disconnected from signaling server');
      this.notify('disconnect', null);
    });

    this.socket.on('connect_error', (err) => {
      console.error('Connection error:', err);
      this.notify('error', err);
    });

    // Signaling Events
    this.socket.on('receiver-joined', (receiverSocketId: string) => {
      console.log('Receiver joined:', receiverSocketId);
      this.notify('receiver-joined', receiverSocketId);
    });

    this.socket.on('offer', (payload: any) => {
      console.log('Received offer');
      this.notify('offer', payload);
    });

    this.socket.on('answer', (payload: any) => {
      console.log('Received answer');
      this.notify('answer', payload);
    });

    this.socket.on('candidate', (payload: any) => {
      console.log('Received candidate');
      this.notify('candidate', payload);
    });
  }

  public getSocketId() {
    return this.socketId;
  }

  // Emitters
  public createSession(sessionId: string) {
    this.socket?.emit('create-session', sessionId);
  }

  public joinSession(sessionId: string) {
    this.socket?.emit('join-session', sessionId);
  }

  public sendOffer(target: string, offer: RTCSessionDescriptionInit) {
    // We wrap the offer and include our ID so the receiver knows who to reply to
    const payload: SignalingOfferPayload = {
      offer,
      senderId: this.socketId!
    };
    this.socket?.emit('offer', { target, offer: payload });
  }

  public sendAnswer(target: string, answer: RTCSessionDescriptionInit) {
    const payload: SignalingAnswerPayload = { answer };
    this.socket?.emit('answer', { target, answer: payload });
  }

  public sendCandidate(target: string, candidate: RTCIceCandidate) {
    const payload: SignalingCandidatePayload = { candidate };
    this.socket?.emit('candidate', { target, candidate: payload });
  }

  // Listener Management
  public onReceiverJoined(cb: EventHandler<string>) {
    this.register('receiver-joined', cb);
  }

  public onOffer(cb: EventHandler<any>) {
    this.register('offer', cb);
  }

  public onAnswer(cb: EventHandler<any>) {
    this.register('answer', cb);
  }

  public onCandidate(cb: EventHandler<any>) {
    this.register('candidate', cb);
  }

  public onConnect(cb: EventHandler<void>) {
    this.register('connect', cb);
  }

  private register(event: string, cb: EventHandler) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(cb);
  }

  public removeListener(event: string, cb: EventHandler) {
    if (this.listeners[event]) {
      this.listeners[event] = this.listeners[event].filter(fn => fn !== cb);
    }
  }

  private notify(event: string, data: any) {
    if (this.listeners[event]) {
      this.listeners[event].forEach(cb => cb(data));
    }
  }
}

export const signaling = new SignalingService();
