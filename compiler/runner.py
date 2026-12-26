import json
import os
import shutil
import subprocess
import sys
import time

LANG = os.environ.get("RUNNER_LANG", "python")
TIMEOUT_SEC = float(os.environ.get("CASE_TIMEOUT_SEC", "2.0"))

CSHARP_PROJ = """<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>
"""

def compile_code():
    if LANG == "java":
        res = subprocess.run(
            ["javac", "-d", "/tmp", "/sandbox/Main.java"],
            capture_output=True, text=True, timeout=15
        )
        return res.returncode == 0, res.stderr, ["java", "-Xmx192m", "-cp", "/tmp", "Main"]
    if LANG == "csharp":
        proj_dir = "/tmp/csapp"
        out_dir = "/tmp/csout"
        os.makedirs(proj_dir, exist_ok=True)
        os.makedirs(out_dir, exist_ok=True)
        with open(os.path.join(proj_dir, "App.csproj"), "w", encoding="utf-8") as f:
            f.write(CSHARP_PROJ)
        shutil.copy("/sandbox/Program.cs", os.path.join(proj_dir, "Program.cs"))
        res = subprocess.run(
            [
                "dotnet", "build", proj_dir, "-c", "Release",
                "--nologo", "-v", "q", "--disable-build-servers",
                "-p:UseSharedCompilation=false", "-nr:false", "-o", out_dir,
            ],
            capture_output=True, text=True, timeout=30
        )
        err_msg = (res.stderr or "") + ("\n" + res.stdout if res.stdout else "")
        return res.returncode == 0, err_msg.strip(), ["dotnet", os.path.join(out_dir, "App.dll")]
    if LANG == "python":
        return True, "", ["python3", "/sandbox/solution.py"]
    return False, f"Unsupported language: {LANG}", []

def main():
    with open("/sandbox/cases.json", "r", encoding="utf-8") as f:
        cases = json.load(f)

    ok, compile_err, cmd = compile_code()
    if not ok:
        print(json.dumps({"compileError": compile_err[:4000], "results": []}))
        return

    results = []
    for case in cases:
        t0 = time.perf_counter()
        try:
            proc = subprocess.run(
                cmd,
                input=case.get("input", ""),
                capture_output=True,
                text=True,
                timeout=TIMEOUT_SEC,
            )
            elapsed_ms = int((time.perf_counter() - t0) * 1000)
            results.append({
                "stdout": proc.stdout[:8000],
                "stderr": proc.stderr[:4000],
                "exitCode": proc.returncode,
                "timedOut": False,
                "durationMs": elapsed_ms,
            })
        except subprocess.TimeoutExpired:
            elapsed_ms = int((time.perf_counter() - t0) * 1000)
            results.append({
                "stdout": "",
                "stderr": "Time Limit Exceeded",
                "exitCode": 124,
                "timedOut": True,
                "durationMs": elapsed_ms,
            })

    print(json.dumps({"compileError": None, "results": results}))

if __name__ == "__main__":
    main()
