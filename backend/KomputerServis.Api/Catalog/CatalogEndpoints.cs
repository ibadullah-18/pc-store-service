using KomputerServis.Api.Administration;
using System.ComponentModel.DataAnnotations;
using System.Linq.Expressions;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Catalog;

internal static class CatalogEndpoints
{
    private const string AdminProducts = "/api/admin/catalog/products";

    private static readonly string[] Categories = ["computer", "accessory", "component"];

    private static readonly Expression<Func<Product, ProductView>> ToView = product => new ProductView(
        product.Id, product.Sku, product.Name, product.Category, product.Description,
        product.PriceMinor, product.Stock, product.Published, product.Version, product.BrandSlug);

    private static readonly Func<Product, ProductView> CreateView = ToView.Compile();

    internal sealed record WriteRequest(
        [property: Required, StringLength(64), RegularExpression("[A-Za-z0-9][A-Za-z0-9._-]*")] string Sku,
        [property: Required, StringLength(160)] string Name,
        [property: Required, StringLength(32)] string Category,
        [property: Required, Range(1, int.MaxValue)] int? PriceMinor,
        [property: Required, Range(0, int.MaxValue)] int? Stock,
        [property: Required] bool? Published,
        long? Version,
        [property: StringLength(4000)] string? Description);

    internal sealed record ProductView(
        Guid Id, string Sku, string Name, string Category, string? Description,
        int PriceMinor, int Stock, bool Published, long Version, string? Brand)
    {
        public string Currency => "AZN";
        public int? StockRemainingAlert => Stock is 1 or 2 ? Stock : null;
        public CatalogContentEndpoints.Detail[]? Details { get; init; }
        public CatalogContentEndpoints.Media[]? Media { get; init; }
        public CatalogContentEndpoints.FilterValue[]? Filters { get; init; }

        /// <summary>PC build specification; only the admin view carries it, so staff can edit what is stored.</summary>
        [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
        public PcBuilds.PartSpec? PcSpec { get; init; }
    }

    internal static void MapCatalog(this WebApplication app)
    {
        var catalog = app.MapGroup("/api/catalog").RequireRateLimiting("catalog-public");
        catalog.MapGet("/categories", () => Categories);
        catalog.MapGet("/products", (string? category, string? q, int? page, int? pageSize, string? brand, string[]? filter,
            AccountsDbContext database, CancellationToken token) =>
            ListAsync(database.Products.Where(product => product.Published), category, q, page, pageSize, token, database, brand, filter));
        catalog.MapGet("/products/{id:guid}", (Guid id, AccountsDbContext database, CancellationToken token) =>
            GetAsync(database.Products.Where(product => product.Published), id, token));

        var admin = app.MapGroup(AdminProducts)
            .RequireStaffPermission(StaffPermissions.Catalog);
        admin.MapGet("", (string? category, string? q, int? page, int? pageSize,
            AccountsDbContext database, CancellationToken token) =>
            ListAsync(database.Products, category, q, page, pageSize, token));
        admin.MapGet("/{id:guid}", (Guid id, AccountsDbContext database, CancellationToken token) =>
            GetAsync(database.Products, id, token, includeSpec: true));
        admin.MapPost("", CreateAsync);
        admin.MapPut("/{id:guid}", UpdateAsync);
    }

    private static async Task<IResult> ListAsync(IQueryable<Product> products, string? category,
        string? q, int? page, int? pageSize, CancellationToken cancellationToken,
        AccountsDbContext? database = null, string? brand = null, string[]? filters = null)
    {
        var currentPage = page ?? 1;
        var size = pageSize ?? 24;
        if (currentPage is < 1 or > 10_000 || size is < 1 or > 100 || q?.Length > 100
            || (category is not null && !Categories.Contains(category)))
        {
            return Results.BadRequest();
        }

        if (category is not null)
        {
            products = products.Where(product => product.Category == category);
        }

        if (brand is not null)
        {
            if (!CatalogContentEndpoints.ValidSlug(brand))
            {
                return Results.BadRequest();
            }

            products = products.Where(product => product.BrandSlug == brand
                && database!.Brands.Any(item => item.Slug == brand && item.Enabled));
        }

        if (filters is { Length: > 10 })
        {
            return Results.BadRequest();
        }

        foreach (var filter in filters ?? [])
        {
            var parts = filter.Split(':', 2);
            if (parts.Length != 2 || !CatalogContentEndpoints.ValidSlug(parts[0])
                || string.IsNullOrWhiteSpace(parts[1]) || parts[1].Length > 100)
            {
                return Results.BadRequest();
            }

            var key = parts[0];
            var value = parts[1].Trim().ToUpperInvariant();
            var definition = await database!.CatalogFilters.AsNoTracking()
                .SingleOrDefaultAsync(item => item.Key == key && item.Enabled, cancellationToken);
            if (definition is null || !definition.Values().Contains(parts[1].Trim(), StringComparer.OrdinalIgnoreCase))
            {
                return Results.BadRequest();
            }

            products = products.Where(product => product.FilterValues.Any(item => item.FilterKey == key && item.Value == value));
        }

        if (!string.IsNullOrWhiteSpace(q))
        {
            var query = q.Trim().ToUpperInvariant();
            products = products.Where(product => product.SearchName.Contains(query) || product.Sku.Contains(query) || (product.BrandSlug != null && product.BrandSlug.ToUpper().Contains(query)));
        }

        var items = await products.OrderBy(product => product.SearchName).ThenBy(product => product.Id)
            .Skip((currentPage - 1) * size).Take(size + 1).Select(ToView).ToListAsync(cancellationToken);

        return Results.Ok(new { items = items.Take(size), page = currentPage, pageSize = size, hasMore = items.Count > size });
    }

    private static async Task<IResult> GetAsync(IQueryable<Product> products, Guid id, CancellationToken cancellationToken,
        bool includeSpec = false)
    {
        var product = await products.AsNoTracking().Include(product => product.FilterValues)
            .SingleOrDefaultAsync(product => product.Id == id, cancellationToken);
        if (product is null)
        {
            return Results.NotFound();
        }

        return Results.Ok(CreateView(product) with
        {
            Details = product.DetailsJson is null ? [] : JsonSerializer.Deserialize<CatalogContentEndpoints.Detail[]>(product.DetailsJson),
            Media = product.MediaJson is null ? [] : JsonSerializer.Deserialize<CatalogContentEndpoints.Media[]>(product.MediaJson),
            Filters = product.FilterValues.Select(item => new CatalogContentEndpoints.FilterValue(item.FilterKey, item.Value)).ToArray(),
            PcSpec = includeSpec ? PcBuilds.PcCompatibility.ReadSpec(product) : null
        });
    }

    private static async Task<IResult> CreateAsync(
        WriteRequest input, HttpRequest request, AccountsDbContext database, CancellationToken cancellationToken)
    {
        if (!CanWrite(request, input))
        {
            return Results.BadRequest();
        }

        var product = new Product();
        Apply(product, input);
        database.Products.Add(product);
        var error = await SaveAsync(database, cancellationToken);
        return error ?? Results.Created($"{AdminProducts}/{product.Id}", CreateView(product));
    }

    private static async Task<IResult> UpdateAsync(Guid id, WriteRequest input, HttpRequest request,
        AccountsDbContext database, CancellationToken cancellationToken)
    {
        if (!CanWrite(request, input) || input.Version is null or < 1)
        {
            return Results.BadRequest();
        }

        var product = await database.Products.FindAsync([id], cancellationToken);
        if (product is null)
        {
            return Results.NotFound();
        }

        if (product.Version != input.Version)
        {
            return Results.Conflict();
        }

        Apply(product, input);
        return await SaveAsync(database, cancellationToken) ?? Results.NoContent();
    }

    private static bool CanWrite(HttpRequest request, WriteRequest input) =>
        request.Headers["X-KomputerServis-Request"] == "1"
        && Validator.TryValidateObject(input, new ValidationContext(input), null, validateAllProperties: true)
        && Categories.Contains(input.Category);

    private static void Apply(Product product, WriteRequest input)
    {
        product.Sku = input.Sku.ToUpperInvariant();
        product.Name = input.Name.Trim();
        product.SearchName = product.Name.ToUpperInvariant();
        product.Category = input.Category;
        product.Description = input.Description?.Trim();
        product.PriceMinor = input.PriceMinor!.Value;
        product.Stock = input.Stock!.Value;
        product.Published = input.Published!.Value;
        product.Version++;
    }

    private static async Task<IResult?> SaveAsync(AccountsDbContext database, CancellationToken cancellationToken)
    {
        try
        {
            await database.SaveChangesAsync(cancellationToken);
            return null;
        }
        catch (DbUpdateConcurrencyException)
        {
            return Results.Conflict();
        }
        catch (DbUpdateException exception) when (exception.InnerException is SqliteException { SqliteExtendedErrorCode: 2067 })
        {
            return Results.Conflict();
        }
    }
}
