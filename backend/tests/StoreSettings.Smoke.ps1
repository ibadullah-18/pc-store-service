param([string]$BaseUrl = 'http://localhost:5092')

$ErrorActionPreference = 'Stop'

$settings = Invoke-RestMethod "$BaseUrl/api/store/settings"
if ($settings.storeName -ne 'KomputerServis') {
    throw "Expected the default store name, got '$($settings.storeName)'."
}

foreach ($field in 'logoUrl', 'faviconUrl', 'whatsAppNumber') {
    if ($field -notin $settings.PSObject.Properties.Name) {
        throw "The store settings response is missing '$field'."
    }
}
