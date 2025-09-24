# 🏗️ Code Architecture Analyzer

> **A developer-in-the-loop web app that helps developers understand code design & architecture, identify quality problems, and generate AI-ready refactoring prompts.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/Python-3.7+-blue.svg)](https://python.org/)

## ✨ Features

### 🎯 **Core Analysis**
- **Architectural Summary**: Extract textual summary of design facts about your codebase
- **Interactive Diagrams**: Visualize relationships between packages, classes, and files using D3.js
- **Drill-down Code View**: Click any element in diagrams to see actual code overlaid
- **Control Flow Visualization**: See method call graphs with interactive re-rooting

### 🔍 **Quality Detection**
- **Code Clone Detection**: Find duplicate code blocks using token-shingle similarity
- **Code Smell Detection**: Identify LongFunction, LongParameterList, LargeClass, DeepNesting
- **Dependency Analysis**: Visualize inter-file dependencies and coupling hotspots

### 🤖 **AI Integration**
- **Refactoring Prompts**: Generate copy-paste ready prompts for Cursor/LLM tools
- **Quality Dashboard**: Real-time health scores and actionable improvement suggestions
- **MCP Interface**: Designed for integration with AI coding agents

### 📊 **Special Features**
- **Test Function Highlighting**: Special visualization for test functions with rounded rectangles
- **Export Reports**: Download comprehensive JSON analysis reports
- **Blue-themed UI**: Modern, developer-friendly interface

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- Python 3.7+ (for analyzing Python projects)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/code-architecture-analyzer.git
   cd code-architecture-analyzer
   ```

2. **Install dependencies**
   ```bash
   cd backend
   npm install
   ```

3. **Add your Python project**
   ```bash
   # Place your Python project in the root directory
   # Example: your-project/
   ```

4. **Start the server**
   ```bash
   node index.js
   ```

5. **Open in browser**
   ```
   http://localhost:4000
   ```

## 📖 Usage

### 1. **Analyze Your Project**
- Enter your project directory path (or use default `CitySim`)
- Click "Analyze" to scan your codebase

### 2. **Explore Architecture**
- **File Structure**: See your project's file organization
- **Dependencies**: Visualize how files import each other
- **Control Flow**: Click any file to see function call graphs

### 3. **Quality Assessment**
- **Quality Dashboard**: Get overall health score and metrics
- **Find Clones**: Detect duplicate code blocks
- **Detect Smells**: Identify code quality issues

### 4. **AI-Powered Refactoring**
- **Refactor Plan**: Get prioritized improvement suggestions
- **Copy Prompts**: Use generated prompts with Cursor/LLM tools
- **Export Report**: Download detailed analysis

### 5. **Test Function Analysis**
- Test functions appear as **green rounded rectangles**
- Click any test function to see detailed metrics and code
- Special highlighting for test coverage analysis

## 🎯 Example: CitySim Analysis

This tool was built to analyze the CitySim Python project, demonstrating:

- **10 test functions** with special visualization
- **Architectural insights** about city simulation design
- **Code quality metrics** for maintainability
- **Refactoring suggestions** for improvement

## 🛠️ API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /analyze` | Analyze project structure |
| `GET /file` | Get file content |
| `GET /callgraph` | Get function call graph |
| `GET /functions` | List function details |
| `GET /clones` | Find code duplicates |
| `GET /smells` | Detect code smells |
| `GET /dashboard` | Quality dashboard |
| `GET /refactor/plan` | Refactoring suggestions |
| `GET /report` | Export analysis report |

## 🏗️ Architecture

```
backend/
├── index.js              # Express server
├── codeAnalyzer.js       # Core analysis logic
└── public/
    └── index.html        # Unified frontend UI

CitySim/                  # Your Python project
├── city.py
├── simulation.py
├── test_*.py            # Test functions
└── ...
```

## 🎨 UI Features

- **Blue-themed design** with gradients and modern styling
- **Interactive SVG diagrams** with hover effects
- **Responsive layout** that works on different screen sizes
- **Copy-to-clipboard** functionality for AI prompts
- **Real-time metrics** and health scoring

## 🤝 Contributing

We welcome contributions! Here's how you can help:

1. **Fork the repository**
2. **Create a feature branch**: `git checkout -b feature/amazing-feature`
3. **Commit your changes**: `git commit -m 'Add amazing feature'`
4. **Push to the branch**: `git push origin feature/amazing-feature`
5. **Open a Pull Request**

### Development Setup
```bash
# Install dependencies
npm install

# Run in development mode
node index.js

# Test with your Python project
# Place your project in the root directory
```

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🌟 Show Your Support

If this tool helps you understand and improve your code architecture, please give it a ⭐!

## 🎓 Educational Use

Perfect for:
- **Software Engineering courses**
- **Code review training**
- **Architecture analysis projects**
- **AI-assisted development learning**

## 🔮 Future Features

- [ ] Support for more languages (JavaScript, Java, C++)
- [ ] Integration with popular IDEs
- [ ] Real-time collaboration features
- [ ] Advanced metrics and trends
- [ ] Plugin system for custom analyzers

---

**Built with ❤️ for developers who want to understand and improve their code architecture.**
