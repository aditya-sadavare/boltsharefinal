import React, { useState } from 'react';
import { Home } from './pages/Home';
import { Sender } from './pages/Sender';
import { Receiver } from './pages/Receiver';
import { Zap, ArrowLeft } from 'lucide-react';

function App() {
  const [mode, setMode] = useState<'home' | 'send' | 'receive'>('home');

  const handleModeSelect = (selectedMode: 'send' | 'receive') => {
    setMode(selectedMode);
  };

  const goHome = () => {
    // Note: In a real app, you might want to confirm if a transfer is active
    if (window.confirm("Are you sure? Any active connection will be lost.")) {
      setMode('home');
      window.location.reload(); // Simple way to reset all signaling/WebRTC state
    }
  };

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-100 font-sans selection:bg-bolt-500/30">
      {/* Navbar */}
      <nav className="border-b border-slate-800 bg-[#0f172a]/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => mode !== 'home' && goHome()}>
            <Zap className="text-bolt-500" size={24} />
            <span className="font-bold text-xl tracking-tight">BoltShare</span>
          </div>
          {mode !== 'home' && (
            <button 
              onClick={goHome} 
              className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
            >
              <ArrowLeft size={16} />
              <span>Back to Home</span>
            </button>
          )}
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {mode === 'home' && <Home onModeSelect={handleModeSelect} />}
        {mode === 'send' && <Sender />}
        {mode === 'receive' && <Receiver />}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 mt-auto py-8 text-center text-slate-500 text-sm">
        <p>&copy; {new Date().getFullYear()} BoltShare. P2P encrypted file transfer.</p>
      </footer>
    </div>
  );
}

export default App;