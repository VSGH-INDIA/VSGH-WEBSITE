# Read-only. Run from PowerShell 7 in a protected directory after Connect-ExchangeOnline.
# An Exchange operator must authorize and apply grants separately.
param([Parameter(Mandatory)][string]$Roster, [Parameter(Mandatory)][string]$OutputFile)
$ErrorActionPreference = 'Stop'
$r = Get-Content -LiteralPath $Roster -Raw | ConvertFrom-Json
if ($r.environment -notin @('production','staging') -or $r.owners.Count -ne 3) { throw 'Check environment and seat count.' }
if (Test-Path -LiteralPath $OutputFile) { throw 'Select a new private evidence path.' }
$org = Get-OrganizationConfig
if (!$org.ExternalDirectoryOrganizationId -or $org.ExternalDirectoryOrganizationId -ne $r.tenant) { throw 'Wrong Exchange tenant.' }
$people = @($r.owners) + @($r.operators)
foreach ($box in $r.boxes) {
    if ($box.id -notmatch '^[a-z][a-z0-9._-]{0,62}$') { throw 'Invalid mailbox identifier.' }
    $address = "$($box.id)@vsghindia.com"
    $mailbox = Get-Mailbox -Identity $address
    if ($mailbox.ExternalDirectoryObjectId -ne $box.objectId -or $mailbox.PrimarySmtpAddress -ne $address) { throw 'Mailbox mapping mismatch.' }
    $box.fullAccess = @()
    $box.sendAs = @()
    $box.sentCopy = [bool]$mailbox.MessageCopyForSentAsEnabled
    foreach ($person in $people) {
        $user = Get-EXOMailbox -ExternalDirectoryObjectId ([Guid]$person.objectId)
        if (!$user.UserPrincipalName -or $user.ExternalDirectoryObjectId -ne $person.objectId) { throw 'Unverified user mapping.' }
        $acl = @(Get-MailboxPermission -Identity $address -User $user.UserPrincipalName | Where-Object { $_.AccessRights -contains 'FullAccess' })
        $send = @(Get-RecipientPermission -Identity $address -Trustee $user.UserPrincipalName | Where-Object { $_.AccessRights -contains 'SendAs' })
        if ($acl.Count -gt 0 -and !($acl | Where-Object { $_.Deny -or $_.IsInherited })) { $box.fullAccess += $person.objectId }
        if ($send.Count -gt 0 -and !($send | Where-Object { $_.AccessControlType -ne 'Allow' -or $_.IsInherited })) { $box.sendAs += $person.objectId }
    }
    $box.checked = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
    $box.evidence = 'EXO-' + [guid]::NewGuid().ToString()
}
$r | ConvertTo-Json -Depth 10 | Out-File -LiteralPath $OutputFile -NoClobber -Encoding utf8NoBOM
