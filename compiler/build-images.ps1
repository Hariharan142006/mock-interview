# Builds all 3 isolated compiler sandbox Docker images (No Judge0)
$languages = @("java", "python", "csharp")
foreach ($lang in $languages) {
    Write-Host "Building mock-runner-$lang..."
    Copy-Item -Path "$PSScriptRoot\runner.py" -Destination "$PSScriptRoot\$lang\runner.py" -Force
    docker build -t "mock-runner-$lang`:latest" "$PSScriptRoot\$lang"
    Remove-Item -Path "$PSScriptRoot\$lang\runner.py" -Force
}
Write-Host "All 3 compiler images built."
