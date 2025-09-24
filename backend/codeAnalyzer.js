const fs = require('fs-extra');
const path = require('path');

async function getPythonFiles(dir) {
  let results = [];
  const list = await fs.readdir(dir);
  for (const file of list) {
    const filePath = path.join(dir, file);
    const stat = await fs.stat(filePath);
    if (stat && stat.isDirectory()) {
      results = results.concat(await getPythonFiles(filePath));
    } else if (file.endsWith('.py')) {
      results.push(filePath);
    }
  }
  return results;
}

function extractFactsFromPython(code) {
  const classRegex = /^class\s+(\w+)/gm;
  const funcRegex = /^def\s+(\w+)\s*\(/gm;
  let classes = [], functions = [];
  let match;
  while ((match = classRegex.exec(code))) {
    classes.push(match[1]);
  }
  while ((match = funcRegex.exec(code))) {
    functions.push(match[1]);
  }
  return { classes, functions };
}

function extractDetailedPython(code) {
  const lines = code.split(/\r?\n/);
  const classes = [];
  const functions = [];

  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^class\s+(\w+)/);
    if (m) {
      const name = m[1];
      const start = i;
      let end = lines.length - 1;
      for (let j = i + 1; j < lines.length; j++) {
        if (/^(class|def)\s+\w+/.test(lines[j])) { end = j - 1; break; }
      }
      let methodCount = 0;
      for (let j = i + 1; j <= end; j++) {
        if (/^\s+def\s+\w+\s*\(/.test(lines[j])) methodCount++;
      }
      classes.push({ name, start, end, methods: methodCount });
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^def\s+(\w+)\s*\(([^)]*)\):\s*$/);
    if (m) {
      const name = m[1];
      const params = m[2].split(',').map(s => s.trim()).filter(Boolean);
      const indentMatch = lines[i + 1] ? lines[i + 1].match(/^(\s+)/) : null;
      const baseIndent = indentMatch ? indentMatch[1] : '    ';
      let bodyLines = [];
      for (let j = i + 1; j < lines.length; j++) {
        const line = lines[j];
        if (line.trim() === '') { bodyLines.push(line); continue; }
        if (!line.startsWith(baseIndent)) break;
        bodyLines.push(line);
      }
      const body = bodyLines.join('\n');
      const depth = bodyLines.reduce((max, ln) => {
        const m2 = ln.match(/^(\s*)/);
        const spaces = m2 ? m2[1].length : 0;
        const level = Math.floor(spaces / 4);
        return Math.max(max, level);
      }, 0);
      functions.push({ name, params, start: i, end: i + bodyLines.length, body, maxIndentLevel: depth });
    }
  }
  return { classes, functions };
}

function shingleTokens(text, k = 5) {
  const tokens = (text.match(/[A-Za-z_][A-Za-z0-9_]*|\S/g) || []).map(t => t.toLowerCase());
  const shingles = [];
  for (let i = 0; i <= tokens.length - k; i++) {
    shingles.push(tokens.slice(i, i + k).join(' '));
  }
  return new Set(shingles);
}

function jaccard(a, b) {
  const inter = new Set([...a].filter(x => b.has(x)));
  const union = new Set([...a, ...b]);
  return union.size === 0 ? 0 : inter.size / union.size;
}

async function analyzePythonProject(rootDir) {
  const files = await getPythonFiles(rootDir);
  const summary = [];
  for (const file of files) {
    const code = await fs.readFile(file, 'utf-8');
    const facts = extractFactsFromPython(code);
    summary.push({
      file: path.relative(rootDir, file),
      ...facts
    });
  }
  return summary;
}

async function buildFileCallGraph(rootDir, relativeFile) {
  const absFile = path.resolve(rootDir, relativeFile);
  const code = await fs.readFile(absFile, 'utf-8');
  const funcDefRegex = /^def\s+(\w+)\s*\([^)]*\):/gm;
  const lines = code.split(/\r?\n/);
  const functionNames = [];
  let m;
  while ((m = funcDefRegex.exec(code))) functionNames.push(m[1]);
  const nodes = functionNames.map(name => ({ id: name }));
  const links = [];
  const funcBodies = {};
  for (let i = 0; i < lines.length; i++) {
    const defMatch = lines[i].match(/^def\s+(\w+)\s*\([^)]*\):\s*$/);
    if (defMatch) {
      const name = defMatch[1];
      const indentMatch = lines[i + 1] ? lines[i + 1].match(/^(\s+)/) : null;
      const baseIndent = indentMatch ? indentMatch[1] : '    ';
      let body = '';
      for (let j = i + 1; j < lines.length; j++) {
        const line = lines[j];
        if (line.trim() === '') { body += line + '\n'; continue; }
        if (!line.startsWith(baseIndent)) break;
        body += line + '\n';
      }
      funcBodies[name] = body;
    }
  }
  const callTokenRegex = /(\b[\w_]+)\s*\(/g;
  for (const [name, body] of Object.entries(funcBodies)) {
    let cm; const seen = new Set();
    while ((cm = callTokenRegex.exec(body))) {
      const callee = cm[1];
      if (['print','len','range','int','str','float'].includes(callee)) continue;
      if (functionNames.includes(callee) && callee !== name && !seen.has(callee)) {
        links.push({ source: name, target: callee }); seen.add(callee);
      }
    }
  }
  return { nodes, links };
}

async function detectClones(rootDir, similarityThreshold = 0.85) {
  const files = await getPythonFiles(rootDir);
  const functions = [];
  for (const file of files) {
    const code = await fs.readFile(file, 'utf-8');
    const detail = extractDetailedPython(code);
    for (const fn of detail.functions) {
      if (!fn.body || fn.body.trim().length < 20) continue;
      functions.push({
        file: path.relative(rootDir, file),
        name: fn.name,
        body: fn.body,
        shingles: shingleTokens(fn.body, 6)
      });
    }
  }
  const clones = [];
  for (let i = 0; i < functions.length; i++) {
    for (let j = i + 1; j < functions.length; j++) {
      const a = functions[i], b = functions[j];
      const score = jaccard(a.shingles, b.shingles);
      if (score >= similarityThreshold) {
        clones.push({
          a: { file: a.file, function: a.name },
          b: { file: b.file, function: b.name },
          similarity: Number(score.toFixed(3))
        });
      }
    }
  }
  clones.sort((x, y) => y.similarity - x.similarity);
  return clones;
}

async function detectSmells(rootDir) {
  const files = await getPythonFiles(rootDir);
  const issues = [];
  for (const file of files) {
    const code = await fs.readFile(file, 'utf-8');
    const detail = extractDetailedPython(code);
    for (const fn of detail.functions) {
      const length = fn.end - fn.start + 1;
      if (length >= 60) issues.push({ type: 'LongFunction', file: path.relative(rootDir, file), name: fn.name, lines: length, message: `Function ${fn.name} is ${length} lines (>=60).` });
      if (fn.params.length >= 6) issues.push({ type: 'LongParameterList', file: path.relative(rootDir, file), name: fn.name, params: fn.params.length, message: `Function ${fn.name} has ${fn.params.length} parameters (>=6).` });
      if (fn.maxIndentLevel >= 6) issues.push({ type: 'DeepNesting', file: path.relative(rootDir, file), name: fn.name, depth: fn.maxIndentLevel, message: `Function ${fn.name} has deep nesting level ${fn.maxIndentLevel} (>=6).` });
    }
    for (const cls of detail.classes) {
      if (cls.methods >= 25) issues.push({ type: 'LargeClass', file: path.relative(rootDir, file), name: cls.name, methods: cls.methods, message: `Class ${cls.name} has ${cls.methods} methods (>=25).` });
    }
  }
  return issues;
}

async function analyzeDependencies(rootDir) {
  const files = await getPythonFiles(rootDir);
  const nodes = [];
  const links = [];
  const fileToModule = new Map();
  for (const file of files) {
    const rel = path.relative(rootDir, file);
    const mod = rel.replace(/\\/g, '/').replace(/\.py$/, '').replace(/\//g, '.');
    fileToModule.set(rel, mod);
    nodes.push({ id: rel, module: mod, package: path.dirname(rel).replace(/\\/g, '/') });
  }
  for (const file of files) {
    const rel = path.relative(rootDir, file);
    const code = await fs.readFile(file, 'utf-8');
    const importLines = code.split(/\r?\n/).filter(l => /^\s*(from\s+\S+\s+import\s+\S+|import\s+\S+)/.test(l));
    for (const line of importLines) {
      let targetMod = null;
      const m1 = line.match(/^\s*from\s+([\w\.]+)/);
      const m2 = line.match(/^\s*import\s+([\w\.]+)/);
      if (m1) targetMod = m1[1];
      else if (m2) targetMod = m2[1];
      if (!targetMod) continue;
      for (const [relFile, mod] of fileToModule.entries()) {
        if (targetMod === mod || targetMod.startsWith(mod + '.')) {
          links.push({ source: rel, target: relFile });
        }
      }
    }
  }
  return { nodes, links };
}

async function generateRefactorSuggestions(rootDir) {
  const [clones, smells] = await Promise.all([
    detectClones(rootDir, 0.88),
    detectSmells(rootDir)
  ]);
  const suggestions = [];
  clones.slice(0, 10).forEach(c => {
    suggestions.push({
      kind: 'ExtractSharedFunction',
      priority: Math.round(100 * c.similarity),
      summary: `Extract shared logic used by ${c.a.function} (${c.a.file}) and ${c.b.function} (${c.b.file}) (similarity ${c.similarity}).`,
      prompt: `Identify the common code between function ${c.a.function} in ${c.a.file} and ${c.b.function} in ${c.b.file} (similarity ${c.similarity}). Create a new utility function and replace duplicates with calls. Ensure identical behavior and add unit tests.`
    });
  });
  smells.forEach(s => {
    const priorities = { LongFunction: 80, LongParameterList: 60, DeepNesting: 70, LargeClass: 75 };
    const prompts = {
      LongFunction: `Refactor function ${s.name} in ${s.file} into smaller helpers. Preserve behavior and update callers.`,
      LongParameterList: `Refactor function ${s.name} in ${s.file} to accept an options object/dataclass, reducing parameter count. Update all call sites.`,
      DeepNesting: `Refactor function ${s.name} in ${s.file} to reduce nesting via early returns/guard clauses and helper functions.`,
      LargeClass: `Split class ${s.name} in ${s.file} into cohesive components. Maintain public API or provide a facade.`
    };
    suggestions.push({ kind: s.type, priority: priorities[s.type] || 50, summary: s.message, prompt: prompts[s.type] });
  });
  suggestions.sort((a, b) => (b.priority || 0) - (a.priority || 0));
  const llmPrompt = `You are refactoring to reduce duplication and improve maintainability. Apply the following changes in priority order. For each, show the diff and tests.\n\n` + suggestions.map((s, i) => `${i+1}. [${s.kind}] ${s.summary}`).join('\n');
  return { clones, smells, suggestions, llmPrompt };
}

async function generateRefactorPlan(rootDir) {
  const [{ nodes, links }, { suggestions, llmPrompt }] = await Promise.all([
    analyzeDependencies(rootDir),
    generateRefactorSuggestions(rootDir)
  ]);
  const deg = new Map();
  links.forEach(l => {
    deg.set(l.source, (deg.get(l.source) || 0) + 1);
    deg.set(l.target, (deg.get(l.target) || 0) + 1);
  });
  const hotspots = [...deg.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([id,degree])=>({file:id, degree}));
  return { hotspots, suggestions, llmPrompt };
}

async function generateQualityDashboard(rootDir) {
  const [summary, clones, smells, deps] = await Promise.all([
    analyzePythonProject(rootDir),
    detectClones(rootDir, 0.88),
    detectSmells(rootDir),
    analyzeDependencies(rootDir)
  ]);
  
  // Calculate overall health score (0-100)
  const totalFiles = summary.length;
  const totalFunctions = summary.reduce((sum, f) => sum + f.functions.length, 0);
  const totalClasses = summary.reduce((sum, f) => sum + f.classes.length, 0);
  
  const clonePenalty = Math.min(clones.length * 5, 30); // Max 30 points penalty
  const smellPenalty = Math.min(smells.length * 3, 25); // Max 25 points penalty
  const complexityPenalty = Math.min(deps.links.length * 0.5, 20); // Max 20 points penalty
  
  const healthScore = Math.max(0, 100 - clonePenalty - smellPenalty - complexityPenalty);
  
  // Categorize issues by severity
  const criticalIssues = smells.filter(s => s.type === 'LongFunction' || s.type === 'LargeClass');
  const majorIssues = smells.filter(s => s.type === 'DeepNesting' || s.type === 'LongParameterList');
  const minorIssues = clones.slice(0, 5); // Top 5 clones
  
  // Generate specific improvement prompts
  const improvementPrompts = [];
  
  if (criticalIssues.length > 0) {
    improvementPrompts.push({
      category: 'Critical',
      title: 'Break Down Large Functions/Classes',
      description: `${criticalIssues.length} functions/classes are too large and complex`,
      prompt: `Refactor the following large code units to improve maintainability:\n${criticalIssues.map(i => `- ${i.name} in ${i.file} (${i.lines || i.methods} ${i.lines ? 'lines' : 'methods'})`).join('\n')}\n\nFor each, extract smaller, focused functions/classes with single responsibilities. Add comprehensive tests.`,
      impact: 'High',
      effort: 'Medium'
    });
  }
  
  if (clones.length > 0) {
    improvementPrompts.push({
      category: 'High',
      title: 'Eliminate Code Duplication',
      description: `${clones.length} duplicate code blocks detected`,
      prompt: `Extract common functionality from these duplicate code blocks:\n${clones.slice(0, 3).map(c => `- ${c.a.function} (${c.a.file}) ↔ ${c.b.function} (${c.b.file}) - ${Math.round(c.similarity * 100)}% similar`).join('\n')}\n\nCreate shared utility functions and update all call sites. Ensure identical behavior.`,
      impact: 'High',
      effort: 'Low'
    });
  }
  
  if (majorIssues.length > 0) {
    improvementPrompts.push({
      category: 'Medium',
      title: 'Reduce Complexity',
      description: `${majorIssues.length} functions have high complexity`,
      prompt: `Simplify these complex functions:\n${majorIssues.map(i => `- ${i.name} in ${i.file} (${i.params ? `${i.params} parameters` : `depth ${i.depth}`})`).join('\n')}\n\nUse early returns, guard clauses, and helper functions to reduce nesting and parameter count.`,
      impact: 'Medium',
      effort: 'Low'
    });
  }
  
  // Architecture insights
  const architectureInsights = [];
  const avgFunctionsPerFile = totalFunctions / totalFiles;
  const avgClassesPerFile = totalClasses / totalFiles;
  
  if (avgFunctionsPerFile > 10) {
    architectureInsights.push({
      type: 'warning',
      message: `High function density (${avgFunctionsPerFile.toFixed(1)} functions/file). Consider splitting large files.`
    });
  }
  
  if (deps.links.length > totalFiles * 3) {
    architectureInsights.push({
      type: 'warning', 
      message: `High coupling detected (${deps.links.length} dependencies). Consider reducing inter-file dependencies.`
    });
  }
  
  if (healthScore > 80) {
    architectureInsights.push({
      type: 'success',
      message: 'Code quality is good! Focus on maintaining current standards.'
    });
  }
  
  return {
    healthScore: Math.round(healthScore),
    metrics: {
      totalFiles,
      totalFunctions,
      totalClasses,
      totalDependencies: deps.links.length,
      duplicateBlocks: clones.length,
      codeSmells: smells.length
    },
    issues: {
      critical: criticalIssues.length,
      major: majorIssues.length,
      minor: minorIssues.length
    },
    improvementPrompts,
    architectureInsights,
    topHotspots: deps.nodes
      .map(n => ({ file: n.id, connections: deps.links.filter(l => l.source === n.id || l.target === n.id).length }))
      .sort((a, b) => b.connections - a.connections)
      .slice(0, 5)
  };
}

async function listFunctions(rootDir, relativeFile){
  const absFile = path.resolve(rootDir, relativeFile);
  const code = await fs.readFile(absFile, 'utf-8');
  const detail = extractDetailedPython(code);
  // compute simple metrics per function
  const callRegex = /(\b[\w_]+)\s*\(/g;
  return detail.functions.map(fn => {
    const lineCount = fn.end - fn.start + 1;
    let calls = 0; let m;
    while ((m = callRegex.exec(fn.body))) { const name=m[1]; if (!['print','len','range','int','str','float'].includes(name)) calls++; }
    const docstring = fn.body.split(/\r?\n/).find(l=>l.trim().startsWith('"""')||l.trim().startsWith("'''")) || '';
    return {
      name: fn.name,
      params: fn.params,
      start: fn.start + 1,
      end: fn.end + 1,
      lines: lineCount,
      maxIndentLevel: fn.maxIndentLevel,
      callCount: calls,
      hasDocstring: !!docstring,
      snippet: fn.body.slice(0, 400)
    };
  });
}

module.exports = { analyzePythonProject, buildFileCallGraph, detectClones, detectSmells, generateRefactorSuggestions, analyzeDependencies, generateRefactorPlan, listFunctions, generateQualityDashboard };
