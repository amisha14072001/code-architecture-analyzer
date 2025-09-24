const express = require('express');
const cors = require('cors');
const fs = require('fs-extra');
const path = require('path');
const { analyzePythonProject, buildFileCallGraph, detectClones, detectSmells, generateRefactorSuggestions, analyzeDependencies, generateRefactorPlan, listFunctions, generateQualityDashboard } = require('./codeAnalyzer');

const app = express();
app.use(cors());
app.use(express.json());

const DEFAULT_PROJECT_DIR = path.resolve(__dirname, '..', 'CitySim');

app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => { res.json({ status: 'ok' }); });

app.get('/analyze', async (req, res) => {
  const projectDir = req.query.projectDir || DEFAULT_PROJECT_DIR;
  try { const summary = await analyzePythonProject(projectDir); res.json({ projectDir, summary }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/analyze', async (req, res) => {
  const dir = (req.body || {}).projectDir || DEFAULT_PROJECT_DIR;
  try { const summary = await analyzePythonProject(dir); res.json({ projectDir: dir, summary }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/file', async (req, res) => {
  const projectDir = req.query.projectDir || DEFAULT_PROJECT_DIR;
  const file = req.query.file;
  if (!file) return res.status(400).json({ error: 'file query is required' });
  try {
    const absRoot = path.resolve(projectDir);
    const absFile = path.resolve(absRoot, file);
    if (!absFile.startsWith(absRoot)) return res.status(400).json({ error: 'Invalid file path' });
    if (!(await fs.pathExists(absFile))) return res.status(404).json({ error: 'File not found' });
    const content = await fs.readFile(absFile, 'utf-8');
    res.json({ file, content });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/callgraph', async (req, res) => {
  const projectDir = req.query.projectDir || DEFAULT_PROJECT_DIR;
  const file = req.query.file; if (!file) return res.status(400).json({ error: 'file query is required' });
  try { const graph = await buildFileCallGraph(projectDir, file); res.json(graph); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/functions', async (req, res) => {
  const projectDir = req.query.projectDir || DEFAULT_PROJECT_DIR;
  const file = req.query.file; if (!file) return res.status(400).json({ error: 'file query is required' });
  try { const funcs = await listFunctions(projectDir, file); res.json({ file, functions: funcs }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/clones', async (req, res) => {
  const projectDir = req.query.projectDir || DEFAULT_PROJECT_DIR;
  try { const clones = await detectClones(projectDir, Number(req.query.threshold) || 0.88); res.json({ projectDir, clones }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/smells', async (req, res) => {
  const projectDir = req.query.projectDir || DEFAULT_PROJECT_DIR;
  try { const smells = await detectSmells(projectDir); res.json({ projectDir, smells }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/refactor/suggestions', async (req, res) => {
  const projectDir = req.query.projectDir || DEFAULT_PROJECT_DIR;
  try { const result = await generateRefactorSuggestions(projectDir); res.json(result); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/refactor/plan', async (req, res) => {
  const projectDir = req.query.projectDir || DEFAULT_PROJECT_DIR;
  try { const result = await generateRefactorPlan(projectDir); res.json(result); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/deps', async (req, res) => {
  const projectDir = req.query.projectDir || DEFAULT_PROJECT_DIR;
  try { const graph = await analyzeDependencies(projectDir); res.json(graph); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/dashboard', async (req, res) => {
  const projectDir = req.query.projectDir || DEFAULT_PROJECT_DIR;
  try { const dashboard = await generateQualityDashboard(projectDir); res.json(dashboard); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/report', async (req, res) => {
  const projectDir = req.query.projectDir || DEFAULT_PROJECT_DIR;
  try {
    const [summary, clones, smells, suggestions] = await Promise.all([
      analyzePythonProject(projectDir),
      detectClones(projectDir, 0.88),
      detectSmells(projectDir),
      generateRefactorSuggestions(projectDir)
    ]);
    const report = { generatedAt: new Date().toISOString(), projectDir, summary, clones, smells, suggestions };
    res.setHeader('Content-Disposition', 'attachment; filename="analysis-report.json"');
    res.json(report);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

const PORT = 4000;
app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
  console.log(`Default projectDir: ${DEFAULT_PROJECT_DIR}`);
});
