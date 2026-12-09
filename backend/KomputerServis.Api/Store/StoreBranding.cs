namespace KomputerServis.Api.Store;

internal sealed class StoreBranding
{
    internal const int SingletonId = 1;

    public int Id { get; init; }
    public required string StoreName { get; init; }
    public string? LogoUrl { get; init; }
    public string? FaviconUrl { get; init; }
    public string? WhatsAppNumber { get; init; }
}
