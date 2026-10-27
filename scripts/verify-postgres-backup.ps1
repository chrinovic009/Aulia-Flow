param(
  [Parameter(Mandatory = $true)]
  [string]$BackupPath
)

$ErrorActionPreference = 'Stop'
$backup = (Resolve-Path -LiteralPath $BackupPath).Path
$composeArgs = @('--env-file', '.env.local', '-f', 'compose.postgres.yml')
$container = (& docker compose @composeArgs ps -q postgres).Trim()
if (-not $container) { throw 'Le conteneur PostgreSQL est introuvable ou arrêté.' }

$database = "restore_check_$([guid]::NewGuid().ToString('N').Substring(0, 12))"
$containerFile = "/tmp/$database.dump"
$created = $false
try {
  & docker cp $backup "${container}:$containerFile"
  if ($LASTEXITCODE -ne 0) { throw 'Impossible de copier la sauvegarde dans le conteneur.' }
  & docker compose @composeArgs exec -T postgres createdb -U aulia_flow $database
  if ($LASTEXITCODE -ne 0) { throw 'Impossible de créer la base temporaire de vérification.' }
  $created = $true
  & docker compose @composeArgs exec -T postgres pg_restore -U aulia_flow -d $database --exit-on-error $containerFile
  if ($LASTEXITCODE -ne 0) { throw 'La restauration de vérification a échoué.' }
  & docker compose @composeArgs exec -T postgres psql -U aulia_flow -d $database -v ON_ERROR_STOP=1 -c 'SELECT count(*) AS app_users FROM "AppUser";'
  if ($LASTEXITCODE -ne 0) { throw 'La base restaurée ne passe pas la vérification de lecture.' }
  Write-Output "Restauration vérifiée dans $database; la base d’origine n’a pas été modifiée."
} finally {
  if ($created) { & docker compose @composeArgs exec -T postgres dropdb -U aulia_flow $database }
  & docker compose @composeArgs exec -T postgres rm -f $containerFile | Out-Null
}
