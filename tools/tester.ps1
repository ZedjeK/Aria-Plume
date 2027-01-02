<#
.SYNOPSIS
Lance les tests d'Aria Plume : runtime Visual C++ lié dans l'exe, scripts PowerShell (PSScriptAnalyzer), interface
(svelte-check, vitest), Rust (cargo deny, rustfmt, clippy, cargo test), puis moteur (essais Node et banc).

.DESCRIPTION
L'interface est compilée avant le Rust : l'exe l'embarque, et clippy compile l'appli telle qu'elle sera livrée.
Code de retour non nul au premier contrôle qui échoue.

    .\tools\tester.ps1                    tout
    .\tools\tester.ps1 -Part Appli        sans le moteur
    .\tools\tester.ps1 -Part Moteur       le moteur seul

La CI joue les deux parts en même temps, dans deux jobs (tests.yml). Un contrôle nouveau va dans l'une ou l'autre.
#>
[CmdletBinding()]
param(
    # La part à jouer ; sans elle, tout.
    [ValidateSet('Tout', 'Appli', 'Moteur')]
    [string]$Part = 'Tout'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$racine = Split-Path -Parent $PSScriptRoot
$analyseSautee = $null

if ($Part -ne 'Moteur') {
    # Le runtime Visual C++ est lié dans l'exe (build > windows > staticVCRuntime, vrai par défaut dans Tauri) : l'appli
    # ne demande rien à installer. Ce contrôle refuse tout ce qui le désactiverait. Il ne lit que des fichiers : il passe
    # avant la recherche des outils.
    Write-Host '== Runtime Visual C++ lié dans l''exe'
    $refus = New-Object Collections.Generic.List[string]
    $conf = [IO.File]::ReadAllText((Join-Path $racine 'appli\tauri.conf.json'), [Text.Encoding]::UTF8) | ConvertFrom-Json
    $windows = $null
    $build = $conf.PSObject.Properties['build']
    if ($build -and $null -ne $build.Value) {
        $propriete = $build.Value.PSObject.Properties['windows']
        if ($propriete) { $windows = $propriete.Value }
    }
    if ($null -ne $windows) {
        # Le nom de la configuration et ses deux autres écritures acceptées par Tauri.
        foreach ($nom in 'staticVCRuntime', 'static-vc-runtime', 'staticVcRuntime') {
            $valeur = $windows.PSObject.Properties[$nom]
            if ($valeur -and $valeur.Value -eq $false) { $refus.Add("appli\tauri.conf.json : build > windows > $nom vaut false") }
        }
    }
    if ([IO.File]::ReadAllText((Join-Path $racine 'appli\build.rs')) -match 'static_vc_runtime\s*\(\s*false\s*\)') {
        $refus.Add('appli\build.rs : static_vc_runtime(false)')
    }
    # La variable d'environnement STATIC_VCRUNTIME (dépréciée par Tauri, mais encore lue) : ni dans un script, ni dans
    # un workflow, ni dans la configuration de cargo.
    $extensions = '.ps1', '.cmd', '.bat', '.toml', '.yml', '.yaml', '.json'
    $fichiers = @(foreach ($dossier in $racine, (Join-Path $racine 'tools'), (Join-Path $racine '.cargo')) {
            if (Test-Path -LiteralPath $dossier -PathType Container) { Get-ChildItem -LiteralPath $dossier -File }
        })
    $github = Join-Path $racine '.github'
    if (Test-Path -LiteralPath $github -PathType Container) { $fichiers += @(Get-ChildItem -LiteralPath $github -File -Recurse) }
    foreach ($fichier in $fichiers) {
        # Ce script nomme la variable pour la chercher : il ne compte pas.
        if ($fichier.Extension -notin $extensions -or $fichier.FullName -eq $PSCommandPath) { continue }
        if ([IO.File]::ReadAllText($fichier.FullName) -match 'STATIC_VCRUNTIME') {
            $refus.Add("$($fichier.FullName.Substring($racine.Length + 1)) : variable STATIC_VCRUNTIME")
        }
    }
    if ($refus.Count -gt 0) {
        foreach ($ligne in $refus) { Write-Host "  $ligne" -ForegroundColor Red }
        Write-Host 'Échec : le runtime Visual C++ doit rester lié dans l''exe, pour que l''appli ne demande rien à installer.' -ForegroundColor Red
        exit 1
    }

    # Les scripts PowerShell, analysés comme la CI le fait (étape « Analyse des scripts PowerShell » de tests.yml, à la
    # même version) : un écart se voit ici plutôt qu'en CI rouge. Dans la CI, son étape l'a déjà fait. Sans le module à
    # cette version, le contrôle est sauté et le dit en fin de test.
    if ($env:GITHUB_ACTIONS -ne 'true') {
        $workflow = Join-Path $racine '.github\workflows\tests.yml'
        $version = if (Test-Path -LiteralPath $workflow) {
            $lu = [regex]::Match([IO.File]::ReadAllText($workflow), "PSScriptAnalyzer -Version '\[([0-9.]+)\]'")
            if ($lu.Success) { $lu.Groups[1].Value }
        }
        $module = if ($version) {
            Get-Module -ListAvailable PSScriptAnalyzer | Where-Object { $_.Version -eq [version]$version } | Select-Object -First 1
        }
        if ($module) {
            Write-Host "== Scripts PowerShell (PSScriptAnalyzer $version)"
            Import-Module $module.Path -Force
            # Ce que la CI n'a pas : les paquets et les compilations, qui ne sont pas à l'appli.
            $exclus = '\node_modules\', '\target\', '\.work\', '\.git\'
            $scripts = @(Get-ChildItem -LiteralPath $racine -Recurse -File -Include '*.ps1', '*.psm1', '*.psd1' |
                    Where-Object { $chemin = $_.FullName; -not ($exclus | Where-Object { $chemin.Contains($_) }) })
            $reglesAnalyse = Join-Path $racine 'PSScriptAnalyzerSettings.psd1'
            $remarques = @($scripts | ForEach-Object { Invoke-ScriptAnalyzer -Path $_.FullName -Settings $reglesAnalyse })
            if ($remarques.Count -gt 0) {
                $remarques | Format-Table Severity, RuleName, ScriptName, Line, Message -AutoSize -Wrap | Out-String -Width 220 | Write-Host
                Write-Host "Échec : PSScriptAnalyzer, $($remarques.Count) remarque(s) à corriger." -ForegroundColor Red
                exit 1
            }
        }
        elseif ($version) {
            $analyseSautee = "PSScriptAnalyzer $version est introuvable : analyse des scripts PowerShell sautée, la CI la fera. " +
                "Installe-le, sous PowerShell 7 : Install-PSResource PSScriptAnalyzer -Version '[$version]'"
        }
    }

    foreach ($outil in 'cargo', 'npm') {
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
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'node est introuvable : installe Node.js.' }

# Lance un contrôle ; au premier échec, le dit et s'arrête avec un code non nul. Sous PowerShell 5.1, la sortie
# d'erreur redirigée d'un programme natif arrêterait le script : on lit son code de retour à la place.
function Controler([string]$quoi, [scriptblock]$commande) {
    Write-Host "== $quoi"
    $ErrorActionPreference = 'Continue'
    & $commande
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($code -ne 0) {
        Write-Host "Échec : $quoi (code $code)." -ForegroundColor Red
        exit 1
    }
}

# Lance ensemble des essais Node qui ne dépendent pas les uns des autres, un par cœur et quatre au plus. Chacun écrit
# dans son fichier, montré d'un bloc quand il finit ; un échec laisse finir les autres, puis arrête tout.
function Controler-Ensemble([string[]]$essais) {
    $dossier = Join-Path ([IO.Path]::GetTempPath()) "aria-essais-$([guid]::NewGuid().ToString('N'))"
    $null = New-Item -ItemType Directory -Path $dossier
    $places = [Math]::Min(4, [Environment]::ProcessorCount)
    $file = New-Object Collections.Generic.Queue[string]
    foreach ($essai in $essais) { $file.Enqueue($essai) }
    $encours = New-Object Collections.Generic.List[object]
    $rates = New-Object Collections.Generic.List[string]
    try {
        while ($file.Count -or $encours.Count) {
            while ($file.Count -and $encours.Count -lt $places) {
                $essai = $file.Dequeue()
                $sortie = Join-Path $dossier "$([guid]::NewGuid().ToString('N')).txt"
                $lance = Start-Process -FilePath 'node' -ArgumentList $essai -NoNewWindow -PassThru -RedirectStandardOutput $sortie -RedirectStandardError "$sortie.erreurs"
                $null = $lance.Handle  # sans lui, Windows PowerShell 5.1 perd le code de retour
                $encours.Add([pscustomobject]@{ Essai = $essai; Processus = $lance; Sortie = $sortie; Debut = Get-Date })
            }
            Start-Sleep -Milliseconds 200
            foreach ($fini in @($encours | Where-Object { $_.Processus.HasExited })) {
                $null = $encours.Remove($fini)
                $fini.Processus.WaitForExit()
                Write-Host "== Moteur ($($fini.Essai)), $([int]((Get-Date) - $fini.Debut).TotalSeconds) s"
                foreach ($fichier in $fini.Sortie, "$($fini.Sortie).erreurs") {
                    Write-Host ([IO.File]::ReadAllText($fichier, [Text.Encoding]::UTF8).TrimEnd())
                }
                if ($fini.Processus.ExitCode -ne 0) {
                    $rates.Add("$($fini.Essai) (code $($fini.Processus.ExitCode))")
                }
            }
        }
    }
    finally {
        foreach ($reste in $encours) { if (-not $reste.Processus.HasExited) { $reste.Processus.Kill(); $reste.Processus.WaitForExit() } }
        Remove-Item -LiteralPath $dossier -Recurse -Force
    }
    if ($rates.Count) {
        Write-Host "Échec : moteur, $($rates -join ', ')." -ForegroundColor Red
        exit 1
    }
}

if ($Part -ne 'Moteur') {
    Push-Location -LiteralPath (Join-Path $racine 'interface')
    try {
        Controler 'Paquets de l''interface' { npm ci --no-audit --no-fund }
        Controler 'Types et composants (svelte-check)' { npm run check }
        Controler 'Tests de l''interface (vitest)' { npm test }
        Controler 'Compilation de l''interface' { npm run build }
    }
    finally { Pop-Location }

    Push-Location -LiteralPath $racine
    try {
        # Licences, failles connues (RustSec), crates interdites, origine et doublons : règles dans deny.toml. La CI
        # installe cargo-deny à la version de ses workflows ; en local, sans lui, le contrôle est sauté et le dit.
        if (Get-Command cargo-deny -ErrorAction SilentlyContinue) {
            Controler 'Dépendances Rust (cargo deny)' { cargo deny --locked check }
        }
        elseif ($env:GITHUB_ACTIONS -eq 'true') {
            Write-Host 'Échec : cargo-deny est introuvable dans la CI (taiki-e/install-action, dans les workflows).' -ForegroundColor Red
            exit 1
        }
        else {
            Write-Warning 'cargo-deny est introuvable : contrôle des dépendances sauté. Installe-le : cargo install cargo-deny --version 0.20.2 --locked'
        }
        Controler 'Mise en forme du Rust (rustfmt)' { cargo fmt --all --check }
        # Sans les tests : clippy --all-targets et cargo test ajoutent les dev-dépendances, dont les fonctions
        # s'additionnent à celles du code livré. Un build réel peut alors échouer quand tout le reste passe (Aria Vault :
        # tokio::select! sans la fonction macros, que seule une dev-dépendance activait).
        Controler 'Compilation sans les tests (cargo check)' { cargo check --workspace --locked }
        Controler 'Contrôles du Rust (clippy)' { cargo clippy --workspace --all-targets --all-features --locked -- -D warnings }
        Controler 'Tests du Rust' { cargo test --workspace --all-features --locked }
    }
    finally { Pop-Location }
}

# Le moteur de correction et de traduction (extension\core), lancé à part par l'appli : ses essais et le banc de
# non-régression tournent sous Node, sans l'exe.
if ($Part -ne 'Appli') {
    Push-Location -LiteralPath $racine
    try {
        # Le banc en quatre parts, les plus longues d'abord ; robustesse.mjs mesure des durées, il passe donc seul. La CI
        # lance ce script deux fois : le banc, long et sans rien de PowerShell, n'y passe que sous PowerShell 7.
        $parts = @()
        if ($env:GITHUB_ACTIONS -eq 'true' -and $PSVersionTable.PSEdition -eq 'Desktop') {
            Write-Host '== Moteur (tests/bench/run.mjs) : déjà joué dans la CI sous PowerShell 7, pas rejoué ici'
        }
        else { $parts = @(1..4 | ForEach-Object { "tests/bench/run.mjs --part $_/4" }) }
        $essais = 'modele', 'hote', 'smoke', 'chemins', 'paquets', 'transition' | ForEach-Object { "tests/node/$_.mjs" }
        Controler-Ensemble ($parts + $essais)
        Controler 'Moteur (tests/bench/robustesse.mjs)' { node tests/bench/robustesse.mjs }
    }
    finally { Pop-Location }
}

if ($analyseSautee) { Write-Warning $analyseSautee }
$bilan = switch ($Part) {
    'Appli' { 'Tous les tests de l''appli passent ; le moteur n''a pas été joué.' }
    'Moteur' { 'Tous les tests du moteur passent ; l''appli n''a pas été jouée.' }
    default { 'Tous les tests passent.' }
}
Write-Host $bilan -ForegroundColor Cyan
exit 0
