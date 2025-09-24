import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

function useAnalysis(projectDir) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const load = async (dir) => {
    setLoading(true); setError(null);
    try {
      const url = dir ? `http://localhost:4000/analyze?projectDir=${encodeURIComponent(dir)}` : 'http://localhost:4000/analyze';
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to fetch analysis');
      const json = await res.json();
      setData(json);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(projectDir); }, [projectDir]);
  return { data, loading, error, reload: load };
}

function Diagram({ data, onOpenFile }) {
  const svgRef = useRef(null);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !data) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const padding = 20, boxW = 260, boxH = 70, gap = 18;
    const cols = Math.max(1, Math.floor((svg.clientWidth - padding*2) / (boxW + gap)));
    data.summary.forEach((f, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = padding + col * (boxW + gap);
      const y = padding + row * (boxH + gap);
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('transform', `translate(${x},${y})`);
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('width', boxW);
      rect.setAttribute('height', boxH);
      rect.setAttribute('rx', 8); rect.setAttribute('ry', 8);
      rect.setAttribute('fill', '#e8f5e9'); rect.setAttribute('stroke', '#2e7d32');
      g.appendChild(rect);
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      title.setAttribute('x', 8); title.setAttribute('y', 18);
      title.textContent = f.file; g.appendChild(title);
      const stats = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      stats.setAttribute('x', 8); stats.setAttribute('y', 38);
      stats.textContent = `classes: ${f.classes.length}  functions: ${f.functions.length}`;
      g.appendChild(stats);
      g.addEventListener('click', () => onOpenFile(f.file));
      svg.appendChild(g);
    });
    const rows = Math.ceil(data.summary.length / cols);
    const height = padding*2 + rows * (boxH + gap);
    svg.setAttribute('height', height);
  }, [data, onOpenFile]);
  return <svg ref={svgRef} style={{ width: '100%', height: '100%', background: '#fafafa' }} />;
}

function ControlFlow({ file, graph, onSelect, selected }) {
  const svgRef = useRef(null);
  const reachable = useMemo(() => {
    if (!graph || !selected) return new Set();
    const adj = new Map();
    graph.links?.forEach(l => { if (!adj.has(l.source)) adj.set(l.source, []); adj.get(l.source).push(l.target); });
    const seen = new Set(); const stack = [selected];
    while (stack.length) { const n = stack.pop(); if (seen.has(n)) continue; seen.add(n); (adj.get(n)||[]).forEach(m=>{ if(!seen.has(m)) stack.push(m); }); }
    return seen;
  }, [graph, selected]);
  useEffect(() => {
    const svg = svgRef.current; if (!svg || !graph) return; while (svg.firstChild) svg.removeChild(svg.firstChild);
    const width = svg.clientWidth || 800, height = svg.clientHeight || 400;
    const nodes = graph.nodes || []; const links = graph.links || [];
    const R = Math.min(width, height) / 2 - 40; const cx = width/2, cy = height/2;
    const pos = new Map(); nodes.forEach((n,i)=>{ const a=2*Math.PI*i/Math.max(1,nodes.length); pos.set(n.id,{x:cx+R*Math.cos(a), y:cy+R*Math.sin(a)}); });
    links.forEach(l=>{ const s=pos.get(l.source), t=pos.get(l.target); if(!s||!t) return; const line=document.createElementNS('http://www.w3.org/2000/svg','line'); line.setAttribute('x1',s.x); line.setAttribute('y1',s.y); line.setAttribute('x2',t.x); line.setAttribute('y2',t.y); const active=selected&&(l.source===selected||reachable.has(l.source)); line.setAttribute('stroke', active?'#1e88e5':'#bbb'); line.setAttribute('stroke-width', active?'2':'1'); svg.appendChild(line); const dx=t.x-s.x, dy=t.y-s.y, len=Math.hypot(dx,dy)||1, ux=dx/len, uy=dy/len, aw=4; const ax=t.x-ux*10, ay=t.y-uy*10; const p1x=ax+(-uy)*aw, p1y=ay+ux*aw, p2x=ax-(-uy)*aw, p2y=ay-ux*aw; const arrow=document.createElementNS('http://www.w3.org/2000/svg','polygon'); arrow.setAttribute('points', `${t.x},${t.y} ${p1x},${p1y} ${p2x},${p2y}`); arrow.setAttribute('fill', active?'#1e88e5':'#bbb'); svg.appendChild(arrow); });
    nodes.forEach(n=>{ const p=pos.get(n.id); const g=document.createElementNS('http://www.w3.org/2000/svg','g'); const isSel=n.id===selected; const isReach=selected&&reachable.has(n.id); const c=document.createElementNS('http://www.w3.org/2000/svg','circle'); c.setAttribute('cx',p.x); c.setAttribute('cy',p.y); c.setAttribute('r', isSel?16:12); c.setAttribute('fill', isSel?'#1565c0':isReach?'#64b5f6':'#e3f2fd'); c.setAttribute('stroke','#0d47a1'); c.style.cursor='pointer'; c.addEventListener('click',()=>onSelect(n.id)); g.appendChild(c); const label=document.createElementNS('http://www.w3.org/2000/svg','text'); label.setAttribute('x',p.x+18); label.setAttribute('y',p.y+4); label.textContent=n.id; label.style.fontSize='12px'; g.appendChild(label); svg.appendChild(g); });
  }, [graph, selected, reachable, onSelect]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ borderBottom: '1px solid #ddd', padding: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
        <div><b>Control Flow</b> {file ? `— ${file}` : ''}</div>
        {selected && <div style={{ fontSize: 12, color: '#555' }}>Starting from: {selected}</div>}
      </div>
      <svg ref={svgRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}

function DepDiagram({ graph }) {
  const svgRef = useRef(null);
  useEffect(()=>{
    const svg = svgRef.current; if(!svg||!graph) return; while(svg.firstChild) svg.removeChild(svg.firstChild);
    const width = svg.clientWidth||800, height=svg.clientHeight||400;
    const nodes = graph.nodes||[], links=graph.links||[];
    const cx = width/2, cy = height/2, R = Math.min(width,height)/2-40;
    const pos = new Map(); nodes.forEach((n,i)=>{ const a=2*Math.PI*i/Math.max(1,nodes.length); pos.set(n.id,{x:cx+R*Math.cos(a), y:cy+R*Math.sin(a)}); });
    links.forEach(l=>{ const s=pos.get(l.source), t=pos.get(l.target); if(!s||!t) return; const line=document.createElementNS('http://www.w3.org/2000/svg','line'); line.setAttribute('x1',s.x); line.setAttribute('y1',s.y); line.setAttribute('x2',t.x); line.setAttribute('y2',t.y); line.setAttribute('stroke','#bbb'); svg.appendChild(line); });
    nodes.forEach(n=>{ const p=pos.get(n.id); const rect=document.createElementNS('http://www.w3.org/2000/svg','rect'); rect.setAttribute('x',p.x-60); rect.setAttribute('y',p.y-14); rect.setAttribute('width',120); rect.setAttribute('height',28); rect.setAttribute('rx',6); rect.setAttribute('ry',6); rect.setAttribute('fill','#fffde7'); rect.setAttribute('stroke','#f9a825'); svg.appendChild(rect); const t=document.createElementNS('http://www.w3.org/2000/svg','text'); t.setAttribute('x',p.x-56); t.setAttribute('y',p.y+4); t.textContent=n.id; t.style.fontSize='11px'; svg.appendChild(t); });
  },[graph]);
  return <svg ref={svgRef} style={{ width: '100%', height: '100%' }} />;
}

function App() {
  const [projectDir, setProjectDir] = useState('');
  const { data, loading, error, reload } = useAnalysis(projectDir);
  const [code, setCode] = useState('');
  const [selectedFile, setSelectedFile] = useState('');
  const [graph, setGraph] = useState(null);
  const [startMethod, setStartMethod] = useState('');
  const [clones, setClones] = useState(null);
  const [smells, setSmells] = useState(null);
  const [deps, setDeps] = useState(null);
  const [plan, setPlan] = useState(null);

  const openFile = async (file) => {
    setSelectedFile(file);
    setCode('Loading...');
    setGraph(null); setStartMethod('');
    try {
      const params = new URLSearchParams({ file });
      const res = await fetch(`http://localhost:4000/file?${params.toString()}`);
      const json = await res.json();
      setCode(json.content || JSON.stringify(json, null, 2));
      const cgRes = await fetch(`http://localhost:4000/callgraph?${params.toString()}`);
      const cg = await cgRes.json();
      setGraph(cg);
      if (cg.nodes && cg.nodes.length) setStartMethod(cg.nodes[0].id);
    } catch (e) { setCode('Failed to load file'); }
  };

  const loadClones = async () => {
    const url = projectDir ? `http://localhost:4000/clones?projectDir=${encodeURIComponent(projectDir)}` : 'http://localhost:4000/clones';
    const res = await fetch(url); const json = await res.json(); setClones(json.clones || []);
  };
  const loadSmells = async () => {
    const url = projectDir ? `http://localhost:4000/smells?projectDir=${encodeURIComponent(projectDir)}` : 'http://localhost:4000/smells';
    const res = await fetch(url); const json = await res.json(); setSmells(json.smells || []);
  };
  const loadDeps = async () => {
    const url = projectDir ? `http://localhost:4000/deps?projectDir=${encodeURIComponent(projectDir)}` : 'http://localhost:4000/deps';
    const res = await fetch(url); const json = await res.json(); setDeps(json);
  };
  const loadPlan = async () => {
    const url = projectDir ? `http://localhost:4000/refactor/plan?projectDir=${encodeURIComponent(projectDir)}` : 'http://localhost:4000/refactor/plan';
    const res = await fetch(url); const json = await res.json(); setPlan(json);
  };
  const exportReport = async () => {
    const url = projectDir ? `http://localhost:4000/report?projectDir=${encodeURIComponent(projectDir)}` : 'http://localhost:4000/report';
    const res = await fetch(url); const blob = await res.blob();
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'analysis-report.json'; a.click();
  };

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <div style={{ width: 460, borderRight: '1px solid #ddd', padding: 12, overflow: 'auto' }}>
        <h2>Architecture</h2>
        <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <input style={{ flex: 1 }} placeholder="Project directory (optional)" value={projectDir} onChange={e => setProjectDir(e.target.value)} />
          <button onClick={() => reload(projectDir || undefined)}>Analyze</button>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <button onClick={loadClones}>Find Clones</button>
          <button onClick={loadSmells}>Detect Smells</button>
          <button onClick={loadDeps}>Dependency Graph</button>
          <button onClick={loadPlan}>Refactor Plan</button>
          <button onClick={exportReport}>Export Report</button>
        </div>
        {loading && <div>Analyzing...</div>}
        {error && <div style={{ color: 'red' }}>{error}</div>}
        {data && (
          <div>
            <div style={{ marginBottom: 8 }}>
              <div>Project: {data.projectDir}</div>
              <div>Files: {data.summary.length}</div>
              <div>Classes: {data.summary.reduce((a,f)=>a+f.classes.length,0)}</div>
              <div>Functions: {data.summary.reduce((a,f)=>a+f.functions.length,0)}</div>
            </div>
            <div style={{ fontSize: 12, color: '#555' }}>Click a file in the diagram to view code and control flow. Click a method node to re-root the flow.</div>
          </div>
        )}
        <div style={{ marginTop: 12 }}>
          <h3>Drill-down</h3>
          <div style={{ background: '#111', color: '#eee', padding: 8, whiteSpace: 'pre-wrap', height: 220, overflow: 'auto' }}>{code || 'Select a file'}</div>
        </div>
        {clones && (
          <div style={{ marginTop: 12 }}>
            <h3>Clones ({clones.length})</h3>
            <ul style={{ maxHeight: 140, overflow: 'auto' }}>
              {clones.map((c, idx) => (
                <li key={idx} style={{ fontSize: 12 }}>
                  {c.a.file}:{c.a.function} ⟷ {c.b.file}:{c.b.function} — sim {c.similarity}
                </li>
              ))}
            </ul>
          </div>
        )}
        {smells && (
          <div style={{ marginTop: 12 }}>
            <h3>Smells ({smells.length})</h3>
            <ul style={{ maxHeight: 140, overflow: 'auto' }}>
              {smells.map((s, idx) => (
                <li key={idx} style={{ fontSize: 12 }}>
                  [{s.type}] {s.file}:{s.name} — {s.message}
                </li>
              ))}
            </ul>
          </div>
        )}
        {plan && (
          <div style={{ marginTop: 12 }}>
            <h3>Refactor Plan</h3>
            <div style={{ fontSize: 12, marginBottom: 6 }}>Hotspots:</div>
            <ul style={{ fontSize: 12 }}>
              {plan.hotspots?.map((h, i) => <li key={i}>{h.file} — degree {h.degree}</li>)}
            </ul>
            <div style={{ fontSize: 12, marginTop: 8 }}>LLM Prompt:</div>
            <textarea value={plan.llmPrompt || ''} readOnly style={{ width: '100%', height: 120 }} />
            <button onClick={()=>{ navigator.clipboard.writeText(plan.llmPrompt||''); }}>Copy Prompt</button>
          </div>
        )}
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ borderBottom: '1px solid #ddd', padding: 8 }}>Diagram</div>
        <div style={{ flex: 1, minHeight: 220 }}>
          {deps ? <DepDiagram graph={deps} /> : (data && <Diagram data={data} onOpenFile={openFile} />)}
        </div>
        <div style={{ height: 320, borderTop: '1px solid #ddd' }}>
          {graph && <ControlFlow file={selectedFile} graph={graph} selected={startMethod} onSelect={setStartMethod} />}
        </div>
      </div>
    </div>
  );
}

const root = createRoot(document.getElementById('root'));
root.render(<App />);
