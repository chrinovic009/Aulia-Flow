param(
  [string]$OutputDirectory = (Join-Path (Get-Location) 'backups')
)

$ErrorActionPreference = 'Stop'
$composeArgs = @('--env-file', '.env.local', '-f', 'compose.postgres.yml')
$container = (& docker compose @composeArgs ps -q postgres).Trim()
if (-not $container) { throw 'Le conteneur PostgreSQL est introuvable ou arrêté.' }

New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$fileName = "aulia_flow-$stamp.dump"
$containerFile = "/tmp/$fileName"
$outputPath = Join-Path (Resolve-Path $OutputDirectory) $fileName

& docker compose @composeArgs exec -T postgres pg_dump -U aulia_flow -d aulia_flow -Fc -f $containerFile
if ($LASTEXITCODE -ne 0) { throw 'pg_dump a échoué.' }
try {
  & docker cp "${container}:$containerFile" $outputPath
  if ($LASTEXITCODE -ne 0) { throw 'La copie de la sauvegarde a échoué.' }
  & docker compose @composeArgs exec -T postgres pg_restore --list $containerFile | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'La sauvegarde générée est illisible.' }
  $hash = (Get-FileHash -LiteralPath $outputPath -Algorithm SHA256).Hash
  Write-Output "Sauvegarde vérifiée : $outputPath"
  Write-Output "SHA256 : $hash"
} finally {
  & docker compose @composeArgs exec -T postgres rm -f $containerFile | Out-Null
}
