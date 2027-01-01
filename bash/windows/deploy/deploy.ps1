# SPDX-License-Identifier: MIT
# Copyright (c) 2026 sander

<#
SSO-UI 一键部署脚本（Windows 10 / PowerShell 5.1）
静态文件由内置 Node 服务托管，并将 /am、/sso 反向代理到后端。
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [ValidateSet('install', 'start', 'stop', 'restart', 'status', 'uninstall', 'help')]
    [string]$Action = 'install',

    [string]$InstallDir = 'C:\sso-ui',
    [string]$Dist = '',
    [int]$Port = 8688,
    [string]$ApiHost = '127.0.0.1',
    [int]$ApiPort = 6577,
    [string]$SsoHost = '127.0.0.1',
    [int]$SsoPort = 8443,
    [string]$InternalToken = '',
    [string]$Profile = 'dev',
    [string]$NodeExe = '',
    [switch]$Build,
    [switch]$NoStart,
    [switch]$Purge,
    [switch]$Yes
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0

$AppName = 'sso-ui'
$ProjectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..'))
$InstallDir = [IO.Path]::GetFullPath($InstallDir)
$LogDir = Join-Path $InstallDir 'logs'
$PidFile = Join-Path $InstallDir ($AppName + '.pid')
$StateFile = Join-Path $InstallDir 'deploy.json'
$ServerScript = Join-Path $InstallDir 'server.mjs'
$ServerConfig = Join-Path $InstallDir 'server.json'

function Fail([string]$Message) {
    Write-Host "错误: $Message" -ForegroundColor Red
    exit 1
}

function Info([string]$Message) {
    Write-Host "==> $Message"
}

function Show-Usage {
    Write-Host @'
SSO-UI 一键部署脚本（Windows 10）

用法:
  .\deploy.ps1 -Action <install|start|stop|restart|status|uninstall|help> [options]

常用参数:
  -InstallDir PATH     安装目录，默认 C:\sso-ui
  -Dist PATH           指定 dist 目录；默认项目根目录下的 dist
  -Build               部署前执行 npm run build:<Profile>
  -Profile NAME        构建 profile，默认 dev
  -Port PORT           监听端口，默认 8688
  -ApiHost HOST        AM 后端地址，默认 127.0.0.1
  -ApiPort PORT        AM 后端端口，默认 6577
  -SsoHost HOST        SSO 后端地址，默认 127.0.0.1
  -SsoPort PORT        SSO 后端端口，默认 8443
  -InternalToken T     AM 内部接口令牌（可选；环境变量 AM_INTERNAL_TOKEN 兜底，
                       两者都没有时复用 server.json 中已有的令牌）
  -NodeExe PATH        指定 node.exe；默认读取 PATH
  -NoStart             安装后不启动
  -Purge               卸载时删除安装目录和日志
  -Yes                 卸载时跳过确认

示例:
  .\deploy.ps1 -Action install
  .\deploy.ps1 -Action install -InstallDir G:\tmp\sso-ui -Port 19888 -ApiPort 16577 -SsoPort 18443
  .\deploy.ps1 -Action status -InstallDir G:\tmp\sso-ui
  .\deploy.ps1 -Action uninstall -InstallDir G:\tmp\sso-ui -Purge -Yes

说明:
  本脚本只创建后台进程和 PID 文件，不修改注册表、服务或计划任务。
  内部令牌也可通过环境变量 AM_INTERNAL_TOKEN 提供；两者都没有时会复用
  server.json 中已有的令牌，避免 -Build 重装后丢失 /am/ 鉴权头。
'@
}

function Write-TextFile([string]$Path, [string]$Text) {
    $parent = Split-Path -Parent $Path
    if ($parent -and -not (Test-Path -LiteralPath $parent)) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }
    $enc = New-Object System.Text.UTF8Encoding($false)
    [IO.File]::WriteAllText($Path, $Text, $enc)
}

function Test-TcpPort([string]$TargetHost, [int]$TargetPort) {
    $client = New-Object Net.Sockets.TcpClient
    try {
        $iar = $client.BeginConnect($TargetHost, $TargetPort, $null, $null)
        if (-not $iar.AsyncWaitHandle.WaitOne(800, $false)) { return $false }
        $client.EndConnect($iar)
        return $true
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

function Get-State {
    if (-not (Test-Path -LiteralPath $StateFile)) {
        Fail "未找到部署状态文件: $StateFile（请先执行 install）"
    }
    return (Get-Content -LiteralPath $StateFile -Raw | ConvertFrom-Json)
}

function Get-ProcessCommandLine([int]$ProcessId) {
    try {
        $p = Get-CimInstance Win32_Process -Filter ("ProcessId=" + $ProcessId) -ErrorAction SilentlyContinue
        if ($p) { return [string]$p.CommandLine }
    } catch {
        return ''
    }
    return ''
}

function Get-RunningProcessId {
    if (-not (Test-Path -LiteralPath $PidFile)) { return $null }
    $raw = (Get-Content -LiteralPath $PidFile -Raw).Trim()
    if (-not $raw) { return $null }
    $procId = 0
    if (-not [int]::TryParse($raw, [ref]$procId)) { return $null }
    $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
    if (-not $p) { return $null }
    $cmdLine = Get-ProcessCommandLine $procId
    if ($cmdLine -and ($cmdLine -notlike ('*' + $InstallDir + '*')) -and ($cmdLine -notlike '*server.mjs*')) {
        Write-Host "警告: PID $procId 不是本部署进程，忽略 PID 文件" -ForegroundColor Yellow
        return $null
    }
    return $procId
}

function Resolve-NodeExe {
    if ($NodeExe) {
        if (-not (Test-Path -LiteralPath $NodeExe)) { Fail "node.exe 不存在: $NodeExe" }
        return (Resolve-Path -LiteralPath $NodeExe).Path
    }
    $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
    if (-not $cmd) { Fail '未找到 node.exe，请安装 Node.js 18+ 或使用 -NodeExe 指定' }
    $item = Get-Item -LiteralPath $cmd.Path -Force -ErrorAction SilentlyContinue
    if ($item -and $item.Target) {
        $target = [string]($item.Target | Select-Object -First 1)
        if ($target -and (Test-Path -LiteralPath $target)) { return $target }
    }
    return $cmd.Path
}

function Invoke-NpmBuild {
    $npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (-not $npmCmd) { $npmCmd = Get-Command npm -ErrorAction SilentlyContinue }
    if (-not $npmCmd) { Fail '未找到 npm，无法构建；请安装 Node.js 18+ 或直接提供 -Dist' }
    Push-Location $ProjectRoot
    try {
        $nodeModules = Join-Path $ProjectRoot 'node_modules'
        $lockFile = Join-Path $ProjectRoot 'package-lock.json'
        if (-not (Test-Path -LiteralPath $nodeModules)) {
            if (Test-Path -LiteralPath $lockFile) {
                Info '安装前端依赖（npm ci）'
                & $npmCmd.Path ci | Out-Host
            } else {
                Info '安装前端依赖（npm install）'
                & $npmCmd.Path install | Out-Host
            }
            if ($LASTEXITCODE -ne 0) { Fail "npm 依赖安装失败，退出码 $LASTEXITCODE" }
        }
        Info "构建前端（npm run build:$Profile）"
        & $npmCmd.Path run ("build:" + $Profile) | Out-Host
        if ($LASTEXITCODE -ne 0) { Fail "前端构建失败，退出码 $LASTEXITCODE" }
    } finally {
        Pop-Location
    }
}

function Resolve-DistPath {
    if ($Dist) {
        if (-not (Test-Path -LiteralPath $Dist)) { Fail "dist 目录不存在: $Dist" }
        $resolved = (Resolve-Path -LiteralPath $Dist).Path
    } else {
        $resolved = Join-Path $ProjectRoot 'dist'
        if ($Build -or -not (Test-Path -LiteralPath $resolved)) {
            Invoke-NpmBuild
        }
    }
    if (-not (Test-Path -LiteralPath (Join-Path $resolved 'index.html'))) {
        Fail "dist 无效，缺少 index.html: $resolved"
    }
    return $resolved
}

function Backup-Current {
    $stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
    $dir = Join-Path $InstallDir ('backup\' + $stamp)
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    $distDir = Join-Path $InstallDir 'dist'
    if (Test-Path -LiteralPath $distDir) {
        Copy-Item -LiteralPath $distDir -Destination (Join-Path $dir 'dist') -Recurse -Force
    }
    foreach ($f in @($ServerConfig, $StateFile)) {
        if (Test-Path -LiteralPath $f) {
            Copy-Item -LiteralPath $f -Destination $dir -Force
        }
    }
    Info "已备份到 $dir"
}

function Resolve-InternalToken {
    # 优先级：-InternalToken > 环境变量 > 已有 server.json 中的令牌
    $token = $InternalToken
    if (-not $token) { $token = [string]$env:AM_INTERNAL_TOKEN }
    if (-not $token -and (Test-Path -LiteralPath $ServerConfig)) {
        try {
            $existing = Get-Content -LiteralPath $ServerConfig -Raw | ConvertFrom-Json
            $routesProp = $existing.PSObject.Properties['routes']
            if ($routesProp -and $routesProp.Value) {
                $amRoute = @($routesProp.Value) | Where-Object { $_ -and $_.prefix -eq '/am/' } | Select-Object -First 1
                if ($amRoute) {
                    $headersProp = $amRoute.PSObject.Properties['headers']
                    if ($headersProp -and $headersProp.Value) {
                        $tokenProp = $headersProp.Value.PSObject.Properties['X-Internal-Token']
                        if ($tokenProp) { $token = [string]$tokenProp.Value }
                    }
                }
            }
            if ($token) { Info '复用 server.json 中已有的内部令牌' }
        } catch {
            Info "警告: 读取已有 server.json 失败，未复用内部令牌: $($_.Exception.Message)"
        }
    }
    # 令牌会写入 server.json 与请求头：只允许可打印 ASCII，
    # 拒绝 CR/LF（header 注入）与其它控制字符（https.request 会直接抛错）
    if ($token -and ($token -match '[^\x21-\x7E]')) {
        Fail 'InternalToken 含非法字符（只允许可打印 ASCII，不能含空白/换行/控制字符）'
    }
    return $token
}

function Write-ServerConfig {
    # 内部令牌只在服务端注入 /am/ 转发，前端产物不携带
    # 无论令牌来自参数、环境变量还是已有 server.json，都必须经过同一套校验（含 header 注入字符）
    # 浏览器侧前缀仍为 /am/，上游 IAM 的 context-path 已改为 /iam：
    # stripPrefix 剥掉 /am，target 带 /iam 基路径，最终转发到 /iam/api/...
    $InternalToken = Resolve-InternalToken
    $amRoute = [ordered]@{ prefix = '/am/'; target = ('http://' + $ApiHost + ':' + $ApiPort + '/iam'); stripPrefix = $true }
    if ($InternalToken) {
        $amRoute['headers'] = [ordered]@{ 'X-Internal-Token' = $InternalToken }
    }
    $routes = @(
        $amRoute,
        [ordered]@{ prefix = '/sso/'; target = ('http://' + $SsoHost + ':' + $SsoPort); stripPrefix = $true }
    )
    $cfg = [ordered]@{
        host   = '0.0.0.0'
        port   = $Port
        root   = (Join-Path $InstallDir 'dist')
        routes = $routes
    }
    Write-TextFile $ServerConfig ($cfg | ConvertTo-Json -Depth 6)
}

function Show-LogTail {
    $outLog = Join-Path $LogDir ($AppName + '.out.log')
    $errLog = Join-Path $LogDir ($AppName + '.err.log')
    foreach ($f in @($errLog, $outLog)) {
        if (Test-Path -LiteralPath $f) {
            Write-Host "--- $f (最后 40 行) ---"
            Get-Content -LiteralPath $f -Tail 40
        }
    }
}

function Start-App {
    $state = Get-State
    $running = Get-RunningProcessId
    if ($running) {
        Info "已在运行，PID $running"
        return
    }
    $effectivePort = [int]$state.Port
    if (Test-TcpPort -TargetHost '127.0.0.1' -TargetPort $effectivePort) {
        Fail "端口 $effectivePort 已被其他进程占用"
    }
    $nodePath = [string]$state.NodeExe
    if (-not (Test-Path -LiteralPath $nodePath)) { Fail "node.exe 不存在: $nodePath" }
    if (-not (Test-Path -LiteralPath $state.ServerScript)) { Fail "server.mjs 不存在: $($state.ServerScript)" }
    New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
    $outLog = Join-Path $LogDir ($AppName + '.out.log')
    $errLog = Join-Path $LogDir ($AppName + '.err.log')
    $nodeArgs = @(('"' + [string]$state.ServerScript + '"'), '--config', ('"' + [string]$state.ServerConfig + '"'))
    Info "启动 $AppName（端口 $effectivePort）"
    $proc = Start-Process -FilePath $nodePath -ArgumentList $nodeArgs -WorkingDirectory $InstallDir `
        -RedirectStandardOutput $outLog -RedirectStandardError $errLog -WindowStyle Hidden -PassThru
    Set-Content -LiteralPath $PidFile -Value $proc.Id -Encoding ASCII
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Seconds 1
        $p = Get-Process -Id $proc.Id -ErrorAction SilentlyContinue
        if (-not $p) {
            Show-LogTail
            Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
            Fail '进程已退出，启动失败'
        }
        if (Test-TcpPort -TargetHost '127.0.0.1' -TargetPort $effectivePort) {
            Info "已启动，PID $($proc.Id)，端口 $effectivePort"
            return
        }
    }
    Show-LogTail
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
    Fail "端口 $effectivePort 在 40 秒内未监听"
}

function Stop-App {
    $procId = Get-RunningProcessId
    if (-not $procId) {
        Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
        Info '未运行'
        return
    }
    Info "停止 PID $procId"
    Stop-Process -Id $procId -ErrorAction SilentlyContinue
    try { Wait-Process -Id $procId -Timeout 15 -ErrorAction Stop } catch { }
    if (Get-Process -Id $procId -ErrorAction SilentlyContinue) {
        Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
    }
    Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
    Info '已停止'
}

function Invoke-Install {
    New-Item -ItemType Directory -Path $InstallDir, $LogDir -Force | Out-Null
    $resolvedDist = Resolve-DistPath
    $nodePath = Resolve-NodeExe

    if (Get-RunningProcessId) { Stop-App }
    Backup-Current

    $targetDist = Join-Path $InstallDir 'dist'
    if ($resolvedDist -eq $targetDist) { Fail '指定的 -Dist 与安装目录下的 dist 相同，删除后会无内容可复制' }
    if (Test-Path -LiteralPath $targetDist) {
        Remove-Item -LiteralPath $targetDist -Recurse -Force
    }
    New-Item -ItemType Directory -Path $targetDist -Force | Out-Null
    Copy-Item -Path (Join-Path $resolvedDist '*') -Destination $targetDist -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'server.mjs') -Destination $ServerScript -Force
    Write-ServerConfig

    $state = [ordered]@{
        AppName      = $AppName
        InstallDir   = $InstallDir
        Port         = $Port
        ApiHost      = $ApiHost
        ApiPort      = $ApiPort
        SsoHost      = $SsoHost
        SsoPort      = $SsoPort
        NodeExe      = $nodePath
        ServerScript = $ServerScript
        ServerConfig = $ServerConfig
        LogDir       = $LogDir
    }
    Write-TextFile $StateFile ($state | ConvertTo-Json -Depth 4)
    Info "已部署静态文件: $targetDist"
    Info "代理: /am/ -> http://${ApiHost}:${ApiPort}/iam  /sso/ -> http://${SsoHost}:${SsoPort}"

    if (-not $NoStart) {
        Start-App
    } else {
        Info '已跳过启动（-NoStart）'
    }
}

function Show-Status {
    $effectivePort = $Port
    if (Test-Path -LiteralPath $StateFile) {
        $state = Get-State
        $effectivePort = [int]$state.Port
    }
    $procId = Get-RunningProcessId
    Write-Host "安装目录: $InstallDir"
    Write-Host "端口: $effectivePort"
    if ($procId) { Write-Host "进程: 运行中 (PID $procId)" } else { Write-Host "进程: 未运行" }
    if (Test-TcpPort -TargetHost '127.0.0.1' -TargetPort $effectivePort) {
        Write-Host "端口 $effectivePort : 监听中"
    } else {
        Write-Host "端口 $effectivePort : 未监听"
    }
}

function Invoke-Uninstall {
    if (-not $Yes) {
        $answer = Read-Host "确认卸载 $AppName（$InstallDir）？[y/N]"
        if ($answer -notmatch '^[Yy]$') { Write-Host '已取消'; return }
    }
    Stop-App
    if ($Purge) {
        Info '删除安装目录和日志'
        if (Test-Path -LiteralPath $InstallDir) {
            Remove-Item -LiteralPath $InstallDir -Recurse -Force
        }
    } else {
        Backup-Current
        Info '删除程序文件，保留日志和备份'
        foreach ($f in @($ServerScript, $ServerConfig, $StateFile, $PidFile)) {
            Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue
        }
        $distDir = Join-Path $InstallDir 'dist'
        if (Test-Path -LiteralPath $distDir) {
            Remove-Item -LiteralPath $distDir -Recurse -Force
        }
    }
    Info '卸载完成'
}

switch ($Action) {
    'install'   { Invoke-Install }
    'start'     { Start-App }
    'stop'      { Stop-App }
    'restart'   { Stop-App; Start-App }
    'status'    { Show-Status }
    'uninstall' { Invoke-Uninstall }
    'help'      { Show-Usage }
}
