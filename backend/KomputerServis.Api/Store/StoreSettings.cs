namespace KomputerServis.Api.Store;

public sealed class StoreSettings
{
    public const string SectionName = "Store";

    public string StoreName { get; init; } = "FPS Store";
    public string? LogoUrl { get; init; }
    public string? FaviconUrl { get; init; }
    public string? WhatsAppNumber { get; init; }
}
