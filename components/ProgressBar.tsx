import React from 'react';

interface ProgressBarProps {
  progress: number; // 0 to 100
  label?: string;
  sublabel?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({ progress, label, sublabel }) => {
  return (
    <div className="w-full">
      <div className="flex justify-between mb-1">
        {label && <span className="text-sm font-medium text-bolt-500">{label}</span>}
        <span className="text-sm font-medium text-bolt-500">{Math.round(progress)}%</span>
      </div>
      <div className="w-full bg-slate-700 rounded-full h-2.5 overflow-hidden">
        <div 
          className="bg-bolt-500 h-2.5 rounded-full transition-all duration-300 ease-out" 
          style={{ width: `${progress}%` }}
        ></div>
      </div>
      {sublabel && <p className="text-xs text-slate-400 mt-2 text-right">{sublabel}</p>}
    </div>
  );
};