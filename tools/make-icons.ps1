# Draws the app icon (volt dumbbell on near-black) at the sizes iOS and the manifest need.
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$out = Join-Path $root 'icons'
New-Item -ItemType Directory -Force $out | Out-Null

function New-RoundRect([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = 2 * $r
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

foreach ($s in 180, 192, 512) {
  $bmp = New-Object System.Drawing.Bitmap $s, $s
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::FromArgb(255, 11, 11, 12))
  $acc = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 212, 255, 63))
  $u = $s / 100.0
  # bar
  $g.FillPath($acc, (New-RoundRect (30*$u) (46.5*$u) (40*$u) (7*$u) (2*$u)))
  # inner plates
  $g.FillPath($acc, (New-RoundRect (22*$u) (28*$u) (10*$u) (44*$u) (4*$u)))
  $g.FillPath($acc, (New-RoundRect (68*$u) (28*$u) (10*$u) (44*$u) (4*$u)))
  # outer plates
  $g.FillPath($acc, (New-RoundRect (13*$u) (37*$u) (7*$u) (26*$u) (3*$u)))
  $g.FillPath($acc, (New-RoundRect (80*$u) (37*$u) (7*$u) (26*$u) (3*$u)))
  $bmp.Save((Join-Path $out "icon-$s.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}
Write-Host "Icons written to $out"
