param(
  [string]$ConfigPath = "",
  [int]$ParentPid = 0,
  [string]$InstallerPath = "",
  [string]$InstallDir = "",
  [string]$AppExe = "",
  [string]$LogoPath = "",
  [string]$FromVersion = "0.0.0",
  [string]$ToVersion = "0.0.0",
  [string]$Lang = "en",
  [switch]$PreviewOnly
)

$ErrorActionPreference = "SilentlyContinue"

$cfgDir = if ($ConfigPath) { Split-Path -Parent $ConfigPath } else { Join-Path $env:TEMP "poe2-companion-updater-ui" }
$logFile = Join-Path $cfgDir "last-update.log"
function Write-UpdLog([string]$msg) {
  try {
    if ($cfgDir -and (Test-Path -LiteralPath $cfgDir)) {
      "$(Get-Date -Format 'HH:mm:ss') $msg" | Out-File -LiteralPath $logFile -Encoding UTF8 -Append
    }
  } catch {}
}

if ($ConfigPath -and (Test-Path -LiteralPath $ConfigPath)) {
  try {
    $cfg = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($null -ne $cfg.parentPid)   { $ParentPid = [int]$cfg.parentPid }
    if ($cfg.installerPath)         { $InstallerPath = [string]$cfg.installerPath }
    if ($cfg.installDir)            { $InstallDir = [string]$cfg.installDir }
    if ($cfg.appExe)                { $AppExe = [string]$cfg.appExe }
    if ($cfg.logoPath)              { $LogoPath = [string]$cfg.logoPath }
    if ($cfg.fromVersion)           { $FromVersion = [string]$cfg.fromVersion }
    if ($cfg.toVersion)             { $ToVersion = [string]$cfg.toVersion }
    if ($cfg.lang)                  { $Lang = [string]$cfg.lang }
    if ($cfg.previewOnly -eq $true) { $PreviewOnly = $true }
  } catch {
    Write-UpdLog "Config read error: $($_.Exception.Message)"
  }
}

Write-UpdLog "Updater started (from=$FromVersion to=$ToVersion pid=$ParentPid dir=$InstallDir)"

Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase

$arrowChar = [char]0x2192
$isTr = ($Lang -eq "tr")
$txtEyebrow  = if ($isTr) { "POE2 ASHMARK · GÜNCELLEME MERKEZİ" } else { "POE2 ASHMARK · UPDATER" }
$txtHeader   = "v$($FromVersion.TrimStart('v'))  $arrowChar  v$($ToVersion.TrimStart('v'))"
$txtStepWait = if ($isTr) { "Uygulama kapatılıyor ve dosyalar hazırlanıyor…" } else { "Closing app and preparing update files…" }
$txtStepInst = if ($isTr) { "Yeni sürüm sessizce uygulanıyor…" } else { "Applying update silently in-place…" }
$txtStepDone = if ($isTr) { "Güncelleme tamamlandı, PoE2 Ashmark başlatılıyor…" } else { "Update complete, launching PoE2 Ashmark…" }
$txtFooter   = if ($isTr) { "Setup sihirbazı olmadan doğrudan güncellenir" } else { "Seamless in-place update · no Setup wizard" }
$txtRetry    = if ($isTr) { "Tekrar Dene" } else { "Retry" }
$txtClose    = if ($isTr) { "Kapat" } else { "Close" }

[xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="PoE2 Ashmark Updater"
        Width="460" Height="232"
        WindowStartupLocation="CenterScreen"
        WindowStyle="None"
        AllowsTransparency="True"
        Background="Transparent"
        Topmost="True"
        ResizeMode="NoResize"
        ShowInTaskbar="True">
  <Border CornerRadius="5" BorderThickness="1" Padding="20">
    <Border.BorderBrush>
      <SolidColorBrush Color="#394147" Opacity="1"/>
    </Border.BorderBrush>
    <Border.Background>
      <LinearGradientBrush StartPoint="0,0" EndPoint="0,1">
        <GradientStop Color="#23272C" Offset="0"/>
        <GradientStop Color="#1B2023" Offset="1"/>
      </LinearGradientBrush>
    </Border.Background>
    <Grid>
      <Grid.RowDefinitions>
        <RowDefinition Height="Auto"/>
        <RowDefinition Height="Auto"/>
        <RowDefinition Height="*"/>
        <RowDefinition Height="Auto"/>
      </Grid.RowDefinitions>

      <Grid Grid.Row="0" Margin="0,0,0,14">
        <Grid.ColumnDefinitions>
          <ColumnDefinition Width="Auto"/>
          <ColumnDefinition Width="*"/>
          <ColumnDefinition Width="Auto"/>
        </Grid.ColumnDefinitions>
        <Border Grid.Column="0" Width="40" Height="40" CornerRadius="5" Background="#121819" BorderBrush="#394147" BorderThickness="1" Padding="4" Margin="0,0,12,0">
          <Image x:Name="LogoImg" Stretch="Uniform"/>
        </Border>
        <StackPanel Grid.Column="1" VerticalAlignment="Center">
          <TextBlock x:Name="EyebrowText" FontSize="10" FontWeight="Bold" Foreground="#C4D0D6" FontFamily="Segoe UI"/>
          <TextBlock x:Name="TitleText" FontSize="16" FontWeight="Bold" Foreground="#E8ECEE" Margin="0,2,0,0" FontFamily="Segoe UI"/>
        </StackPanel>
        <TextBlock Grid.Column="2" x:Name="PctText" FontSize="14" FontWeight="Bold" Foreground="#E1C27B" VerticalAlignment="Center" FontFamily="Segoe UI"/>
      </Grid>

      <TextBlock Grid.Row="1" x:Name="StatusText" FontSize="12.5" Foreground="#C4CDD2" TextWrapping="Wrap" Margin="0,0,0,12" FontFamily="Segoe UI"/>

      <StackPanel Grid.Row="2" VerticalAlignment="Top">
        <Border Height="10" CornerRadius="4" Background="#111517" BorderBrush="#394147" BorderThickness="1" ClipToBounds="True">
          <Border x:Name="ProgressFill" Height="8" HorizontalAlignment="Left" CornerRadius="3" Width="20">
            <Border.Background>
              <LinearGradientBrush StartPoint="0,0" EndPoint="1,0">
                <GradientStop Color="#97A7B1" Offset="0"/>
                <GradientStop Color="#D1DADF" Offset="1"/>
              </LinearGradientBrush>
            </Border.Background>
          </Border>
        </Border>
        <StackPanel x:Name="ErrorActions" Orientation="Horizontal" HorizontalAlignment="Right" Margin="0,12,0,0" Visibility="Collapsed">
          <Button x:Name="RetryBtn" Content="Retry" Padding="12,5" Margin="0,0,8,0" Background="#B4C1C9" Foreground="#101518" FontWeight="Bold" BorderThickness="0" Cursor="Hand" FontFamily="Segoe UI"/>
          <Button x:Name="CloseBtn" Content="Close" Padding="12,5" Background="#191E21" Foreground="#E8ECEE" FontWeight="SemiBold" BorderBrush="#4C5961" BorderThickness="1" Cursor="Hand" FontFamily="Segoe UI"/>
        </StackPanel>
      </StackPanel>

      <TextBlock Grid.Row="3" x:Name="FooterText" FontSize="10.5" Foreground="#A3AFB6" VerticalAlignment="Bottom" FontFamily="Segoe UI"/>
    </Grid>
  </Border>
</Window>
"@

$reader = New-Object System.Xml.XmlNodeReader $xaml
$window = [Windows.Markup.XamlReader]::Load($reader)

$logoImg      = $window.FindName("LogoImg")
$eyebrowEl    = $window.FindName("EyebrowText")
$titleEl      = $window.FindName("TitleText")
$pctEl        = $window.FindName("PctText")
$statusEl     = $window.FindName("StatusText")
$progressFill = $window.FindName("ProgressFill")
$errorActions = $window.FindName("ErrorActions")
$retryBtn     = $window.FindName("RetryBtn")
$closeBtn     = $window.FindName("CloseBtn")
$footerEl     = $window.FindName("FooterText")

$eyebrowEl.Text = $txtEyebrow
$titleEl.Text   = $txtHeader
$statusEl.Text  = if ($PreviewOnly) { $txtStepInst } else { $txtStepWait }
$footerEl.Text  = $txtFooter
$retryBtn.Content = $txtRetry
$closeBtn.Content = $txtClose

if ($LogoPath -and (Test-Path -LiteralPath $LogoPath)) {
  $bmp = New-Object System.Windows.Media.Imaging.BitmapImage
  $bmp.BeginInit()
  $bmp.UriSource = New-Object System.Uri($LogoPath)
  $bmp.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
  $bmp.EndInit()
  $logoImg.Source = $bmp
}

$window.Add_MouseLeftButtonDown({
  try { $window.DragMove() } catch {}
})

$trackWidth = 418.0
$script:pct = if ($PreviewOnly) { 64.0 } else { 8.0 }
$script:stage = if ($PreviewOnly) { "preview" } else { "wait-parent" }
$script:waitTicks = 0
$script:instProc = $null
$script:elevatedRetryTried = $false

function Set-ProgressUi([double]$val, [string]$msg) {
  $script:pct = [Math]::Max(0.0, [Math]::Min(100.0, $val))
  $pctEl.Text = "$([Math]::Round($script:pct))%"
  $progressFill.Width = [Math]::Max(8.0, ($trackWidth * ($script:pct / 100.0)))
  if ($msg) { $statusEl.Text = $msg }
}

function Test-DirWritable([string]$dirPath) {
  if (-not $dirPath -or -not (Test-Path -LiteralPath $dirPath)) { return $false }
  $probe = Join-Path $dirPath ".poe2-upd-test-$([Guid]::NewGuid().ToString('N').Substring(0,8))"
  try {
    [IO.File]::WriteAllText($probe, "ok")
    Remove-Item -LiteralPath $probe -Force -ErrorAction SilentlyContinue
    return $true
  } catch {
    return $false
  }
}

function Start-SilentInstaller([bool]$useElevation) {
  $argsList = "/S --updated"
  if ($InstallDir) {
    # NSIS requires /D= to be last and strictly WITHOUT quotes even when path contains spaces
    $cleanDir = $InstallDir.TrimEnd('\')
    $argsList = "/S --updated /D=$cleanDir"
  }
  Write-UpdLog "Launching installer: $InstallerPath $argsList (elevate=$useElevation)"
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $InstallerPath
  $psi.Arguments = $argsList
  $psi.UseShellExecute = $true
  $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
  if ($useElevation) { $psi.Verb = "runas" }
  return [System.Diagnostics.Process]::Start($psi)
}

$timer = New-Object System.Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(120)

$retryBtn.Add_Click({
  $script:elevatedRetryTried = $true
  try {
    $script:instProc = Start-SilentInstaller $true
    $script:stage = "installing"
    $errorActions.Visibility = [System.Windows.Visibility]::Collapsed
    Set-ProgressUi 35 $txtStepInst
    $timer.Start()
  } catch {
    Write-UpdLog "Retry failed: $($_.Exception.Message)"
    $statusEl.Text = if ($isTr) { "Kurulum başlatılamadı: $($_.Exception.Message)" } else { "Failed to start update: $($_.Exception.Message)" }
  }
})

$closeBtn.Add_Click({
  $timer.Stop()
  $window.Close()
})

$timer.Add_Tick({
  if ($script:stage -eq "preview") {
    Set-ProgressUi 64 $txtStepInst
    return
  }

  if ($script:stage -eq "wait-parent") {
    $script:waitTicks++
    $parentAlive = $false
    if ($ParentPid -gt 0) {
      $parentAlive = [bool](Get-Process -Id $ParentPid -ErrorAction SilentlyContinue)
    }
    if (-not $parentAlive -or $script:waitTicks -gt 75) {
      Write-UpdLog "Parent exited (ticks=$($script:waitTicks))"
      $script:stage = "launch-silent"
      Set-ProgressUi 24 $txtStepInst
    } else {
      Set-ProgressUi ([Math]::Min(22.0, 8.0 + $script:waitTicks * 0.4)) $txtStepWait
    }
    return
  }

  if ($script:stage -eq "launch-silent") {
    if (-not $InstallerPath -or -not (Test-Path -LiteralPath $InstallerPath)) {
      $timer.Stop()
      Write-UpdLog "Missing installer at $InstallerPath"
      $statusEl.Text = if ($isTr) { "Güncelleme dosyası bulunamadı." } else { "Update package not found." }
      $errorActions.Visibility = [System.Windows.Visibility]::Visible
      return
    }
    try {
      $writable = Test-DirWritable $InstallDir
      $script:instProc = Start-SilentInstaller (-not $writable)
      $script:stage = "installing"
      Set-ProgressUi 30 $txtStepInst
    } catch {
      $timer.Stop()
      Write-UpdLog "Launch error: $($_.Exception.Message)"
      $statusEl.Text = if ($isTr) { "Güncelleme başlatılamadı. Tekrar deneyin." } else { "Could not launch silent installer. Please retry." }
      $errorActions.Visibility = [System.Windows.Visibility]::Visible
    }
    return
  }

  if ($script:stage -eq "installing") {
    if ($script:instProc -and $script:instProc.HasExited) {
      $code = $script:instProc.ExitCode
      Write-UpdLog "Installer exited with code=$code"
      if ($code -eq 0) {
        Set-ProgressUi 100 $txtStepDone
        $script:stage = "done"
        $script:waitTicks = 0
      } elseif (-not $script:elevatedRetryTried) {
        $script:elevatedRetryTried = $true
        try {
          $script:instProc = Start-SilentInstaller $true
          Set-ProgressUi 42 $txtStepInst
        } catch {
          $timer.Stop()
          $statusEl.Text = if ($isTr) { "Yönetici izni reddedildi veya kurulum başarısız oldu (Kod: $code)." } else { "Update elevation cancelled or failed (Code: $code)." }
          $errorActions.Visibility = [System.Windows.Visibility]::Visible
        }
      } else {
        $timer.Stop()
        $statusEl.Text = if ($isTr) { "Güncelleme tamamlanamadı (Kod: $code)." } else { "Update could not complete (Exit code: $code)." }
        $errorActions.Visibility = [System.Windows.Visibility]::Visible
      }
      return
    }
    $nextPct = if ($script:pct -lt 70) { $script:pct + 1.4 } else { [Math]::Min(93.0, $script:pct + 0.35) }
    Set-ProgressUi $nextPct "$txtStepInst ($([Math]::Round($nextPct))%)"
    return
  }

  if ($script:stage -eq "done") {
    $script:waitTicks++
    if ($script:waitTicks -eq 2) {
      $launchExe = if ($AppExe -and (Test-Path -LiteralPath $AppExe)) { $AppExe }
        elseif ($InstallDir -and (Test-Path -LiteralPath (Join-Path $InstallDir "PoE2 Ashmark.exe"))) { Join-Path $InstallDir "PoE2 Ashmark.exe" }
        elseif ($InstallDir -and (Test-Path -LiteralPath (Join-Path $InstallDir "PoE2 Companion.exe"))) { Join-Path $InstallDir "PoE2 Companion.exe" }
        else { "" }
      if ($launchExe) {
        Write-UpdLog "Launching updated app: $launchExe"
        try {
          Start-Process -FilePath $launchExe -ArgumentList "--updated" -WorkingDirectory $InstallDir
        } catch {
          Write-UpdLog "App launch err: $($_.Exception.Message)"
        }
      }
    }
    if ($script:waitTicks -ge 8) {
      $timer.Stop()
      $window.Close()
    }
  }
})

Set-ProgressUi $script:pct $statusEl.Text
if (-not $PreviewOnly) {
  $timer.Start()
}
$null = $window.ShowDialog()
