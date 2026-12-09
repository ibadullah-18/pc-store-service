using KomputerServis.Api.Administration;
using KomputerServis.Api.Accounts;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.PcBuilds;

internal static class PcBuildEndpoints
{
    internal sealed record Selection(Guid[] ProductIds);

    internal static void MapPcBuilds(this WebApplication app)
    {
        app.MapPost("/api/pc-builds/check", CheckAsync).RequireRateLimiting("catalog-public");
        app.MapGet("/api/pc-builds/parts", ListAsync).RequireRateLimiting("catalog-public");
        app.MapPut("/api/admin/catalog/products/{id:guid}/pc-spec", SetSpecAsync)
            .RequireStaffPermission(StaffPermissions.Catalog);
    }

    private static async Task<IResult> SetSpecAsync(Guid id, PartSpec input, HttpRequest request,
        AccountsDbContext database, CancellationToken token)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1" || !input.IsValid())
        {
            return Results.BadRequest();
        }

        var specification = input.Normalize();
        var updated = await database.Products.Where(product => product.Id == id && product.Category == "component")
            .ExecuteUpdateAsync(setters => setters.SetProperty(product => product.PcPartKind, input.Kind)
                .SetProperty(product => product.PcSpecification, specification)
                .SetProperty(product => product.Version, product => product.Version + 1), token);
        return updated == 0 ? Results.NotFound() : Results.NoContent();
    }

    private static async Task<IResult> ListAsync(string? kind, int? page, AccountsDbContext database, CancellationToken token)
    {
        var currentPage = page ?? 1;
        if (currentPage is < 1 or > 10_000 || kind is not null && !PartSpec.Kinds.Contains(kind))
        {
            return Results.BadRequest();
        }

        var products = await database.Products.AsNoTracking()
            .Where(product => product.Published && product.Category == "component" && product.PcPartKind != null
                && (kind == null || product.PcPartKind == kind))
            .OrderBy(product => product.SearchName).ThenBy(product => product.Id)
            .Skip((currentPage - 1) * 25).Take(26).ToListAsync(token);

        return Results.Ok(new
        {
            items = products.Take(25).Select(product => new
            {
                product.Id, product.Sku, product.Name, product.Stock, product.PriceMinor, Specification = PcCompatibility.ReadSpec(product)
            }),
            currency = "AZN", page = currentPage, hasMore = products.Count > 25
        });
    }

    private static async Task<IResult> CheckAsync(Selection input, AccountsDbContext database, CancellationToken token)
    {
        if (input.ProductIds is not { Length: > 0 and <= 8 }
            || input.ProductIds.Any(id => id == Guid.Empty)
            || input.ProductIds.Distinct().Count() != input.ProductIds.Length)
        {
            return Results.BadRequest();
        }

        var products = await database.Products.AsNoTracking().Where(product => product.Published
            && product.Category == "component" && input.ProductIds.Contains(product.Id)).ToListAsync(token);
        if (products.Count != input.ProductIds.Length)
        {
            return Results.NotFound();
        }

        var issues = PcCompatibility.Check(products);
        var benchmarks = issues.All(issue => issue.Code == "out-of-stock")
            ? await BuildBenchmarks.ForBuildAsync(products, database, token)
            : [];
        return Results.Ok(new
        {
            totalMinor = products.Sum(product => (long)product.PriceMinor),
            currency = "AZN", canOrder = issues.Count == 0, issues, benchmarks = benchmarks.Select(BuildBenchmarks.View)
        });
    }
}
