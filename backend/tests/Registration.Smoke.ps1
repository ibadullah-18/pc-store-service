param([string]$BaseUrl = 'http://localhost:5092')

$ErrorActionPreference = 'Stop'
$registration = @{
    email = "smoke-$([guid]::NewGuid().ToString('N'))@example.com"
    password = 'Example-only-password-42!'
    profile = @{ firstName = 'Əli'; lastName = 'Əliyev'; gender = 'Kişi'; age = 29; phoneNumber = '0501234567' }
}

function Submit-Registration {
    (Invoke-WebRequest "$BaseUrl/api/accounts/register" -Method Post -ContentType 'application/json' -Body ($registration | ConvertTo-Json) -SkipHttpErrorCheck).StatusCode
}

function Assert-RegistrationStatus([int]$Expected) {
    $status = Submit-Registration
    if ($status -ne $Expected) { throw "Expected registration status $Expected, got $status." }
}

Assert-RegistrationStatus 204
$registration.email = $registration.email.ToUpperInvariant()
Assert-RegistrationStatus 204

$registration.profile.phoneNumber = ''
Assert-RegistrationStatus 400
$registration.profile.phoneNumber = '0501234567'
$registration.password = 'short'
Assert-RegistrationStatus 400

1..6 | ForEach-Object { Assert-RegistrationStatus 400 }
Assert-RegistrationStatus 429
