/* eslint-disable no-undef */
const PYODIDE_VERSION = '0.26.4';
const LOCAL_PYODIDE_BASE = `${self.location.origin}/vendor/pyodide/`;
const PYODIDE_CDN_BASE = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

let pyodideInstance = null;
let pyodideLoadingPromise = null;

async function ensurePyodide() {
  if (pyodideInstance) return pyodideInstance;
  if (!pyodideLoadingPromise) {
    pyodideLoadingPromise = (async () => {
      let baseUrl = PYODIDE_CDN_BASE;
      try {
        const localProbe = await fetch(`${LOCAL_PYODIDE_BASE}pyodide.js`, { method: 'HEAD' });
        if (localProbe.ok) {
          baseUrl = LOCAL_PYODIDE_BASE;
        }
      } catch {
        // Use CDN if local /vendor/pyodide bundle is not present
      }
      importScripts(`${baseUrl}pyodide.js`);
      const inst = await loadPyodide({ indexURL: baseUrl });
      pyodideInstance = inst;
      return inst;
    })().catch((err) => {
      pyodideLoadingPromise = null;
      throw err;
    });
  }
  return pyodideLoadingPromise;
}

self.onmessage = async (event) => {
  const { id, type, code, cases } = event.data || {};
  try {
    const pyodide = await ensurePyodide();
    if (type === 'warm') {
      self.postMessage({ id, ok: true });
      return;
    }

    pyodide.globals.set('__user_code__', String(code || ''));
    pyodide.globals.set('__cases_json__', JSON.stringify(cases || []));

    const jsonOut = await pyodide.runPythonAsync(`
import io
import json
import sys
import time
import traceback

cases = json.loads(__cases_json__)
user_code = __user_code__
compile_error = None
compiled = None

try:
    compiled = compile(user_code, "solution.py", "exec")
except SyntaxError:
    compile_error = traceback.format_exc(limit=3)
except Exception:
    compile_error = traceback.format_exc(limit=3)

if compile_error is not None:
    result_payload = {"compileError": compile_error[:4000], "results": []}
else:
    results = []
    for case in cases:
        t0 = time.perf_counter()
        stdin_buf = io.StringIO(case.get("input", ""))
        stdout_buf = io.StringIO()
        stderr_buf = io.StringIO()
        old_stdin, old_stdout, old_stderr = sys.stdin, sys.stdout, sys.stderr
        exit_code = 0
        try:
            sys.stdin = stdin_buf
            sys.stdout = stdout_buf
            sys.stderr = stderr_buf
            ns = {"__name__": "__main__"}
            exec(compiled, ns, ns)
        except SystemExit as se:
            code_val = se.code
            exit_code = int(code_val) if isinstance(code_val, int) else (0 if code_val is None else 1)
        except Exception:
            exit_code = 1
            traceback.print_exc(file=stderr_buf)
        finally:
            sys.stdin, sys.stdout, sys.stderr = old_stdin, old_stdout, old_stderr
        duration_ms = int((time.perf_counter() - t0) * 1000)
        results.append({
            "stdout": stdout_buf.getvalue()[:8000],
            "stderr": stderr_buf.getvalue()[:4000],
            "exitCode": exit_code,
            "timedOut": False,
            "durationMs": duration_ms,
        })
    result_payload = {"compileError": None, "results": results}

json.dumps(result_payload)
`);

    self.postMessage({ id, ok: true, payload: JSON.parse(jsonOut) });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
