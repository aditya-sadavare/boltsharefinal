import React, { useState, useEffect, useRef } from 'react';
import { signaling } from '../services/signaling';
import { ICE_SERVERS, CHUNK_SIZE } from '../constants';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { Card } from '../components/Card';
import { ProgressBar } from '../components/ProgressBar';
import { Download, CheckCircle, AlertTriangle, RefreshCcw } from 'lucide-react';
import { FileMetadata, DCMessage } from '../types';

export const Receiver: React.FC = () => {
  const [sessionId, setSessionId] = useState('');
  const [status, setStatus] = useState<'IDLE' | 'JOINING' | 'WAITING' | 'TRANSFERRING' | 'COMPLETED' | 'ERROR'>('IDLE');
  const [progress, setProgress] = useState(0);
  const [metadata, setMetadata] = useState<FileMetadata | null>(null);
  
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const senderIdRef = useRef<string | null>(null);
  const fileBufferRef = useRef<ArrayBuffer[]>([]);
  const receivedSizeRef = useRef(0);
  const candidatesQueue = useRef<RTCIceCandidate[]>([]);
  
  // Ref for metadata to avoid stale closures in DC callbacks
  const metadataRef = useRef<FileMetadata | null>(null);

  const cleanup = () => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    setSessionId('');
    setStatus('IDLE');
    setProgress(0);
    setMetadata(null);
    metadataRef.current = null;
    senderIdRef.current = null;
    fileBufferRef.current = [];
    receivedSizeRef.current = 0;
    candidatesQueue.current = [];
  };

  const joinSession = () => {
    if (!sessionId) return;
    setStatus('JOINING');
    signaling.joinSession(sessionId);
  };

  const initializePeerConnection = () => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;

    pc.onicecandidate = (event) => {
      if (event.candidate && senderIdRef.current) {
        signaling.sendCandidate(senderIdRef.current, event.candidate);
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        setStatus('ERROR');
      }
    };

    pc.ondatachannel = (event) => {
      console.log('Received DataChannel');
      setupDataChannel(event.channel);
    };

    return pc;
  };

  const setupDataChannel = (dc: RTCDataChannel) => {
    dc.binaryType = 'arraybuffer'; // CRITICAL: Receive as ArrayBuffer, not Blob
    
    dc.onopen = () => {
      console.log('DataChannel OPEN');
    };

    dc.onmessage = async (event) => {
      const data = event.data;

      // Check if data is string (metadata/control) or binary (file chunk)
      if (typeof data === 'string') {
        try {
          const msg = JSON.parse(data) as DCMessage;
          
          if (msg.type === 'metadata') {
            console.log('Received metadata:', msg.metadata);
            setMetadata(msg.metadata);
            metadataRef.current = msg.metadata; // Sync ref
            setStatus('TRANSFERRING');
            // Request first chunk
            dc.send(JSON.stringify({ type: 'request-chunk', offset: 0 }));
          } else if (msg.type === 'complete') {
            console.log('Transfer complete');
            saveFile();
            setStatus('COMPLETED');
            setProgress(100);
          }
        } catch (e) {
          console.error('Error parsing DC message', e);
        }
      } else {
        // Binary Chunk - ArrayBuffer
        const chunk = data as ArrayBuffer;
        fileBufferRef.current.push(chunk);
        receivedSizeRef.current += chunk.byteLength;

        // Use ref here to ensure we have the metadata
        if (metadataRef.current) {
          const totalSize = metadataRef.current.size;
          const percent = Math.min(100, (receivedSizeRef.current / totalSize) * 100);
          setProgress(percent);
          
          // Request next chunk
          dc.send(JSON.stringify({ type: 'request-chunk', offset: receivedSizeRef.current }));
        } else {
            console.warn("Received chunk but metadata is missing in ref");
        }
      }
    };
  };

  const saveFile = () => {
    if (!metadataRef.current) return;
    const blob = new Blob(fileBufferRef.current, { type: metadataRef.current.type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = metadataRef.current.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // --- Signaling Handlers ---

  useEffect(() => {
    const handleOffer = async (payload: any) => {
      console.log('Received Offer Payload:', payload);
      
      const senderId = payload.senderId || payload.offer?.senderId || payload.from;
      if (senderId) {
        senderIdRef.current = senderId;
      } else {
        console.warn("Sender ID missing from offer payload.");
      }

      const sdp = payload.offer?.offer || payload.offer || payload;

      const pc = initializePeerConnection();
      
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        
        candidatesQueue.current.forEach(c => {
          pc.addIceCandidate(c).catch(e => console.error("Error adding queued candidate", e));
        });
        candidatesQueue.current = [];

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        if (senderIdRef.current) {
          signaling.sendAnswer(senderIdRef.current, answer);
        }
      } catch (err) {
        console.error('Error handling offer:', err);
        setStatus('ERROR');
      }
    };

    const handleCandidate = async (payload: any) => {
      const candidate = payload.candidate?.candidate || payload.candidate;
      if (candidate) {
        if (pcRef.current && pcRef.current.remoteDescription) {
          pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(e => console.error("Error adding candidate", e));
        } else {
          candidatesQueue.current.push(candidate);
        }
      }
    };

    signaling.onOffer(handleOffer);
    signaling.onCandidate(handleCandidate);

    return () => {
      signaling.removeListener('offer', handleOffer);
      signaling.removeListener('candidate', handleCandidate);
    };
  }, []);

  return (
    <div className="max-w-xl mx-auto space-y-8">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-bolt-400 to-bolt-600 mb-2">Receive File</h1>
        <p className="text-slate-400">Enter the Session ID to start downloading.</p>
      </div>

      <Card>
        {status === 'IDLE' && (
          <div className="space-y-6">
            <Input 
              label="Session ID" 
              placeholder="e.g. X9J2KL" 
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value.toUpperCase())}
            />
            <Button fullWidth onClick={joinSession} disabled={!sessionId || sessionId.length < 3}>
              Join Session
            </Button>
          </div>
        )}

        {status === 'JOINING' && (
          <div className="text-center py-8">
            <RefreshCcw className="animate-spin mx-auto text-bolt-500 mb-4" size={32} />
            <p className="text-slate-300">Connecting to session...</p>
          </div>
        )}

        {status === 'TRANSFERRING' && metadata && (
          <div className="space-y-6">
             <div className="flex items-center gap-4 p-4 bg-slate-700/30 rounded-lg">
              <div className="w-12 h-12 bg-bolt-500/10 rounded-lg flex items-center justify-center text-bolt-500">
                <Download size={24} />
              </div>
              <div>
                <p className="font-medium text-white truncate max-w-[200px]">{metadata.name}</p>
                <p className="text-sm text-slate-400">{(metadata.size / (1024 * 1024)).toFixed(2)} MB</p>
              </div>
            </div>
            <ProgressBar progress={progress} label="Downloading..." />
          </div>
        )}

        {status === 'COMPLETED' && (
          <div className="text-center space-y-6">
            <div className="w-20 h-20 bg-green-500/10 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle className="text-green-500" size={40} />
            </div>
            <h2 className="text-2xl font-bold text-white">Download Complete!</h2>
            <p className="text-slate-400">The file has been saved to your device.</p>
            <Button onClick={cleanup} fullWidth>Receive Another</Button>
          </div>
        )}

        {status === 'ERROR' && (
           <div className="text-center space-y-6">
             <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center mx-auto">
              <AlertTriangle className="text-red-500" size={40} />
            </div>
            <h2 className="text-2xl font-bold text-white">Connection Failed</h2>
            <p className="text-slate-400">Could not connect to the sender.</p>
            <Button onClick={cleanup} variant="secondary" fullWidth>Try Again</Button>
          </div>
        )}
      </Card>
    </div>
  );
};