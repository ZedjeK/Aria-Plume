<#
.SYNOPSIS
Compile Aria Plume en un exe portable, dans .work\sortie\.

.DESCRIPTION
Compile l'interface (Svelte, dans interface\dist), puis l'exe Rust qui l'embarque : Aria-Plume.exe, un seul
fichier, rien à extraire au lancement, rien d'autre à installer. L'exe s'appuie sur WebView2, déjà présent sous
Windows 11. Ne demande pas les droits administrateur et ne lance rien. Les versions des outils vont dans
.work\outils.txt, que tools\empaqueter.ps1 recopie dans BUILDINFO.txt.

    .\build.ps1
#>
[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$racine = $PSScriptRoot
foreach ($outil in 'cargo', 'rustc', 'npm', 'node') {
    if (-not (Get-Command $outil -ErrorAction SilentlyContinue)) {
        throw "$outil est introuvable : installe Rust (rustup) et Node.js."
    }
}

# Les applis Aria se compilent pour Windows x64 avec MSVC (décision 0010). Un Rust installé en GNU échoue plus loin,
# sur un outil absent (dlltool) : on le dit tout de suite, avec la réparation.
if ($env:OS -eq 'Windows_NT') {
    $hoteRust = ((& rustc -vV) | Select-String '^host:\s*(\S+)').Matches | ForEach-Object { $_.Groups[1].Value }
    if ($hoteRust -and $hoteRust -notlike '*-windows-msvc') {
        throw ("Rust est installé pour $hoteRust ; les applis Aria demandent MSVC. Installe les Build Tools de " +
            "Visual Studio (composants VC.Tools.x86.x64 et un SDK Windows 11), puis : " +
            'rustup set default-host x86_64-pc-windows-msvc')
    }
}

$work = Join-Path $racine '.work'
$sortie = Join-Path $work 'sortie'
# Les fichiers joints à la release en plus du zip (tools\release-en-plus.txt) : ce script les pose ici, avant de
# compiler l'exe s'il doit porter leur taille et leur empreinte. Ils sont publiés tels quels.
$enPlus = Join-Path $work 'en-plus'
# Une jonction à la place d'un de ces dossiers mènerait la suppression qui suit hors du dépôt.
foreach ($d in $work, $sortie, $enPlus) {
    if ((Test-Path -LiteralPath $d) -and ((Get-Item -LiteralPath $d -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "$d est un lien ou une jonction : rien n'est supprimé. Retire-le, puis relance."
    }
}
foreach ($d in $sortie, $enPlus) { if (Test-Path -LiteralPath $d) { Remove-Item -LiteralPath $d -Recurse -Force } }
New-Item -ItemType Directory -Path $sortie -Force | Out-Null

# Lance un programme natif et s'arrête s'il échoue. Sous PowerShell 5.1, sa sortie d'erreur redirigée (cargo y écrit
# sa progression) arrêterait le script : on lit son code de retour à la place.
function Lancer([string]$quoi, [scriptblock]$commande) {
    $ErrorActionPreference = 'Continue'
    & $commande
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($code -ne 0) { throw "$quoi a échoué (code $code)." }
}

# Lit la version d'un outil sans jamais faire échouer le build.
function Version-De([scriptblock]$commande) {
    $ErrorActionPreference = 'Continue'
    $texte = "$(& $commande 2>$null)".Trim()
    $ErrorActionPreference = 'Stop'
    if ($texte) { return $texte }
    return 'inconnue'
}

Push-Location -LiteralPath (Join-Path $racine 'interface')
try {
    Lancer "L'installation des paquets de l'interface" { npm ci --no-audit --no-fund }
    Lancer "La compilation de l'interface" { npm run build }
}
finally { Pop-Location }

# Le moteur et les modèles de traduction, joints à la release (tools\release-en-plus.txt). L'exe les télécharge et les
# vérifie : il porte leur nom, leur taille et leur empreinte, lus par appli\src\installation.rs.
$versionAppli = "$(& (Join-Path $racine 'tools\version.ps1') | Select-Object -Last 1)".Trim()
$paquets = Join-Path $work 'paquets.json'
Lancer "L'assemblage du moteur" { node (Join-Path $racine 'moteur\paquet.mjs') --publier $enPlus $versionAppli $paquets }

$paquetsAvant = $env:ARIA_PAQUETS
Push-Location -LiteralPath $racine
try {
    $env:ARIA_PAQUETS = [IO.File]::ReadAllText($paquets).Trim()
    # custom-protocol : l'interface est embarquée dans l'exe au lieu d'être chargée depuis le serveur de développement.
    Lancer "La compilation d'Aria Plume" { cargo build --release --locked -p aria-appli --features custom-protocol }
}
finally {
    $env:ARIA_PAQUETS = $paquetsAvant
    Pop-Location
}

$cible = Join-Path $racine 'target'
if ($env:CARGO_TARGET_DIR) { $cible = $env:CARGO_TARGET_DIR }
$compile = Join-Path $cible 'release\aria-appli.exe'
if (-not (Test-Path -LiteralPath $compile)) { throw "aria-appli.exe est absent de $cible\release après la compilation." }
$exe = Join-Path $sortie 'Aria-Plume.exe'
Copy-Item -LiteralPath $compile -Destination $exe

# Le même exe, dans la forme que la mise à jour de la 0.41.0 sait installer (docs\decisions-appli\0002).
$transition = Join-Path $enPlus "Aria-Plume-$versionAppli-win-x64.zip"
Lancer "Le zip de transition" {
    node (Join-Path $racine 'tools\zip-transition.mjs') $exe (Join-Path $racine 'LICENCES-TIERS.txt') $versionAppli (Version-De { git -C $racine rev-parse HEAD }) $transition
}

$outils = @(
    "Rust : $(Version-De { rustc --version })",
    "Cargo : $(Version-De { cargo --version })",
    "Node.js : $(Version-De { node --version })",
    "npm : $(Version-De { npm --version })"
)
[IO.File]::WriteAllLines((Join-Path $work 'outils.txt'), [string[]]$outils, (New-Object Text.UTF8Encoding($false)))
Write-Host "Prêt : $exe ($([math]::Round((Get-Item -LiteralPath $exe).Length / 1MB, 1)) Mo)"
