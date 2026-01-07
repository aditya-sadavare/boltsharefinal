import React, { useState, useEffect, useRef, useCallback } from 'react';
import { signaling } from '../services/signaling';
import { ICE_SERVERS, CHUNK_SIZE } from '../constants';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ProgressBar } from '../components/ProgressBar';
import { FileUp, Copy, CheckCircle, RefreshCcw, AlertTriangle } from 'lucide-react';
import { FileMetadata, DCMessage } from '../types';

export const Sender: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [sessionId, setSessionId] = useState<string>('');
  const [status, setStatus] = useState<string>('SELECT_FILE');
  const [progress, setProgress] = useState(0);
  const [receiverId, setReceiverId] = useState<string | null>(null);
  
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const candidatesQueue = useRef<RTCIceCandidate[]>([]);
  
  // Refs to avoid stale closures in callbacks
  const fileRef = useRef<File | null>(null);
  const receiverIdRef = useRef<string | null>(null);

  useEffect(() => {
    fileRef.current = file;
  }, [file]);

  const generateSessionId = () => {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  };

  const cleanup = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    setFile(null);
    fileRef.current = null;
    setSessionId('');
    setStatus('SELECT_FILE');
    setProgress(0);
    setReceiverId(null);
    receiverIdRef.current = null;
    candidatesQueue.current = [];
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setStatus('READY_TO_CREATE');
    }
  };

  const startSession = () => {
    const id = generateSessionId();
    setSessionId(id);
    signaling.createSession(id);
    setStatus('WAITING');
  };

  // --- WebRTC Logic ---

  const sendFileMetadata = (f: File, dc: RTCDataChannel) => {
    if (dc.readyState !== 'open') {
      console.warn("Attempted to send metadata but DC is not open");
      return;
    }
    console.log("Sending metadata for:", f.name);
    const metadata: FileMetadata = {
      name: f.name,
      size: f.size,
      type: f.type
    };
    dc.send(JSON.stringify({ type: 'metadata', metadata }));
  };

  const sendChunk = (f: File, offset: number, dc: RTCDataChannel) => {
    if (dc.readyState !== 'open') return;

    if (offset >= f.size) {
      dc.send(JSON.stringify({ type: 'complete' }));
      setStatus('COMPLETED');
      setProgress(100);
      return;
    }

    const chunk = f.slice(offset, offset + CHUNK_SIZE);
    const reader = new FileReader();
    
    reader.onload = (e) => {
      if (e.target?.result) {
        dc.send(e.target.result as ArrayBuffer);
        
        // Update progress
        const newProgress = Math.min(100, ((offset + chunk.size) / f.size) * 100);
        setProgress(newProgress);
      }
    };
    
    reader.readAsArrayBuffer(chunk);
  };

  const setupDataChannel = (dc: RTCDataChannel) => {
    dc.binaryType = 'arraybuffer'; // CRITICAL: Ensure we send/receive ArrayBuffers if needed
    
    dc.onopen = () => {
      console.log('DataChannel OPEN');
      if (fileRef.current) {
        sendFileMetadata(fileRef.current, dc);
        setStatus('TRANSFERRING');
      } else {
        console.error("File is missing in onopen!");
      }
    };

    dc.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data) as DCMessage;
        if (msg.type === 'request-chunk' && fileRef.current) {
          sendChunk(fileRef.current, msg.offset, dc);
        }
      } catch (e) {
        console.error('Error parsing DC message:', e);
      }
    };
  };

  const initializePeerConnection = useCallback(() => {
    console.log('Initializing PeerConnection');
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;

    pc.onicecandidate = (event) => {
      if (event.candidate && receiverIdRef.current) {
        signaling.sendCandidate(receiverIdRef.current, event.candidate);
      } else if (event.candidate) {
        console.warn("Generated ICE candidate but no receiver ID yet");
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('Connection state:', pc.connectionState);
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        setStatus('ERROR');
      }
    };

    const dc = pc.createDataChannel('file-transfer');
    dcRef.current = dc;
    setupDataChannel(dc);

    return pc;
  }, []);

  // --- Signaling Event Handlers ---

  useEffect(() => {
    const handleReceiverJoined = async (id: string) => {
      console.log('Receiver joined with ID:', id);
      setReceiverId(id);
      receiverIdRef.current = id;
      setStatus('CONNECTING');

      const pc = initializePeerConnection();
      
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        signaling.sendOffer(id, offer);
      } catch (err) {
        console.error('Error creating offer:', err);
        setStatus('ERROR');
      }
    };

    const handleAnswer = async (payload: any) => {
      console.log('Received Answer');
      if (pcRef.current) {
        try {
          const answer = payload.answer?.answer || payload.answer || payload;
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
          
          candidatesQueue.current.forEach(candidate => {
            pcRef.current?.addIceCandidate(candidate).catch(e => console.error("Error adding buffered candidate", e));
          });
          candidatesQueue.current = [];

        } catch (err) {
          console.error('Error setting remote description:', err);
        }
      }
    };

    const handleCandidate = async (payload: any) => {
      const candidate = payload.candidate?.candidate || payload.candidate;
      if (candidate) {
        if (pcRef.current && pcRef.current.remoteDescription) {
          pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(e => console.error("Error adding candidate", e));
        } else {
          console.log('Buffering candidate');
          candidatesQueue.current.push(candidate);
        }
      }
    };

    signaling.onReceiverJoined(handleReceiverJoined);
    signaling.onAnswer(handleAnswer);
    signaling.onCandidate(handleCandidate);

    return () => {
      signaling.removeListener('receiver-joined', handleReceiverJoined);
      signaling.removeListener('answer', handleAnswer);
      signaling.removeListener('candidate', handleCandidate);
    };
  }, [initializePeerConnection]);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(sessionId);
  };

  return (
    <div className="max-w-xl mx-auto space-y-8">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-bolt-400 to-bolt-600 mb-2">Send File</h1>
        <p className="text-slate-400">Securely send files directly to another device.</p>
      </div>

      <Card>
        {status === 'SELECT_FILE' && (
          <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-slate-600 rounded-lg hover:border-bolt-500 transition-colors bg-slate-800/50">
            <input 
              type="file" 
              id="fileInput" 
              className="hidden" 
              onChange={handleFileChange} 
            />
            <label htmlFor="fileInput" className="cursor-pointer flex flex-col items-center gap-4">
              <div className="w-16 h-16 bg-slate-700 rounded-full flex items-center justify-center text-bolt-500">
                <FileUp size={32} />
              </div>
              <div className="text-center">
                <p className="text-lg font-medium text-slate-200">Click to select a file</p>
                <p className="text-sm text-slate-500 mt-1">Any size, any format</p>
              </div>
            </label>
          </div>
        )}

        {status === 'READY_TO_CREATE' && file && (
          <div className="space-y-6">
            <div className="flex items-center gap-4 p-4 bg-slate-700/30 rounded-lg">
              <div className="w-12 h-12 bg-bolt-500/10 rounded-lg flex items-center justify-center text-bolt-500">
                <FileUp size={24} />
              </div>
              <div>
                <p className="font-medium text-white truncate max-w-[200px]">{file.name}</p>
                <p className="text-sm text-slate-400">{(file.size / (1024 * 1024)).toFixed(2)} MB</p>
              </div>
            </div>
            <Button fullWidth onClick={startSession}>Generate Share Link</Button>
            <button onClick={cleanup} className="w-full text-slate-400 text-sm hover:text-white transition-colors">Cancel</button>
          </div>
        )}

        {status === 'WAITING' && (
          <div className="space-y-6 text-center">
            <div className="flex flex-col items-center gap-4">
              <div className="animate-pulse-slow w-20 h-20 rounded-full bg-bolt-500/20 flex items-center justify-center">
                <RefreshCcw className="animate-spin text-bolt-500" size={32} />
              </div>
              <div>
                <p className="text-slate-300 mb-2">Share this Session ID with the receiver</p>
                <div className="flex items-center justify-center gap-2 bg-slate-900 p-3 rounded-lg border border-slate-700">
                  <span className="text-2xl font-mono font-bold text-bolt-400 tracking-wider">{sessionId}</span>
                  <button onClick={copyToClipboard} className="p-2 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-colors">
                    <Copy size={20} />
                  </button>
                </div>
              </div>
              <p className="text-sm text-slate-500">Waiting for receiver to join...</p>
            </div>
          </div>
        )}

        {(status === 'CONNECTING' || status === 'TRANSFERRING') && (
          <div className="space-y-6">
            <h3 className="text-center text-lg font-medium text-slate-200">
              {status === 'CONNECTING' ? 'Connecting to peer...' : 'Sending file...'}
            </h3>
            <ProgressBar progress={progress} label="Transfer Progress" />
            <div className="flex justify-center">
               {status === 'TRANSFERRING' && <RefreshCcw className="animate-spin text-bolt-500" />}
            </div>
          </div>
        )}

        {status === 'COMPLETED' && (
          <div className="text-center space-y-6">
            <div className="w-20 h-20 bg-green-500/10 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle className="text-green-500" size={40} />
            </div>
            <h2 className="text-2xl font-bold text-white">Transfer Complete!</h2>
            <Button onClick={cleanup} fullWidth>Send Another File</Button>
          </div>
        )}

        {status === 'ERROR' && (
          <div className="text-center space-y-6">
             <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center mx-auto">
              <AlertTriangle className="text-red-500" size={40} />
            </div>
            <h2 className="text-2xl font-bold text-white">Transfer Failed</h2>
            <p className="text-slate-400">Connection was lost or an error occurred.</p>
            <Button onClick={cleanup} variant="secondary" fullWidth>Try Again</Button>
          </div>
        )}
      </Card>
    </div>
  );
};