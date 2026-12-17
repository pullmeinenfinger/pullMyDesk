import type {
  SketchCanvasItem,
  SketchChecklistEntry,
  SketchCodeLanguage,
  SketchStickyColorId,
} from '../types/pdf';

/* ============================================================================
 * Freeform Engineering & Study Notetaking Engine (100% Local & Offline)
 * - Multi-language code syntax tokenizer (zero external deps)
 * - Clipboard code vs plain text detector
 * - Engineering LaTeX / formula formatter + symbol & equation library
 * - Soft-pastel sticky note themes & checklist / note item factories
 * ========================================================================== */

export interface CodeLanguageSpec {
  id: SketchCodeLanguage;
  label: string;
  shortLabel: string;
  lineComment: string;
  blockComment?: [string, string];
  keywords: Set<string>;
  types: Set<string>;
}

export const CODE_LANGUAGE_OPTIONS: Array<{ id: SketchCodeLanguage; label: string; shortLabel: string }> = [
  { id: 'python', label: 'Python', shortLabel: 'PY' },
  { id: 'cpp', label: 'C++', shortLabel: 'C++' },
  { id: 'c', label: 'C', shortLabel: 'C' },
  { id: 'typescript', label: 'TypeScript', shortLabel: 'TS' },
  { id: 'javascript', label: 'JavaScript', shortLabel: 'JS' },
  { id: 'rust', label: 'Rust', shortLabel: 'RS' },
  { id: 'matlab', label: 'MATLAB / Octave', shortLabel: 'MAT' },
  { id: 'verilog', label: 'Verilog / HDL', shortLabel: 'HDL' },
  { id: 'sql', label: 'SQL', shortLabel: 'SQL' },
  { id: 'bash', label: 'Bash / Shell', shortLabel: 'SH' },
  { id: 'json', label: 'JSON', shortLabel: 'JSON' },
  { id: 'plaintext', label: 'Plain Text', shortLabel: 'TXT' },
];

const LANG_SPECS: Record<SketchCodeLanguage, CodeLanguageSpec> = {
  python: {
    id: 'python',
    label: 'Python',
    shortLabel: 'PY',
    lineComment: '#',
    keywords: new Set([
      'def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not',
      'and', 'or', 'import', 'from', 'as', 'with', 'try', 'except', 'finally',
      'raise', 'pass', 'break', 'continue', 'yield', 'lambda', 'async', 'await',
      'True', 'False', 'None', 'assert', 'global', 'nonlocal', 'is', 'del',
    ]),
    types: new Set([
      'int', 'float', 'str', 'bool', 'list', 'dict', 'set', 'tuple', 'np', 'ndarray',
      'print', 'range', 'len', 'sum', 'min', 'max', 'abs', 'enumerate', 'zip', 'self',
    ]),
  },
  cpp: {
    id: 'cpp',
    label: 'C++',
    shortLabel: 'C++',
    lineComment: '//',
    blockComment: ['/*', '*/'],
    keywords: new Set([
      'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break',
      'continue', 'return', 'class', 'struct', 'enum', 'namespace', 'using', 'public',
      'private', 'protected', 'virtual', 'override', 'const', 'constexpr', 'static',
      'template', 'typename', 'auto', 'new', 'delete', 'nullptr', 'true', 'false',
      'try', 'catch', 'throw', 'sizeof', 'inline', 'extern', 'volatile', 'typedef',
    ]),
    types: new Set([
      'void', 'int', 'long', 'short', 'char', 'float', 'double', 'bool', 'size_t',
      'uint8_t', 'uint16_t', 'uint32_t', 'int32_t', 'std', 'string', 'vector', 'map',
    ]),
  },
  c: {
    id: 'c',
    label: 'C',
    shortLabel: 'C',
    lineComment: '//',
    blockComment: ['/*', '*/'],
    keywords: new Set([
      'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break',
      'continue', 'return', 'struct', 'enum', 'union', 'typedef', 'const', 'static',
      'extern', 'volatile', 'sizeof', 'goto', 'register', 'NULL',
    ]),
    types: new Set([
      'void', 'int', 'long', 'short', 'char', 'float', 'double', 'unsigned', 'signed',
      'size_t', 'uint8_t', 'uint16_t', 'uint32_t', 'int32_t', 'bool', 'FILE',
    ]),
  },
  typescript: {
    id: 'typescript',
    label: 'TypeScript',
    shortLabel: 'TS',
    lineComment: '//',
    blockComment: ['/*', '*/'],
    keywords: new Set([
      'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do',
      'switch', 'case', 'break', 'continue', 'class', 'interface', 'type', 'enum',
      'extends', 'implements', 'import', 'export', 'from', 'default', 'new', 'this',
      'async', 'await', 'try', 'catch', 'finally', 'throw', 'true', 'false', 'null',
      'undefined', 'readonly', 'as', 'in', 'of', 'typeof', 'keyof',
    ]),
    types: new Set([
      'string', 'number', 'boolean', 'void', 'unknown', 'never', 'any', 'Promise',
      'Array', 'Record', 'Map', 'Set', 'Uint8Array', 'Float64Array', 'Math', 'console',
    ]),
  },
  javascript: {
    id: 'javascript',
    label: 'JavaScript',
    shortLabel: 'JS',
    lineComment: '//',
    blockComment: ['/*', '*/'],
    keywords: new Set([
      'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do',
      'switch', 'case', 'break', 'continue', 'class', 'extends', 'import', 'export',
      'from', 'default', 'new', 'this', 'async', 'await', 'try', 'catch', 'finally',
      'throw', 'true', 'false', 'null', 'undefined', 'in', 'of', 'typeof',
    ]),
    types: new Set(['Array', 'Object', 'Promise', 'Map', 'Set', 'Math', 'JSON', 'console']),
  },
  rust: {
    id: 'rust',
    label: 'Rust',
    shortLabel: 'RS',
    lineComment: '//',
    blockComment: ['/*', '*/'],
    keywords: new Set([
      'fn', 'let', 'mut', 'const', 'pub', 'struct', 'enum', 'impl', 'trait', 'for',
      'while', 'loop', 'if', 'else', 'match', 'return', 'break', 'continue', 'use',
      'mod', 'crate', 'self', 'Self', 'super', 'where', 'in', 'as', 'ref', 'move',
      'async', 'await', 'unsafe', 'true', 'false', 'type',
    ]),
    types: new Set([
      'i8', 'i16', 'i32', 'i64', 'isize', 'u8', 'u16', 'u32', 'u64', 'usize',
      'f32', 'f64', 'bool', 'char', 'str', 'String', 'Vec', 'Option', 'Result',
      'Some', 'None', 'Ok', 'Err', 'Box',
    ]),
  },
  matlab: {
    id: 'matlab',
    label: 'MATLAB / Octave',
    shortLabel: 'MAT',
    lineComment: '%',
    keywords: new Set([
      'function', 'end', 'if', 'elseif', 'else', 'for', 'while', 'switch', 'case',
      'otherwise', 'break', 'continue', 'return', 'try', 'catch', 'global', 'persistent',
      'parfor', 'classdef', 'properties', 'methods',
    ]),
    types: new Set([
      'zeros', 'ones', 'eye', 'linspace', 'meshgrid', 'plot', 'figure', 'subplot',
      'fft', 'ifft', 'ode45', 'tf', 'bode', 'eig', 'svd', 'inv', 'det', 'sin', 'cos',
      'exp', 'sqrt', 'pi', 'disp', 'fprintf',
    ]),
  },
  verilog: {
    id: 'verilog',
    label: 'Verilog / HDL',
    shortLabel: 'HDL',
    lineComment: '//',
    blockComment: ['/*', '*/'],
    keywords: new Set([
      'module', 'endmodule', 'input', 'output', 'inout', 'wire', 'reg', 'logic',
      'assign', 'always', 'always_ff', 'always_comb', 'posedge', 'negedge', 'begin',
      'end', 'if', 'else', 'case', 'endcase', 'default', 'parameter', 'localparam',
      'generate', 'endgenerate', 'for', 'initial',
    ]),
    types: new Set(['integer', 'real', 'time', 'bit', 'byte', 'signed', 'unsigned']),
  },
  sql: {
    id: 'sql',
    label: 'SQL',
    shortLabel: 'SQL',
    lineComment: '--',
    blockComment: ['/*', '*/'],
    keywords: new Set([
      'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
      'CREATE', 'TABLE', 'ALTER', 'DROP', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'ON',
      'GROUP', 'BY', 'ORDER', 'ASC', 'DESC', 'LIMIT', 'AS', 'AND', 'OR', 'NOT',
      'NULL', 'PRIMARY', 'KEY', 'DISTINCT', 'HAVING', 'UNION', 'WITH',
      'select', 'from', 'where', 'insert', 'into', 'values', 'update', 'set', 'delete',
      'create', 'table', 'join', 'left', 'inner', 'on', 'group', 'by', 'order', 'limit', 'as', 'and', 'or',
    ]),
    types: new Set([
      'INT', 'INTEGER', 'TEXT', 'VARCHAR', 'REAL', 'FLOAT', 'BOOLEAN', 'DATE', 'TIMESTAMP',
      'COUNT', 'SUM', 'AVG', 'MIN', 'MAX',
    ]),
  },
  bash: {
    id: 'bash',
    label: 'Bash / Shell',
    shortLabel: 'SH',
    lineComment: '#',
    keywords: new Set([
      'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'case',
      'esac', 'function', 'return', 'exit', 'export', 'local', 'source', 'echo', 'cd',
      'mkdir', 'rm', 'cp', 'mv', 'grep', 'awk', 'sed', 'chmod', 'curl', 'git', 'make',
    ]),
    types: new Set(['true', 'false', 'sudo', 'python3', 'gcc', 'cargo', 'npm', 'cmake']),
  },
  json: {
    id: 'json',
    label: 'JSON',
    shortLabel: 'JSON',
    lineComment: '',
    keywords: new Set(['true', 'false', 'null']),
    types: new Set(),
  },
  plaintext: {
    id: 'plaintext',
    label: 'Plain Text',
    shortLabel: 'TXT',
    lineComment: '',
    keywords: new Set(),
    types: new Set(),
  },
};

export type CodeTokenKind =
  | 'plain'
  | 'keyword'
  | 'type'
  | 'string'
  | 'comment'
  | 'number'
  | 'decorator';

export interface CodeToken {
  text: string;
  kind: CodeTokenKind;
}

export const CODE_THEME_PALETTES: Record<
  'dark' | 'light',
  {
    bg: string;
    headerBg: string;
    border: string;
    lineNum: string;
    headerText: string;
    badgeBg: string;
    badgeText: string;
    tokens: Record<CodeTokenKind, string>;
  }
> = {
  dark: {
    bg: '#1c1f2b',
    headerBg: '#252938',
    border: '#363c52',
    lineNum: '#6b7394',
    headerText: '#cbd5e1',
    badgeBg: '#313750',
    badgeText: '#a5b4fc',
    tokens: {
      plain: '#e6ebf5',
      keyword: '#c4b5fd',
      type: '#7dd3fc',
      string: '#86efac',
      comment: '#7c85a3',
      number: '#fdba74',
      decorator: '#f9a8d4',
    },
  },
  light: {
    bg: '#f8f9fc',
    headerBg: '#eef1f8',
    border: '#d5dbe8',
    lineNum: '#94a3b8',
    headerText: '#334155',
    badgeBg: '#e0e7ff',
    badgeText: '#3730a3',
    tokens: {
      plain: '#1e293b',
      keyword: '#6d28d9',
      type: '#0369a1',
      string: '#15803d',
      comment: '#64748b',
      number: '#c2410c',
      decorator: '#be185d',
    },
  },
};

/**
 * Lightweight single-line syntax highlighter for engineering languages.
 * Deterministic, fast, zero dependencies — renders identically in Live SVG, SVG export, and Vector PDF.
 */
export function tokenizeCodeLine(
  line: string,
  language: SketchCodeLanguage = 'python'
): CodeToken[] {
  if (!line) return [];
  const spec = LANG_SPECS[language] || LANG_SPECS.plaintext;
  if (language === 'plaintext') return [{ text: line, kind: 'plain' }];

  const tokens: CodeToken[] = [];
  const push = (text: string, kind: CodeTokenKind) => {
    if (!text) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.kind === kind) prev.text += text;
    else tokens.push({ text, kind });
  };

  let i = 0;
  const n = line.length;

  // Preprocessor directive (#include, #define) in C/C++ or decorator (@jit, @dataclass) in Python/TS
  const trimmedStart = line.match(/^(\s*)(#[a-zA-Z_]\w*|@[a-zA-Z_]\w*)/);
  if (
    trimmedStart &&
    ((trimmedStart[2].startsWith('#') && (language === 'c' || language === 'cpp')) ||
      trimmedStart[2].startsWith('@'))
  ) {
    push(trimmedStart[1], 'plain');
    push(trimmedStart[2], 'decorator');
    i = trimmedStart[0].length;
  }

  while (i < n) {
    // Line comment
    if (spec.lineComment && line.startsWith(spec.lineComment, i)) {
      push(line.slice(i), 'comment');
      break;
    }
    // Inline block comment /* ... */
    if (spec.blockComment && line.startsWith(spec.blockComment[0], i)) {
      const endIdx = line.indexOf(spec.blockComment[1], i + spec.blockComment[0].length);
      if (endIdx >= 0) {
        const stop = endIdx + spec.blockComment[1].length;
        push(line.slice(i, stop), 'comment');
        i = stop;
        continue;
      }
      push(line.slice(i), 'comment');
      break;
    }

    const ch = line[i];

    // String literal ('...', "...", `...`)
    if (ch === '"' || ch === "'" || ch === '`') {
      // In MATLAB, single-quote after identifier/paren can be transpose; only treat as string if closing quote exists
      let j = i + 1;
      let closed = false;
      while (j < n) {
        if (line[j] === '\\' && j + 1 < n) {
          j += 2;
          continue;
        }
        if (line[j] === ch) {
          j++;
          closed = true;
          break;
        }
        j++;
      }
      if (closed || language !== 'matlab') {
        push(line.slice(i, j), 'string');
        i = j;
        continue;
      }
    }

    // Numeric literal (decimal, scientific 1e-6, hex 0xFF, Verilog 4'b1010)
    if (/[0-9]/.test(ch) && (i === 0 || !/[a-zA-Z0-9_]/.test(line[i - 1]))) {
      const numMatch = line
        .slice(i)
        .match(/^(?:0x[0-9a-fA-F_]+|\d+'[bBhHdDoO][0-9a-fA-FxXzZ_]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
      if (numMatch) {
        push(numMatch[0], 'number');
        i += numMatch[0].length;
        continue;
      }
    }

    // Identifier / keyword / type
    if (/[a-zA-Z_$]/.test(ch)) {
      const idMatch = line.slice(i).match(/^[a-zA-Z_$][a-zA-Z0-9_$]*/);
      if (idMatch) {
        const word = idMatch[0];
        if (spec.keywords.has(word)) push(word, 'keyword');
        else if (spec.types.has(word)) push(word, 'type');
        else push(word, 'plain');
        i += word.length;
        continue;
      }
    }

    push(ch, 'plain');
    i++;
  }

  return tokens;
}

/**
 * Inspects pasted clipboard text to distinguish code snippets from normal prose notes
 * and guesses the most likely programming language.
 */
export function detectPastedCodeSnippet(rawText: string): {
  isCode: boolean;
  language: SketchCodeLanguage;
  cleanedCode: string;
} {
  const trimmed = rawText.trim();
  if (!trimmed) return { isCode: false, language: 'plaintext', cleanedCode: '' };

  // Explicit Markdown fenced code block ```lang ... ```
  const fence = trimmed.match(/^```([a-zA-Z0-9_+-]*)\s*\r?\n([\s\S]*?)\r?\n```$/);
  if (fence) {
    const rawTag = fence[1].toLowerCase();
    const map: Record<string, SketchCodeLanguage> = {
      py: 'python',
      python: 'python',
      cpp: 'cpp',
      'c++': 'cpp',
      cc: 'cpp',
      c: 'c',
      ts: 'typescript',
      tsx: 'typescript',
      typescript: 'typescript',
      js: 'javascript',
      jsx: 'javascript',
      javascript: 'javascript',
      rs: 'rust',
      rust: 'rust',
      matlab: 'matlab',
      m: 'matlab',
      v: 'verilog',
      sv: 'verilog',
      verilog: 'verilog',
      sql: 'sql',
      sh: 'bash',
      bash: 'bash',
      zsh: 'bash',
      json: 'json',
    };
    return {
      isCode: true,
      language: map[rawTag] || 'python',
      cleanedCode: fence[2],
    };
  }

  const lines = trimmed.split(/\r?\n/);
  const hasMultipleLines = lines.length >= 2;
  if (/^\{[\s\S]*\}$/.test(trimmed) && /"\w+"\s*:/.test(trimmed)) {
    return { isCode: true, language: 'json', cleanedCode: trimmed };
  }
  if (/#include\s*[<"]|std::|int\s+main\s*\(/.test(trimmed)) {
    return { isCode: true, language: trimmed.includes('std::') ? 'cpp' : 'c', cleanedCode: trimmed };
  }
  if (/\bdef\s+\w+\s*\(|\bimport\s+numpy|\bimport\s+\w+\s+as\b|\bprint\s*\(/.test(trimmed)) {
    return { isCode: true, language: 'python', cleanedCode: trimmed };
  }
  if (/\bfn\s+\w+\s*\(|\blet\s+mut\s+|\bprintln!\s*\(/.test(trimmed)) {
    return { isCode: true, language: 'rust', cleanedCode: trimmed };
  }
  if (/\bmodule\s+\w+\s*\(|\balways_ff\b|\balways\s*@\s*\(/.test(trimmed)) {
    return { isCode: true, language: 'verilog', cleanedCode: trimmed };
  }
  if (/^\s*SELECT\b[\s\S]*\bFROM\b/i.test(trimmed)) {
    return { isCode: true, language: 'sql', cleanedCode: trimmed };
  }
  if (/\b(const|let|function|interface)\s+\w+|=>\s*\{/.test(trimmed) && hasMultipleLines) {
    return { isCode: true, language: 'typescript', cleanedCode: trimmed };
  }

  return { isCode: false, language: 'plaintext', cleanedCode: trimmed };
}

/* ============================================================================
 * Engineering Math & Formula Formatter (Offline LaTeX -> Unicode Math)
 * ========================================================================== */

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', 'n': 'ⁿ', 'i': 'ⁱ', 't': 'ᵗ', 'x': 'ˣ',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎', 'a': 'ₐ', 'e': 'ₑ', 'i': 'ᵢ', 'k': 'ₖ',
  'm': 'ₘ', 'n': 'ₙ', 'o': 'ₒ', 'p': 'ₚ', 'r': 'ᵣ', 's': 'ₛ', 't': 'ₜ', 'x': 'ₓ',
};

function mapScript(str: string, table: Record<string, string>, fallbackPrefix: string): string {
  let out = '';
  for (const ch of str) {
    if (table[ch]) out += table[ch];
    else return `${fallbackPrefix}(${str})`;
  }
  return out;
}

const LATEX_SYMBOL_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\\alpha(?![A-Za-z])/g, 'α'], [/\\beta(?![A-Za-z])/g, 'β'], [/\\gamma(?![A-Za-z])/g, 'γ'], [/\\Gamma(?![A-Za-z])/g, 'Γ'],
  [/\\delta(?![A-Za-z])/g, 'δ'], [/\\Delta(?![A-Za-z])/g, 'Δ'], [/\\epsilon(?![A-Za-z])|\\varepsilon(?![A-Za-z])/g, 'ε'],
  [/\\zeta(?![A-Za-z])/g, 'ζ'], [/\\eta(?![A-Za-z])/g, 'η'], [/\\theta(?![A-Za-z])/g, 'θ'], [/\\Theta(?![A-Za-z])/g, 'Θ'],
  [/\\lambda(?![A-Za-z])/g, 'λ'], [/\\Lambda(?![A-Za-z])/g, 'Λ'], [/\\mu(?![A-Za-z])/g, 'μ'], [/\\nu(?![A-Za-z])/g, 'ν'],
  [/\\xi(?![A-Za-z])/g, 'ξ'], [/\\pi(?![A-Za-z])/g, 'π'], [/\\Pi(?![A-Za-z])/g, 'Π'], [/\\rho(?![A-Za-z])/g, 'ρ'],
  [/\\sigma(?![A-Za-z])/g, 'σ'], [/\\Sigma(?![A-Za-z])/g, 'Σ'], [/\\tau(?![A-Za-z])/g, 'τ'], [/\\phi(?![A-Za-z])|\\varphi(?![A-Za-z])/g, 'φ'],
  [/\\Phi(?![A-Za-z])/g, 'Φ'], [/\\psi(?![A-Za-z])/g, 'ψ'], [/\\omega(?![A-Za-z])/g, 'ω'], [/\\Omega(?![A-Za-z])/g, 'Ω'],
  [/\\sum(?![A-Za-z])/g, '∑'], [/\\prod(?![A-Za-z])/g, '∏'], [/\\int(?![A-Za-z])/g, '∫'], [/\\oint(?![A-Za-z])/g, '∮'],
  [/\\partial(?![A-Za-z])/g, '∂'], [/\\nabla(?![A-Za-z])/g, '∇'], [/\\infty(?![A-Za-z])/g, '∞'],
  [/\\pm(?![A-Za-z])/g, '±'], [/\\mp(?![A-Za-z])/g, '∓'], [/\\times(?![A-Za-z])/g, '×'], [/\\cdot(?![A-Za-z])/g, '·'], [/\\div(?![A-Za-z])/g, '÷'],
  [/\\leq(?![A-Za-z])|\\le(?![A-Za-z])/g, '≤'], [/\\geq(?![A-Za-z])|\\ge(?![A-Za-z])/g, '≥'], [/\\neq(?![A-Za-z])|\\ne(?![A-Za-z])/g, '≠'],
  [/\\approx(?![A-Za-z])/g, '≈'], [/\\equiv(?![A-Za-z])/g, '≡'], [/\\propto(?![A-Za-z])/g, '∝'],
  [/\\to(?![A-Za-z])|\\rightarrow(?![A-Za-z])/g, '→'], [/\\Rightarrow(?![A-Za-z])/g, '⇒'], [/\\leftrightarrow(?![A-Za-z])/g, '↔'],
  [/\\forall(?![A-Za-z])/g, '∀'], [/\\exists(?![A-Za-z])/g, '∃'], [/\\in(?![A-Za-z])/g, '∈'], [/\\deg(?![A-Za-z])/g, '°'],
];

/**
 * Formats LaTeX/engineering shorthand (e.g. `H(s) = \frac{1}{RC s + 1}`, `\sum_{k=0}^{n} x_k^2`)
 * into clean typographic Unicode math that renders crisply in SVG and embeds natively in Vector PDF.
 */
export function formatEngineeringMathExpr(raw: string): string {
  if (!raw) return '';
  let out = raw.replace(/\r\n/g, '\n');

  // \frac{num}{den} -> (num) / (den) (repeat up to 3 levels for nested fractions)
  for (let pass = 0; pass < 3; pass++) {
    const next = out.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_, num: string, den: string) => {
      const nTrim = num.trim();
      const dTrim = den.trim();
      const nPart = nTrim.includes(' ') || nTrim.includes('+') || nTrim.includes('-') ? `(${nTrim})` : nTrim;
      const dPart = dTrim.includes(' ') || dTrim.includes('+') || dTrim.includes('-') ? `(${dTrim})` : dTrim;
      return `${nPart} / ${dPart}`;
    });
    if (next === out) break;
    out = next;
  }

  // \sqrt{x} -> √(x) or √x
  out = out.replace(/\\sqrt\{([^{}]+)\}/g, (_, inner: string) => {
    const t = inner.trim();
    return t.length <= 2 ? `√${t}` : `√(${t})`;
  });
  out = out.replace(/\\sqrt\b/g, '√');

  // Greek & calculus symbols
  for (const [re, sym] of LATEX_SYMBOL_REPLACEMENTS) {
    out = out.replace(re, sym);
  }

  // Braced superscripts ^{...} and subscripts _{...}
  out = out.replace(/\^\{([^{}]+)\}/g, (_, inner: string) => mapScript(inner.trim(), SUPERSCRIPT_MAP, '^'));
  out = out.replace(/_\{([^{}]+)\}/g, (_, inner: string) => mapScript(inner.trim(), SUBSCRIPT_MAP, '_'));

  // Single-character ^x and _x
  out = out.replace(/\^([0-9+\-=()nitx])/g, (_, ch: string) => SUPERSCRIPT_MAP[ch] || `^${ch}`);
  out = out.replace(/_([0-9+\-=()aeikmnoprstx])/g, (_, ch: string) => SUBSCRIPT_MAP[ch] || `_${ch}`);

  return out;
}

export const MATH_QUICK_SYMBOLS: Array<{ insert: string; label: string }> = [
  { insert: '∑', label: '∑' },
  { insert: '∫', label: '∫' },
  { insert: '∂', label: '∂' },
  { insert: '∇', label: '∇' },
  { insert: '√()', label: '√' },
  { insert: 'π', label: 'π' },
  { insert: 'ω', label: 'ω' },
  { insert: 'Ω', label: 'Ω' },
  { insert: 'μ', label: 'μ' },
  { insert: 'Δ', label: 'Δ' },
  { insert: '±', label: '±' },
  { insert: '≈', label: '≈' },
  { insert: '≤', label: '≤' },
  { insert: '≥', label: '≥' },
  { insert: '→', label: '→' },
  { insert: '²', label: 'x²' },
];

export const ENGINEERING_FORMULA_PRESETS: Array<{ label: string; expr: string; caption: string }> = [
  {
    label: 'RC Low-Pass H(s)',
    expr: 'H(s) = \\frac{1}{R C s + 1},   f_c = \\frac{1}{2 \\pi R C}',
    caption: 'First-order RC filter transfer function & cutoff frequency',
  },
  {
    label: 'Fourier Transform',
    expr: 'X(\\omega) = \\int_{-\\infty}^{\\infty} x(t) e^{-j \\omega t} dt',
    caption: 'Continuous-time Fourier transform',
  },
  {
    label: 'Euler / Phasor',
    expr: 'e^{j \\theta} = \\cos(\\theta) + j \\sin(\\theta)',
    caption: 'Complex phasor representation',
  },
  {
    label: 'Beam Bending',
    expr: '\\sigma = \\frac{M y}{I},   E I \\frac{d^4 w}{dx^4} = q(x)',
    caption: 'Euler-Bernoulli beam stress & deflection',
  },
  {
    label: 'Ohm & Power',
    expr: 'V = I R,   P = V I = I^2 R = \\frac{V^2}{R}',
    caption: 'DC circuit voltage, current & power dissipation',
  },
  {
    label: 'PID Controller',
    expr: 'u(t) = K_p e(t) + K_i \\int e(\\tau) d\\tau + K_d \\frac{de(t)}{dt}',
    caption: 'Proportional-Integral-Derivative control law',
  },
];

/* ============================================================================
 * Flat Soft-Pastel Sticky Note Themes & Notetaking Item Factories
 * ========================================================================== */

export const STICKY_NOTE_THEMES: Record<
  SketchStickyColorId,
  { label: string; bg: string; headerBg: string; border: string; ink: string; accent: string }
> = {
  butter: {
    label: 'Butter',
    bg: '#fef9d7',
    headerBg: '#f9edaa',
    border: '#e5d47a',
    ink: '#2d2608',
    accent: '#9a7b0c',
  },
  mint: {
    label: 'Mint',
    bg: '#dff7ec',
    headerBg: '#c3eedb',
    border: '#93d8ba',
    ink: '#0d3124',
    accent: '#157a55',
  },
  sky: {
    label: 'Sky',
    bg: '#e2f1fe',
    headerBg: '#c6e3fc',
    border: '#93c5f3',
    ink: '#0f2942',
    accent: '#1d68a8',
  },
  peach: {
    label: 'Peach',
    bg: '#feecde',
    headerBg: '#fcd8be',
    border: '#f0b68c',
    ink: '#3d1e0b',
    accent: '#b45309',
  },
  rose: {
    label: 'Rose',
    bg: '#fde6ee',
    headerBg: '#facad9',
    border: '#e99eb8',
    ink: '#3f1022',
    accent: '#be185d',
  },
  lavender: {
    label: 'Lavender',
    bg: '#ede8fe',
    headerBg: '#dcd3fc',
    border: '#b9a8f5',
    ink: '#22184a',
    accent: '#5b46c6',
  },
};

export const STICKY_NOTE_ORDER: SketchStickyColorId[] = [
  'butter',
  'mint',
  'sky',
  'peach',
  'rose',
  'lavender',
];

export function createQuickTextItem(
  x: number,
  y: number,
  opts?: {
    width?: number;
    height?: number;
    text?: string;
    color?: string;
    fontSize?: number;
    fontFamily?: string;
    fontWeight?: '400' | '600' | '700';
  }
): SketchCanvasItem {
  return {
    id: crypto.randomUUID(),
    name: 'Text Note',
    kind: 'text',
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(opts?.width ?? 260),
    height: Math.round(opts?.height ?? 68),
    rotation: 0,
    cornerRadius: 6,
    fillEnabled: true,
    fillColor: opts?.color || '#0f172a',
    fillOpacity: 1,
    strokeEnabled: false,
    strokeColor: '#cbd5e1',
    strokeWidth: 1,
    dashStyle: 'solid',
    shadowEnabled: false,
    shadowBlur: 0,
    shadowOffsetY: 0,
    shadowColor: 'rgba(0,0,0,0)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    textContent: opts?.text ?? 'Type your note here…',
    fontSize: opts?.fontSize ?? 16,
    fontFamily: opts?.fontFamily ?? 'Inter, sans-serif',
    fontWeight: opts?.fontWeight ?? '400',
    lineHeight: 1.4,
    padding: 6,
  };
}

export function createStickyNoteItem(
  x: number,
  y: number,
  colorId: SketchStickyColorId = 'butter',
  opts?: { title?: string; text?: string; width?: number; height?: number }
): SketchCanvasItem {
  const th = STICKY_NOTE_THEMES[colorId] || STICKY_NOTE_THEMES.butter;
  return {
    id: crypto.randomUUID(),
    name: opts?.title ? `Note: ${opts.title}` : 'Sticky Note',
    kind: 'sticky-note',
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(opts?.width ?? 230),
    height: Math.round(opts?.height ?? 190),
    rotation: 0,
    cornerRadius: 8,
    fillEnabled: true,
    fillColor: th.bg,
    fillOpacity: 1,
    strokeEnabled: true,
    strokeColor: th.border,
    strokeWidth: 1.2,
    dashStyle: 'solid',
    shadowEnabled: true,
    shadowBlur: 14,
    shadowOffsetY: 6,
    shadowColor: 'rgba(0,0,0,0.12)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    stickyColor: colorId,
    noteTitle: opts?.title ?? 'Quick Note',
    textContent: opts?.text ?? 'Double-click to write key takeaways, lecture hints, or reminders…',
    fontSize: 13,
    fontFamily: 'Inter, sans-serif',
    fontWeight: '400',
    lineHeight: 1.45,
  };
}

export function createCodeBlockItem(
  x: number,
  y: number,
  opts?: {
    language?: SketchCodeLanguage;
    title?: string;
    code?: string;
    theme?: 'dark' | 'light';
    width?: number;
    height?: number;
    fontSize?: number;
  }
): SketchCanvasItem {
  const lang = opts?.language ?? 'python';
  const defaultSnippets: Partial<Record<SketchCodeLanguage, string>> = {
    python:
      'import numpy as np\n\ndef lowpass_cutoff(r_ohm: float, c_farad: float) -> float:\n    # RC cutoff frequency in Hz\n    return 1.0 / (2.0 * np.pi * r_ohm * c_farad)\n\nprint(f"fc = {lowpass_cutoff(10e3, 10e-9):.1f} Hz")',
    cpp:
      '#include <cmath>\n#include <iostream>\n\ndouble cutoffHz(double r, double c) {\n    return 1.0 / (2.0 * M_PI * r * c);\n}',
    rust:
      'fn cutoff_hz(r_ohm: f64, c_farad: f64) -> f64 {\n    1.0 / (2.0 * std::f64::consts::PI * r_ohm * c_farad)\n}',
    matlab:
      '% Step response of 2nd-order RLC system\ns = tf(\'s\');\nH = 1 / (s^2 + 0.6*s + 1);\nstep(H); grid on;',
  };
  const codeText = opts?.code ?? defaultSnippets[lang] ?? '// Double-click to edit code snippet\n';
  const lineCount = Math.max(4, codeText.split(/\r?\n/).length);
  const fs = opts?.fontSize ?? 12;
  const autoH = Math.max(150, Math.min(440, 44 + lineCount * (fs * 1.55) + 18));
  const theme = opts?.theme ?? 'dark';
  const pal = CODE_THEME_PALETTES[theme];

  return {
    id: crypto.randomUUID(),
    name: opts?.title ? `Code: ${opts.title}` : `Code Block (${lang.toUpperCase()})`,
    kind: 'code-block',
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(opts?.width ?? 420),
    height: Math.round(opts?.height ?? autoH),
    rotation: 0,
    cornerRadius: 8,
    fillEnabled: true,
    fillColor: pal.bg,
    fillOpacity: 1,
    strokeEnabled: true,
    strokeColor: pal.border,
    strokeWidth: 1.2,
    dashStyle: 'solid',
    shadowEnabled: true,
    shadowBlur: 16,
    shadowOffsetY: 6,
    shadowColor: 'rgba(0,0,0,0.16)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    noteTitle: opts?.title ?? (lang === 'python' ? 'filter_calc.py' : `snippet.${lang}`),
    textContent: codeText,
    codeLanguage: lang,
    codeTheme: theme,
    codeShowLineNumbers: true,
    fontSize: fs,
    fontFamily: 'Consolas, monospace',
    fontWeight: '400',
    lineHeight: 1.52,
  };
}

export function createChecklistItem(
  x: number,
  y: number,
  opts?: {
    title?: string;
    entries?: Array<{ text: string; checked?: boolean }>;
    colorId?: SketchStickyColorId;
    width?: number;
    height?: number;
  }
): SketchCanvasItem {
  const colorId = opts?.colorId ?? 'sky';
  const th = STICKY_NOTE_THEMES[colorId];
  const entries: SketchChecklistEntry[] = (
    opts?.entries ?? [
      { text: 'Derive transfer function H(s)', checked: true },
      { text: 'Simulate Bode plot in Python / MATLAB', checked: false },
      { text: 'Measure oscilloscope phase shift in Lab 4', checked: false },
      { text: 'Export notes to PDF for submission', checked: false },
    ]
  ).map((e) => ({
    id: crypto.randomUUID(),
    text: e.text,
    checked: Boolean(e.checked),
  }));

  return {
    id: crypto.randomUUID(),
    name: opts?.title ? `Checklist: ${opts.title}` : 'Lab Checklist',
    kind: 'checklist',
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(opts?.width ?? 276),
    height: Math.round(opts?.height ?? Math.max(165, 56 + entries.length * 28)),
    rotation: 0,
    cornerRadius: 8,
    fillEnabled: true,
    fillColor: '#ffffff',
    fillOpacity: 1,
    strokeEnabled: true,
    strokeColor: th.border,
    strokeWidth: 1.3,
    dashStyle: 'solid',
    shadowEnabled: true,
    shadowBlur: 14,
    shadowOffsetY: 5,
    shadowColor: 'rgba(0,0,0,0.1)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    stickyColor: colorId,
    noteTitle: opts?.title ?? 'Lab & Study Tasks',
    checklistItems: entries,
    fontSize: 12.5,
    fontFamily: 'Inter, sans-serif',
    fontWeight: '400',
  };
}

export function createMathBlockItem(
  x: number,
  y: number,
  opts?: {
    title?: string;
    expr?: string;
    caption?: string;
    colorId?: SketchStickyColorId;
    width?: number;
    height?: number;
    fontSize?: number;
  }
): SketchCanvasItem {
  const colorId = opts?.colorId ?? 'lavender';
  const th = STICKY_NOTE_THEMES[colorId];
  return {
    id: crypto.randomUUID(),
    name: opts?.title ? `Formula: ${opts.title}` : 'Math Formula',
    kind: 'math-block',
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(opts?.width ?? 340),
    height: Math.round(opts?.height ?? 116),
    rotation: 0,
    cornerRadius: 8,
    fillEnabled: true,
    fillColor: th.bg,
    fillOpacity: 1,
    strokeEnabled: true,
    strokeColor: th.border,
    strokeWidth: 1.3,
    dashStyle: 'solid',
    shadowEnabled: false,
    shadowBlur: 0,
    shadowOffsetY: 0,
    shadowColor: 'rgba(0,0,0,0)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    stickyColor: colorId,
    noteTitle: opts?.title ?? 'Transfer Function',
    mathExpr: opts?.expr ?? 'H(s) = \\frac{1}{R C s + 1},   f_c = \\frac{1}{2 \\pi R C}',
    mathCaption: opts?.caption ?? 'First-order RC low-pass filter · −3 dB cutoff',
    fontSize: opts?.fontSize ?? 18,
    fontFamily: 'Georgia, serif',
    fontWeight: '600',
  };
}

/**
 * Generates an editable Engineering Lecture & Lab Notebook starter board on graph paper
 * showcasing code blocks, math equations, sticky notes, checklist, diagram box & freeform space.
 */
export function createEngineeringNotebookStarterItems(origin: { x: number; y: number }): {
  items: SketchCanvasItem[];
  title: string;
  accentColor: string;
} {
  const ox = Math.round(origin.x);
  const oy = Math.round(origin.y);

  const ab: SketchCanvasItem = {
    id: crypto.randomUUID(),
    name: 'Engineering Notebook — A4 Landscape',
    kind: 'artboard',
    x: ox,
    y: oy,
    width: 842,
    height: 595,
    rotation: 0,
    cornerRadius: 6,
    fillEnabled: true,
    fillColor: '#fcfdff',
    fillOpacity: 1,
    strokeEnabled: true,
    strokeColor: '#cbd5e1',
    strokeWidth: 1,
    dashStyle: 'solid',
    shadowEnabled: true,
    shadowBlur: 24,
    shadowOffsetY: 10,
    shadowColor: 'rgba(0,0,0,0.18)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    artboardGuides: {
      presetId: 'a4-landscape',
      bleedMm: 0,
      marginTop: 28,
      marginBottom: 28,
      marginLeft: 28,
      marginRight: 28,
      columns: 2,
      columnGutter: 18,
      rows: 2,
      rowGutter: 16,
      baselineStep: 14,
      showGuides: false,
      showBleed: false,
      showBaseline: false,
      snapToGuides: true,
    },
  };

  const titleBox = createQuickTextItem(ox + 28, oy + 22, {
    width: 520,
    height: 44,
    text: 'EE-304 Signals & Filters — Lab 4 Freeform Notes',
    color: '#1e1b4b',
    fontSize: 22,
    fontFamily: 'Inter, sans-serif',
    fontWeight: '700',
  });
  titleBox.name = 'Lecture Title';

  const mathCard = createMathBlockItem(ox + 28, oy + 80, {
    title: 'RC Low-Pass Filter',
    expr: 'H(s) = \\frac{1}{R C s + 1},   f_c = \\frac{1}{2 \\pi R C}',
    caption: 'R = 10 kΩ, C = 10 nF  →  fc ≈ 1.59 kHz (−3 dB)',
    colorId: 'lavender',
    width: 382,
    height: 112,
    fontSize: 17,
  });

  const codeCard = createCodeBlockItem(ox + 28, oy + 210, {
    language: 'python',
    title: 'bode_check.py',
    code:
      'import numpy as np\n\ndef rc_cutoff(r_ohm: float, c_farad: float) -> float:\n    return 1.0 / (2.0 * np.pi * r_ohm * c_farad)\n\nfc = rc_cutoff(10e3, 10e-9)\nprint(f"Cutoff fc = {fc:.1f} Hz")  # 1591.5 Hz',
    theme: 'dark',
    width: 382,
    height: 185,
    fontSize: 11.5,
  });

  const stickyCard = createStickyNoteItem(ox + 28, oy + 412, 'butter', {
    title: 'Exam & Lab Reminder',
    text: 'At f = fc, magnitude drops by −3.01 dB (0.707×) and phase lag hits −45°.\nPaste oscilloscope screenshots anytime with Ctrl+V!',
    width: 382,
    height: 152,
  });

  const checklistCard = createChecklistItem(ox + 432, oy + 80, {
    title: 'Lab 4 Checklist',
    colorId: 'mint',
    width: 382,
    height: 174,
  });

  const diagramFrame: SketchCanvasItem = {
    id: crypto.randomUUID(),
    name: 'Circuit / Oscilloscope Paste Zone',
    kind: 'image',
    x: ox + 432,
    y: oy + 272,
    width: 382,
    height: 292,
    rotation: 0,
    cornerRadius: 8,
    fillEnabled: true,
    fillColor: '#f1f5f9',
    fillOpacity: 1,
    strokeEnabled: true,
    strokeColor: '#94a3b8',
    strokeWidth: 1.2,
    dashStyle: 'dashed',
    shadowEnabled: false,
    shadowBlur: 0,
    shadowOffsetY: 0,
    shadowColor: 'rgba(0,0,0,0)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    imageMaskShape: 'rounded',
    imageFit: 'contain',
    imagePlaceholderLabel: 'PASTE SCREENSHOT (Ctrl+V) OR SKETCH HERE',
  };

  return {
    items: [ab, titleBox, mathCard, codeCard, stickyCard, checklistCard, diagramFrame],
    title: 'Engineering Lab Notebook',
    accentColor: '#4338ca',
  };
}
