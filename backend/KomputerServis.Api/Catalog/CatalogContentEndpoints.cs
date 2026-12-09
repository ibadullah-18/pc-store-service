using KomputerServis.Api.Administration;
using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using System.Text.RegularExpressions;
using KomputerServis.Api.Accounts;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Catalog;

internal sealed class Brand
{
    public required string Slug { get; init; }
    public string Name { get; set; } = "";
    public bool Enabled { get; set; }
}

internal sealed class CatalogFilter
{
    public required string Key { get; init; }
    public string Name { get; set; } = "";
    public string ValuesJson { get; set; } = "[]";
    public bool Enabled { get; set; }

    internal string[] Values() => JsonSerializer.Deserialize<string[]>(ValuesJson)!;
}

internal sealed class ProductFilterValue
{
    public Guid ProductId { get; init; }
    public required string FilterKey { get; init; }
    public string Value { get; set; } = "";
}

internal static partial class CatalogContentEndpoints
{
    internal sealed record BrandInput([property: Required, StringLength(100)] string Name, bool Enabled = true);
    internal sealed record FilterInput([property: Required, StringLength(100)] string Name, string[] Values, bool Enabled = true);
    internal sealed record Detail([property: Required, StringLength(100)] string Label, [property: Required, StringLength(1000)] string Value);
    internal sealed record Media(string Type, [property: Required, StringLength(2048)] string Url, [property: StringLength(200)] string? Alt);
    internal sealed record FilterValue(string Key, string Value);
    internal sealed record Content(string? Brand, Detail[]? Details, Media[]? Media, FilterValue[]? Filters, long? Version);

    [GeneratedRegex(@"\A[a-z0-9]+(?:-[a-z0-9]+)*\z")]
    private static partial Regex SlugPattern();

    internal static bool ValidSlug(string? value) => value is { Length: > 0 and <= 60 } && SlugPattern().IsMatch(value);

    internal static void MapCatalogContent(this WebApplication app)
    {
        app.MapGet("/api/catalog/brands", async (AccountsDbContext db, CancellationToken token) =>
            await Brands(db.Brands.Where(brand => brand.Enabled), token)).RequireRateLimiting("catalog-public");
        app.MapGet("/api/catalog/filters", async (AccountsDbContext db, CancellationToken token) =>
            await Filters(db.CatalogFilters.Where(filter => filter.Enabled), token)).RequireRateLimiting("catalog-public");

        var admin = app.MapGroup("/api/admin/catalog")
            .RequireStaffPermission(StaffPermissions.Catalog);
        admin.MapGet("/brands", async (AccountsDbContext db, CancellationToken token) => await Brands(db.Brands, token));
        admin.MapGet("/filters", async (AccountsDbContext db, CancellationToken token) => await Filters(db.CatalogFilters, token));
        admin.MapPut("/brands/{slug}", SaveBrandAsync);
        admin.MapPut("/filters/{key}", SaveFilterAsync);
        admin.MapPut("/products/{id:guid}/content", SaveContentAsync);
    }

    private static async Task<object> Brands(IQueryable<Brand> brands, CancellationToken token) =>
        await brands.AsNoTracking().OrderBy(brand => brand.Name).ThenBy(brand => brand.Slug).Take(500).ToListAsync(token);

    private static async Task<object> Filters(IQueryable<CatalogFilter> filters, CancellationToken token)
    {
        var definitions = await filters.AsNoTracking().OrderBy(filter => filter.Name).ThenBy(filter => filter.Key)
            .Take(100).ToListAsync(token);
        return definitions.Select(filter => new { filter.Key, filter.Name, filter.Enabled, Values = filter.Values() });
    }

    private static async Task<IResult> SaveBrandAsync(string slug, BrandInput input, HttpRequest request,
        AccountsDbContext database, CancellationToken token)
    {
        if (!CanWrite(request) || !ValidSlug(slug) || !Valid(input))
        {
            return Results.BadRequest();
        }

        var name = input.Name.Trim();
        await database.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO Brands (Slug, Name, Enabled)
            VALUES ({slug}, {name}, {input.Enabled})
            ON CONFLICT (Slug) DO UPDATE SET Name = excluded.Name, Enabled = excluded.Enabled
            """, token);
        return Results.Ok(new { slug, name, input.Enabled });
    }

    private static async Task<IResult> SaveFilterAsync(string key, FilterInput input, HttpRequest request,
        AccountsDbContext database, CancellationToken token)
    {
        if (!CanWrite(request) || !ValidSlug(key) || !Valid(input) || input.Values is not { Length: > 0 and <= 100 }
            || input.Values.Any(value => string.IsNullOrWhiteSpace(value) || value.Length > 100))
        {
            return Results.BadRequest();
        }

        var values = input.Values.Select(value => value.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        var json = JsonSerializer.Serialize(values);
        var name = input.Name.Trim();
        await database.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO CatalogFilters ("Key", Name, ValuesJson, Enabled)
            VALUES ({key}, {name}, {json}, {input.Enabled})
            ON CONFLICT ("Key") DO UPDATE SET Name = excluded.Name, ValuesJson = excluded.ValuesJson, Enabled = excluded.Enabled
            """, token);
        return Results.Ok(new { key, name, values, input.Enabled });
    }

    private static async Task<IResult> SaveContentAsync(Guid id, Content input, HttpRequest request,
        AccountsDbContext database, CancellationToken token)
    {
        var details = input.Details ?? [];
        var media = input.Media ?? [];
        var filters = input.Filters ?? [];
        if (!CanWrite(request) || details.Length > 100 || details.Any(item => item is null || !Valid(item))
            || media.Length > 30 || media.Any(item => !ValidMedia(item))
            || filters.Length > 30 || filters.Any(item => item is null || !ValidSlug(item.Key)
                || string.IsNullOrWhiteSpace(item.Value) || item.Value.Length > 100)
            || filters.Select(item => item.Key).Distinct().Count() != filters.Length
            || (input.Brand is not null && !ValidSlug(input.Brand)))
        {
            return Results.BadRequest();
        }

        if (input.Brand is not null && !await database.Brands.AnyAsync(brand => brand.Slug == input.Brand && brand.Enabled, token))
        {
            return Results.BadRequest();
        }

        var keys = filters.Select(item => item.Key).ToArray();
        var definitions = await database.CatalogFilters.AsNoTracking().Where(item => keys.Contains(item.Key) && item.Enabled)
            .ToDictionaryAsync(item => item.Key, token);
        if (filters.Any(item => !definitions.TryGetValue(item.Key, out var definition)
            || !definition.Values().Contains(item.Value.Trim(), StringComparer.OrdinalIgnoreCase)))
        {
            return Results.BadRequest();
        }

        var product = await database.Products.Include(product => product.FilterValues)
            .SingleOrDefaultAsync(product => product.Id == id, token);
        if (product is null)
        {
            return Results.NotFound();
        }

        if (input.Version is not null && input.Version != product.Version)
        {
            return Results.Conflict();
        }

        product.BrandSlug = input.Brand;
        product.DetailsJson = JsonSerializer.Serialize(details.Select(item => new Detail(item.Label.Trim(), item.Value.Trim())));
        product.MediaJson = JsonSerializer.Serialize(media.Select(item => item with { Url = item.Url.Trim(), Alt = item.Alt?.Trim() }));
        product.Version++;

        var requested = filters.ToDictionary(item => item.Key, item => item.Value.Trim().ToUpperInvariant());
        foreach (var oldValue in product.FilterValues.ToArray())
        {
            if (requested.Remove(oldValue.FilterKey, out var value))
            {
                oldValue.Value = value;
            }
            else
            {
                database.Remove(oldValue);
            }
        }

        foreach (var (key, value) in requested)
        {
            product.FilterValues.Add(new ProductFilterValue { ProductId = id, FilterKey = key, Value = value });
        }

        try
        {
            await database.SaveChangesAsync(token);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Results.Conflict();
        }

        return Results.NoContent();
    }

    private static bool ValidMedia(Media? item) => item is not null && item.Type is "image" or "video"
        && Valid(item) && Uri.TryCreate(item.Url.Trim(), UriKind.Absolute, out var uri)
        && uri.Scheme == Uri.UriSchemeHttps && uri.UserInfo.Length == 0 && uri.Host.Length > 0
        && !item.Url.Contains('\\') && !item.Url.Any(char.IsControl);

    private static bool Valid(object input) => Validator.TryValidateObject(input, new ValidationContext(input), null, true);

    private static bool CanWrite(HttpRequest request) => request.Headers["X-KomputerServis-Request"] == "1";
}
