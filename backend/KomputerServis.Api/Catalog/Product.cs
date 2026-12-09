namespace KomputerServis.Api.Catalog;

internal sealed class Product
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public string Sku { get; set; } = "";
    public string Name { get; set; } = "";
    public string SearchName { get; set; } = "";
    public string Category { get; set; } = "";
    public string? Description { get; set; }
    public int PriceMinor { get; set; }
    public int Stock { get; set; }
    public bool Published { get; set; }
    public long Version { get; set; }
    public string? PcPartKind { get; set; }
    public string? PcSpecification { get; set; }
    public string? BrandSlug { get; set; }
    public string? DetailsJson { get; set; }
    public string? MediaJson { get; set; }
    public List<ProductFilterValue> FilterValues { get; } = [];
}
