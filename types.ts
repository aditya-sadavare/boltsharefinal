export interface FileMetadata {
  name: string;
  size: number;
  type: string;
}

export type FileTransferState = 'IDLE' | 'CONNECTING' | 'TRANSFERRING' | 'COMPLETED' | 'ERROR';

export interface TransferProgress {
  bytesTransferred: number;
  totalBytes: number;
  speed: number; // bytes per second
  percent: number;
}

// Signaling Types
export interface SignalingMessage {
  type: 'offer' | 'answer' | 'candidate';
  [key: string]: any;
}

export interface SignalingOfferPayload {
  offer: RTCSessionDescriptionInit;
  senderId: string; // We inject this to ensure receiver knows who sent it
}

export interface SignalingAnswerPayload {
  answer: RTCSessionDescriptionInit;
}

export interface SignalingCandidatePayload {
  candidate: RTCIceCandidate;
}

// Data Channel Message Types
export interface DCMessageMetadata {
  type: 'metadata';
  metadata: FileMetadata;
}

export interface DCMessageRequestChunk {
  type: 'request-chunk';
  offset: number;
}

export interface DCMessageComplete {
  type: 'complete';
}

export type DCMessage = DCMessageMetadata | DCMessageRequestChunk | DCMessageComplete;
