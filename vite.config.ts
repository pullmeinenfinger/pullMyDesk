import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import JavaScriptObfuscator from 'javascript-obfuscator';

const host = process.env.TAURI_DEV_HOST;

function obfuscateAppChunks(): Plugin {
  return {
    name: 'pullmydesk-obfuscate-app-chunks',
    apply: 'build',
    generateBundle(_options, bundle) {
      // Opt-in via ENABLE_OBFUSCATION=1 (off by default for open-source dev/CI builds)
      if (process.env.ENABLE_OBFUSCATION !== '1') {
        return;
      }

      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type !== 'chunk' || !fileName.endsWith('.js')) {
          continue;
        }
        // Leave large third-party vendor chunks untouched to preserve performance
        // and avoid interfering with PDF.js / Tesseract.js internals.
        if (output.name.startsWith('vendor-') || fileName.includes('vendor-')) {
          continue;
        }

        const obfuscated = JavaScriptObfuscator.obfuscate(output.code, {
          compact: true,
          controlFlowFlattening: true,
          controlFlowFlatteningThreshold: 0.35,
          deadCodeInjection: false,
          debugProtection: false,
          disableConsoleOutput: false,
          identifierNamesGenerator: 'hexadecimal',
          ignoreImports: true,
          numbersToExpressions: true,
          renameGlobals: false,
          renameProperties: false,
          selfDefending: false,
          simplify: true,
          splitStrings: true,
          splitStringsChunkLength: 10,
          stringArray: true,
          stringArrayCallsTransform: true,
          stringArrayCallsTransformThreshold: 0.5,
          stringArrayEncoding: ['base64'],
          stringArrayRotate: true,
          stringArrayShuffle: true,
          stringArrayThreshold: 0.75,
          target: 'browser',
          unicodeEscapeSequence: false,
        });

        output.code = obfuscated.getObfuscatedCode();
      }
    },
  };
}

export default defineConfig(({ command }) => ({
  plugins: [react(), obfuscateAppChunks()],
  clearScreen: false,
  esbuild:
    command === 'build'
      ? {
          drop: ['debugger'],
          pure: ['console.log', 'console.debug', 'console.info'],
        }
      : undefined,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'esnext',
    },
  },
  build: {
    target: 'esnext',
    sourcemap: false,
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/app-[hash].js',
        chunkFileNames(chunkInfo) {
          if (chunkInfo.name.startsWith('vendor-')) {
            return 'assets/[name]-[hash].js';
          }
          return 'assets/c-[hash].js';
        },
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('pdfjs-dist')) return 'vendor-pdfjs';
            if (id.includes('@pdf-lib/fontkit')) return 'vendor-fontkit';
            if (id.includes('pdf-lib') || id.includes('@pdf-lib') || id.includes('pako')) {
              return 'vendor-pdflib';
            }
            if (id.includes('tesseract.js')) return 'vendor-ocr';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('react-dom') || id.includes('react/')) return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
}));
