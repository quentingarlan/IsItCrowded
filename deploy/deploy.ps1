# Deploie Crowded sur AWS (S3 + CloudFront). Relancable sans risque.
# Usage : npm run deploy
#         npm run deploy -- -AwsProfile perso
# (Sans accents : Windows PowerShell 5.1 lit mal l'UTF-8 sans BOM.)
param(
    [string]$DomainName = 'isitcrowded.sitedemalade.com',
    [string]$ZoneName = 'sitedemalade.com',
    [string]$StackName = 'isitcrowded',
    [string]$AwsProfile
)

$ErrorActionPreference = 'Stop'
$Region = 'us-east-1' # impose par CloudFront pour le certificat
$Root = Split-Path $PSScriptRoot -Parent
$Dist = Join-Path $Root 'dist'

function Invoke-Aws {
    $common = @('--region', $Region)
    if ($AwsProfile) { $common += @('--profile', $AwsProfile) }
    & aws @args @common
    if ($LASTEXITCODE -ne 0) { throw "Echec de : aws $($args[0]) $($args[1])" }
}

function Invoke-Npm {
    & npm.cmd @args
    if ($LASTEXITCODE -ne 0) { throw "Echec de : npm $args" }
}

if (-not (Get-Command aws -ErrorAction SilentlyContinue)) {
    throw 'AWS CLI introuvable. Installation : winget install Amazon.AWSCLI, puis rouvrir le terminal.'
}

Push-Location $Root
try {
    Write-Host '1/4 Compte AWS et zone DNS'
    $identity = Invoke-Aws sts get-caller-identity --output json | Out-String | ConvertFrom-Json
    Write-Host "    Compte $($identity.Account) ($($identity.Arn))"
    $zones = Invoke-Aws route53 list-hosted-zones-by-name --dns-name $ZoneName --output json | Out-String | ConvertFrom-Json
    $zone = @($zones.HostedZones | Where-Object { $_.Name -eq "$ZoneName." -and -not $_.Config.PrivateZone })
    if ($zone.Count -ne 1) {
        throw "$($zone.Count) zone publique '$ZoneName' dans ce compte, 1 attendue. Mauvais compte ? Essayer -AwsProfile."
    }
    $zoneId = $zone[0].Id -replace '^/hostedzone/', ''

    Write-Host '2/4 Tests et build'
    Invoke-Npm ci
    Invoke-Npm test
    Invoke-Npm run build

    Write-Host '3/4 Infrastructure (plusieurs minutes la premiere fois)'
    Invoke-Aws cloudformation deploy --stack-name $StackName --template-file (Join-Path $PSScriptRoot 'template.yml') --no-fail-on-empty-changeset --parameter-overrides "DomainName=$DomainName" "HostedZoneId=$zoneId"
    $stack = Invoke-Aws cloudformation describe-stacks --stack-name $StackName --output json | Out-String | ConvertFrom-Json
    $outputs = @{}
    foreach ($o in $stack.Stacks[0].Outputs) { $outputs[$o.OutputKey] = $o.OutputValue }
    $bucket = $outputs['BucketName']
    $distribution = $outputs['DistributionId']
    if (-not $bucket -or -not $distribution) { throw 'Sorties de la pile CloudFormation introuvables.' }

    Write-Host '4/4 Envoi des fichiers'
    # Les assets (noms uniques) d'abord, index.html ensuite : jamais de page qui
    # reference un fichier absent. Les anciens fichiers partent en dernier.
    Invoke-Aws s3 sync (Join-Path $Dist 'assets') "s3://$bucket/assets" --cache-control 'public,max-age=31536000,immutable'
    # Copie complete des pages : --size-only raterait une page modifiee de meme taille.
    Invoke-Aws s3 cp (Join-Path $Dist 'sites') "s3://$bucket/sites" --recursive --cache-control 'no-cache'
    Invoke-Aws s3 cp (Join-Path $Dist 'sitemap.xml') "s3://$bucket/sitemap.xml" --cache-control 'no-cache'
    Invoke-Aws s3 cp (Join-Path $Dist 'index.html') "s3://$bucket/index.html" --cache-control 'no-cache'
    Invoke-Aws cloudfront create-invalidation --distribution-id $distribution --paths '/index.html' '/' '/sites/*' '/sitemap.xml' --output json | Out-Null
    Invoke-Aws s3 sync $Dist "s3://$bucket" --delete --size-only

    Write-Host "En ligne : https://$DomainName"
}
finally {
    Pop-Location
}
