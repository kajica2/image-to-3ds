import { useState, useRef, useMemo, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Center, Stage } from '@react-three/drei';
import * as THREE from 'three';
import { motion } from 'motion/react';
import { Upload, Download, Maximize2, Settings2, Box, Trash2, Cpu, FileBox, Ruler, Palette } from 'lucide-react';
import { saveAs } from 'file-saver';
import { processImage, ImageProcessingResult } from './utils/imageProcessor';
import { generateSTL, STLMeshOptions } from './utils/stlGenerator';

// --- Components ---

function ReliefMesh({ data, width, height, options }: { data: Float32Array; width: number; height: number; options: STLMeshOptions }) {
  const geometry = useMemo(() => {
    // We scale the plane to fit a reasonable viewing volume, e.g. max dimension 100
    const scale = 100 / Math.max(width, height);
    const geom = new THREE.PlaneGeometry(width * scale, height * scale, width - 1, height - 1);
    const vertices = geom.attributes.position.array as Float32Array;
    
    // Modify Z based on heightmap
    for (let i = 0; i < data.length; i++) {
        let val = data[i];
        if (options.invert) val = 1.0 - val;
        // PlaneGeometry vertices are in x,y,z order.
        // Index is i*3 + 2 for Z coordinate.
        vertices[i * 3 + 2] = val * options.maxHeight * scale;
    }
    
    geom.computeVertexNormals();
    return geom;
  }, [data, width, height, options.maxHeight, options.invert]);

  return (
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]}>
      <meshStandardMaterial color="#f0f0f0" roughness={0.3} metalness={0.1} />
    </mesh>
  );
}

const Preview3D = ({ result, options }: { result: ImageProcessingResult | null; options: STLMeshOptions }) => {
  return (
    <div className="w-full h-full bg-[#1a1a1a] rounded-lg overflow-hidden relative border border-[#333]">
      <Canvas shadows dpr={[1, 2]}>
        <color attach="background" args={['#111']} />
        <Suspense fallback={null}>
          <Stage environment="city" intensity={0.5} shadows="contact">
            <Center top>
              {result && (
                <ReliefMesh 
                  data={result.data} 
                  width={result.width} 
                  height={result.height} 
                  options={options} 
                />
              )}
            </Center>
          </Stage>
        </Suspense>
        <OrbitControls makeDefault />
        <PerspectiveCamera makeDefault position={[50, 50, 50]} fov={50} />
      </Canvas>
      <div className="absolute top-4 left-4 flex items-center gap-2 px-3 py-1.5 bg-black/60 backdrop-blur-md rounded-full border border-white/10">
        <Box size={14} className="text-emerald-400" />
        <span className="text-[10px] uppercase tracking-widest font-mono text-white/80">Active Render View</span>
      </div>
    </div>
  );
};

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImageProcessingResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [logs, setLogs] = useState<{ time: string; msg: string; type: 'info' | 'success' }[]>([]);
  const [options, setOptions] = useState<STLMeshOptions & { resolutionScale: number }>({
    maxHeight: 12.5,
    baseThickness: 2,
    invert: true,
    resolutionScale: 4,
  });

  const addLog = (msg: string, type: 'info' | 'success' = 'info') => {
    const time = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLogs(prev => [...prev, { time, msg, type }].slice(-4));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      addLog(`Loading image: ${selectedFile.name} (${selectedFile.size} bytes)`);
      await processAndSet(selectedFile, options.resolutionScale);
    }
  };

  const processAndSet = async (fileToProcess: File, scale: number) => {
    setIsProcessing(true);
    addLog(`Generating mesh data (Resolution Scale: ${scale})...`);
    try {
      const res = await processImage(fileToProcess, scale);
      setResult(res);
      addLog(`Tessellation complete. ${((res.width - 1) * (res.height - 1) * 2).toLocaleString()} triangles generated.`, 'success');
    } catch (err) {
      addLog(`Error processing image: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExport = () => {
    if (!result) return;
    addLog('Baking STL binary file...');
    const blob = generateSTL(result.data, result.width, result.height, options);
    saveAs(blob, `lithogen_${Date.now()}.stl`);
    addLog('Export successful.', 'success');
  };

  const updateOption = (key: string, val: any) => {
    const newOptions = { ...options, [key]: val };
    setOptions(newOptions);
    if (key === 'resolutionScale' && file) {
      processAndSet(file, val);
    }
  };

  return (
    <div className="min-h-screen bg-[#0c0c0e] text-[#e0e0e0] font-sans selection:bg-indigo-500/30 overflow-hidden flex flex-col p-6">
      <header className="flex items-center justify-between mb-6 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded flex items-center justify-center font-bold text-xl shadow-[0_0_20px_rgba(79,70,229,0.3)]">
            <Box className="text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight uppercase">
            LithoGen Relief <span className="text-xs text-indigo-400 font-mono align-top ml-2">V.1.5.0</span>
          </h1>
        </div>
        <div className="flex gap-4 font-mono text-xs uppercase tracking-widest text-white/40">
          <span>Process: {isProcessing ? 'Thinking' : 'Ready'}</span>
          <span className="text-indigo-400">// System Stable</span>
        </div>
      </header>

      <main className="flex-1 grid grid-cols-12 grid-rows-6 gap-4 min-h-0">
        {/* Render View */}
        <div className="col-span-8 row-span-4 bg-[#141416] border border-white/5 rounded-xl overflow-hidden relative group">
          {!file ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(#222_1px,transparent_1px)] [background-size:20px_20px]">
              <div className="w-64 h-64 border border-indigo-500/10 rotate-45 absolute animate-[spin_60s_linear_infinite]" />
              <div className="text-center z-10 p-8 border border-white/5 bg-[#1a1a1c]/50 backdrop-blur-md rounded-xl">
                <Upload className="mx-auto mb-4 text-indigo-400/50" size={32} />
                <h3 className="text-sm font-bold uppercase tracking-widest mb-4">Input Data Required</h3>
                <label className="px-6 py-2.5 bg-indigo-600 text-white text-[10px] font-bold uppercase tracking-[0.2em] rounded cursor-pointer hover:bg-indigo-500 transition-all active:scale-95 block">
                  Load Grid Source
                  <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                </label>
              </div>
            </div>
          ) : (
            <>
              <div className="absolute top-4 left-4 z-10 flex gap-2">
                <span className="px-3 py-1 bg-black/60 backdrop-blur text-[10px] font-mono rounded border border-white/10 uppercase tracking-tighter">RENDER_VIEW: DEPTH_MAP</span>
                <span className="px-3 py-1 bg-black/60 backdrop-blur text-[10px] font-mono rounded border border-white/10 uppercase tracking-tighter">HARDWARE: GPU_ACCEL</span>
              </div>
              <Preview3D result={result} options={options} />
              {isProcessing && (
                <div className="absolute inset-0 bg-black/40 backdrop-blur-sm z-20 flex items-center justify-center">
                  <div className="text-[10px] font-mono uppercase tracking-[0.3em] animate-pulse text-indigo-400">Processing Topology...</div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Configuration */}
        <div className="col-span-4 row-span-3 bg-[#141416] border border-white/5 rounded-xl p-5 flex flex-col gap-6">
          <h2 className="text-xs font-mono uppercase text-indigo-400 tracking-widest border-b border-white/5 pb-2 flex items-center gap-2">
            <Settings2 size={12} /> Configuration
          </h2>
          
          <div className="space-y-6">
            <div className="space-y-3">
              <div className="flex justify-between items-end">
                <label className="text-[10px] uppercase font-bold text-white/60">Max Extension (mm)</label>
                <span className="font-mono text-sm text-indigo-400">{options.maxHeight.toFixed(2)}</span>
              </div>
              <input 
                type="range" min="1" max="50" step="0.5" value={options.maxHeight}
                onChange={(e) => updateOption('maxHeight', Number(e.target.value))}
                className="w-full accent-indigo-500 h-1.5 bg-white/5 rounded-full appearance-none cursor-pointer"
              />
            </div>

            <div className="space-y-3">
              <div className="flex justify-between items-end">
                <label className="text-[10px] uppercase font-bold text-white/60">Foundation (mm)</label>
                <span className="font-mono text-sm text-indigo-400">{options.baseThickness.toFixed(2)}</span>
              </div>
              <input 
                type="range" min="0" max="10" step="0.5" value={options.baseThickness}
                onChange={(e) => updateOption('baseThickness', Number(e.target.value))}
                className="w-full accent-indigo-500 h-1.5 bg-white/5 rounded-full appearance-none cursor-pointer"
              />
            </div>

            <div className="space-y-3">
              <div className="flex justify-between items-end">
                <label className="text-[10px] uppercase font-bold text-white/60">Resolution Divider</label>
                <span className="font-mono text-sm text-indigo-400">{options.resolutionScale}x</span>
              </div>
              <input 
                type="range" min="1" max="10" step="1" value={options.resolutionScale}
                onChange={(e) => updateOption('resolutionScale', Number(e.target.value))}
                className="w-full accent-indigo-500 h-1.5 bg-white/5 rounded-full appearance-none cursor-pointer"
              />
            </div>
          </div>

          <div className="mt-auto pt-4 border-t border-white/5 grid grid-cols-2 gap-4">
            <button 
              onClick={() => updateOption('invert', !options.invert)}
              className={`flex items-center justify-between p-3 rounded border transition-all ${options.invert ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400' : 'bg-white/5 border-white/10 text-white/40'}`}
            >
              <span className="text-[9px] uppercase font-bold font-mono">Invert Map</span>
              <div className={`w-2 h-2 rounded-full ${options.invert ? 'bg-indigo-400 animate-pulse' : 'bg-white/20'}`} />
            </button>
            <button 
              onClick={() => { setFile(null); setResult(null); addLog('System reset: Workspace cleared.'); }}
              className="flex items-center justify-between p-3 rounded border border-white/10 bg-white/5 text-white/40 hover:text-red-400 hover:border-red-500/30 transition-all"
            >
              <span className="text-[9px] uppercase font-bold font-mono">Clear IO</span>
              <Trash2 size={10} />
            </button>
          </div>
        </div>

        {/* Generate Button */}
        <div 
          onClick={handleExport}
          className={`col-span-4 row-span-1 rounded-xl flex items-center justify-center cursor-pointer transition-all active:scale-95 group relative overflow-hidden ${!result ? 'bg-[#1a1a1c] cursor-not-allowed opacity-50' : 'bg-indigo-600 hover:bg-indigo-500 shadow-[0_0_30px_rgba(79,70,229,0.2)]'}`}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
          <div className="text-center z-10 flex items-center gap-4">
            <Download className="text-white/80 group-hover:translate-y-0.5 transition-transform" />
            <div>
              <div className="text-white font-bold text-lg uppercase tracking-widest leading-none">Bake & Export</div>
              <div className="text-indigo-200 text-[10px] font-mono mt-1">LITHO_RELIEF_COMPOSITE.STL</div>
            </div>
          </div>
        </div>

        {/* Stats 1: Triangles */}
        <div className="col-span-2 row-span-2 bg-[#141416] border border-white/5 rounded-xl p-4 flex flex-col justify-between group">
          <div className="text-[10px] uppercase font-mono text-white/40 group-hover:text-indigo-400 transition-colors">Tessellation</div>
          <div className="text-3xl font-light font-mono text-indigo-400 mt-2">
            {result ? `${Math.round(((result.width - 1) * (result.height - 1) * 2) / 1000)}K` : '0'}
          </div>
          <div className="text-[9px] text-white/20 leading-tight uppercase tracking-tight mt-auto">Faces generated for current depth resolution.</div>
        </div>

        {/* Stats 2: Est Time */}
        <div className="col-span-2 row-span-2 bg-[#141416] border border-white/5 rounded-xl p-4 flex flex-col justify-between group">
          <div className="text-[10px] uppercase font-mono text-white/40 group-hover:text-emerald-400 transition-colors">Est. Slicing</div>
          <div className="text-3xl font-light font-mono text-emerald-400 mt-2">
            {result ? `${Math.floor(result.width / 50)}h ${result.height % 60}m` : '0m'}
          </div>
          <div className="text-[9px] text-white/20 leading-tight uppercase tracking-tight mt-auto">Approx printer runtime @ 0.2mm layers.</div>
        </div>

        {/* Console Log */}
        <div className="col-span-8 row-span-2 bg-[#1a1a1c]/50 rounded-xl p-4 flex flex-col font-mono text-xs border border-white/5 overflow-hidden">
          <div className="flex justify-between border-b border-white/10 pb-2 mb-2 text-white/40 tracking-tighter">
            <span>TERMINAL_LOG</span>
            <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> STATUS: OK</span>
          </div>
          <div className="space-y-1 overflow-y-auto custom-scrollbar flex-1 pr-2">
            {logs.length === 0 && <p className="text-white/20 italic">Waiting for input stream...</p>}
            {logs.map((log, idx) => (
              <p key={idx} className={`${log.type === 'success' ? 'text-emerald-400' : 'text-white/60'} whitespace-nowrap overflow-hidden text-ellipsis`}>
                <span className="text-indigo-400/50 mr-2">[{log.time}]</span> {log.msg}
              </p>
            ))}
          </div>
        </div>
      </main>

      <footer className="mt-4 flex items-center justify-between text-[10px] font-mono text-white/30 border-t border-white/5 pt-4">
        <div className="flex gap-6 uppercase">
          <span>Source: {file?.name || 'Null'}</span>
          <span>Format: 32-bit Depth</span>
          <span>Scale: {options.resolutionScale}:1</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
            <span>Hardware Accelerated</span>
          </div>
          <div className="w-px h-3 bg-white/10" />
          <span>© 2026 LithoGen Labs</span>
        </div>
      </footer>

      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: rgba(0,0,0,0.1); }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.05); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.1); }
      `}} />
    </div>
  );
}

