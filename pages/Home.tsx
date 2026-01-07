import React from 'react';
import { Button } from '../components/Button';
import { Send, Download, Zap } from 'lucide-react';

interface HomeProps {
  onModeSelect: (mode: 'send' | 'receive') => void;
}

export const Home: React.FC<HomeProps> = ({ onModeSelect }) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] text-center space-y-12">
      <div className="space-y-4">
        <div className="inline-flex items-center justify-center p-3 bg-bolt-500/10 rounded-2xl mb-4">
          <Zap size={48} className="text-bolt-500" />
        </div>
        <h1 className="text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-bolt-400 to-bolt-600">
          BoltShare
        </h1>
        <p className="text-xl text-slate-400 max-w-lg mx-auto">
          Lightning fast peer-to-peer file sharing. No size limits. No cloud storage. Secure by design.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6 w-full max-w-2xl">
        <button 
          onClick={() => onModeSelect('send')}
          className="group relative overflow-hidden bg-slate-800 hover:bg-slate-800/80 border border-slate-700 p-8 rounded-2xl transition-all duration-300 hover:shadow-2xl hover:shadow-bolt-500/10 hover:border-bolt-500/50 text-left"
        >
          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <Send size={100} />
          </div>
          <div className="w-12 h-12 bg-bolt-500 rounded-lg flex items-center justify-center text-white mb-4 shadow-lg shadow-bolt-500/30">
            <Send size={24} />
          </div>
          <h3 className="text-2xl font-bold text-white mb-2">Send</h3>
          <p className="text-slate-400">Generate a secure link to share files with anyone, anywhere.</p>
        </button>

        <button 
          onClick={() => onModeSelect('receive')}
          className="group relative overflow-hidden bg-slate-800 hover:bg-slate-800/80 border border-slate-700 p-8 rounded-2xl transition-all duration-300 hover:shadow-2xl hover:shadow-cyan-500/10 hover:border-cyan-500/50 text-left"
        >
          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <Download size={100} />
          </div>
          <div className="w-12 h-12 bg-cyan-600 rounded-lg flex items-center justify-center text-white mb-4 shadow-lg shadow-cyan-600/30">
            <Download size={24} />
          </div>
          <h3 className="text-2xl font-bold text-white mb-2">Receive</h3>
          <p className="text-slate-400">Enter a Session ID to start downloading files directly.</p>
        </button>
      </div>
    </div>
  );
};