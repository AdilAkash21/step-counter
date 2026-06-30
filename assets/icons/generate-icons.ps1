Add-Type -AssemblyName System.Drawing

function New-Icon {
  param([int]$Size, [string]$Out, [bool]$Maskable)

  $bmp = New-Object System.Drawing.Bitmap $Size, $Size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  $radius = [int]($Size * 0.20)
  $rect = New-Object System.Drawing.Rectangle 0, 0, ($Size - 1), ($Size - 1)

  if ($Maskable) {
    $bgRect = New-Object System.Drawing.Rectangle 0, 0, ($Size - 1), ($Size - 1)
    $bgPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $bgPath.AddRectangle($bgRect)
    $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush $bgRect, ([System.Drawing.Color]::FromArgb(255,30,43,110)), ([System.Drawing.Color]::FromArgb(255,42,63,142)), 45
    $g.FillPath($bgBrush, $bgPath)
    $bgBrush.Dispose()
    $bgPath.Dispose()
  } else {
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $radius * 2
    $path.AddArc(0, 0, $d, $d, 180, 90)
    $path.AddArc(($Size - $d), 0, $d, $d, 270, 90)
    $path.AddArc(($Size - $d), ($Size - $d), $d, $d, 0, 90)
    $path.AddArc(0, ($Size - $d), $d, $d, 90, 90)
    $path.CloseFigure()
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.Color]::FromArgb(255,30,43,110)), ([System.Drawing.Color]::FromArgb(255,42,63,142)), 45
    $g.FillPath($brush, $path)
    $brush.Dispose()
    $path.Dispose()
  }

  $safe = if ($Maskable) { [int]($Size * 0.10) } else { 0 }

  $scFont = New-Object System.Drawing.Font "Segoe UI", ([single]($Size * 0.42)), ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
  $scBrush = [System.Drawing.Brushes]::White
  $scText = "SC"
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = [System.Drawing.StringAlignment]::Center
  $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
  $scRect = New-Object System.Drawing.RectangleF ([single]$safe), ([single]($Size * 0.16 - $safe * 0.5)), ([single]($Size - 2 * $safe)), ([single]($Size * 0.50))
  $g.DrawString($scText, $scFont, $scBrush, $scRect, $sf)
  $scFont.Dispose()

  $subFont = New-Object System.Drawing.Font "Segoe UI", ([single]($Size * 0.10)), ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
  $subBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(220,255,255,255))
  $subText = "STEP COUNTER"
  $subRect = New-Object System.Drawing.RectangleF ([single]($Size * 0.10)), ([single]($Size * 0.70)), ([single]($Size * 0.80)), ([single]($Size * 0.18))
  $g.DrawString($subText, $subFont, $subBrush, $subRect, $sf)
  $subFont.Dispose()
  $subBrush.Dispose()

  $sf.Dispose()
  $g.Dispose()
  $bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

$root = "C:\Users\Dud wala\Desktop\My_Codes\Step Counter\assets\icons"
New-Icon -Size 192 -Out (Join-Path $root "icon-192.png") -Maskable $false
New-Icon -Size 512 -Out (Join-Path $root "icon-512.png") -Maskable $false
New-Icon -Size 512 -Out (Join-Path $root "icon-maskable-512.png") -Maskable $true
New-Icon -Size 180 -Out (Join-Path $root "apple-touch-icon.png") -Maskable $false

Write-Host "Generated icons."
Get-ChildItem $root | Format-Table Name, Length
