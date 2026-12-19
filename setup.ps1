$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$PythonW = Join-Path $Root ".venv\Scripts\pythonw.exe"
$Launcher = Join-Path $Root "launcher.py"

if (-not (Test-Path $PythonW)) {
    Write-Error "Virtual environment not found at $PythonW"
}

# Register ytgrab:// custom URL protocol for the current user (no admin needed)
$RegBase = "HKCU:\Software\Classes\ytgrab"
New-Item -Path $RegBase -Force | Out-Null
Set-ItemProperty -Path $RegBase -Name "(Default)" -Value "URL:YTGrab Protocol"
New-ItemProperty -Path $RegBase -Name "URL Protocol" -Value "" -PropertyType String -Force | Out-Null

$CmdPath = "$RegBase\shell\open\command"
New-Item -Path $CmdPath -Force | Out-Null
Set-ItemProperty -Path $CmdPath -Name "(Default)" -Value "`"$PythonW`" `"$Launcher`" `"%1`""

# Package Firefox extension as an .xpi zip for convenience
$ExtDir = Join-Path $Root "firefox-extension"
$XpiOut = Join-Path $Root "ytgrab-firefox.xpi"
if (Test-Path $XpiOut) { Remove-Item $XpiOut -Force }
Compress-Archive -Path "$ExtDir\*" -DestinationPath "$Root\ytgrab-firefox.zip" -Force
Move-Item "$Root\ytgrab-firefox.zip" $XpiOut -Force

Write-Host "YTGrab setup complete!" -ForegroundColor Green
Write-Host "1. Registered ytgrab:// protocol handler in HKCU."
Write-Host "2. Packaged Firefox extension at: $XpiOut"
Write-Host "3. To load the extension in Firefox: open about:debugging#/runtime/this-firefox -> Load Temporary Add-on -> select $ExtDir\manifest.json"
Write-Host "   (Or install $Root\userscript\ytgrab.user.js in Violentmonkey / Tampermonkey for permanent use.)"
