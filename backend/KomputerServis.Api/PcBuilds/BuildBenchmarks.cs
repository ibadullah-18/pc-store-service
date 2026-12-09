using KomputerServis.Api.Administration;
using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using KomputerServis.Api.Catalog;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.PcBuilds;

internal sealed class BuildBenchmark
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public required string BuildKey { get; init; }
    public required string Title { get; init; }
    public required string Resolution { get; init; }
    public required string Preset { get; init; }
    public int AverageFps { get; init; }
    public required string SourceUrl { get; init; }
    public DateTime RecordedUtc { get; init; } = DateTime.UtcNow;
}

internal static class BuildBenchmarks
{
    internal sealed record Input(
        Guid[] ProductIds,
        [property: Required, StringLength(120)] string Title,
        [property: Required, StringLength(32)] string Resolution,
        [property: Required, StringLength(120)] string Preset,
        [property: Range(1, 5000)] int AverageFps,
        [property: Required, StringLength(2048)] string SourceUrl);

    internal static void MapBenchmarks(this WebApplication app)
    {
        var admin = app.MapGroup("/api/admin/pc-builds/benchmarks")
            .RequireStaffPermission(StaffPermissions.Catalog);
        admin.MapPost("", CreateAsync);
        admin.MapDelete("/{id:guid}", DeleteAsync);
    }

    internal static async Task<List<BuildBenchmark>> ForBuildAsync(
        IEnumerable<Product> products, AccountsDbContext database, CancellationToken token)
    {
        var key = BuildKey(products);
        return await database.BuildBenchmarks.AsNoTracking().Where(item => item.BuildKey == key)
            .OrderByDescending(item => item.RecordedUtc).ThenBy(item => item.Id).Take(30).ToListAsync(token);
    }

    internal static object View(BuildBenchmark item) =>
        new { item.Id, item.Title, item.Resolution, item.Preset, item.AverageFps, item.SourceUrl, item.RecordedUtc };

    private static async Task<IResult> CreateAsync(Input input, HttpRequest request,
        AccountsDbContext database, CancellationToken token)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1"
            || !Validator.TryValidateObject(input, new ValidationContext(input), null, true)
            || input.ProductIds is not { Length: 8 } || input.ProductIds.Distinct().Count() != 8
            || !Uri.TryCreate(input.SourceUrl.Trim(), UriKind.Absolute, out var source)
            || source.Scheme != Uri.UriSchemeHttps || source.UserInfo.Length != 0 || source.Host.Length == 0)
        {
            return Results.BadRequest();
        }

        var products = await database.Products.AsNoTracking().Where(product => product.Published
            && product.Category == "component" && input.ProductIds.Contains(product.Id)).ToListAsync(token);
        if (PcCompatibility.Check(products).Any(issue => issue.Code != "out-of-stock"))
        {
            return Results.Conflict();
        }

        var item = new BuildBenchmark
        {
            BuildKey = BuildKey(products), Title = input.Title.Trim(), Resolution = input.Resolution.Trim(),
            Preset = input.Preset.Trim(), AverageFps = input.AverageFps, SourceUrl = source.AbsoluteUri
        };
        database.BuildBenchmarks.Add(item);
        await database.SaveChangesAsync(token);
        return Results.Created($"/api/admin/pc-builds/benchmarks/{item.Id}", View(item));
    }

    private static async Task<IResult> DeleteAsync(Guid id, HttpRequest request,
        AccountsDbContext database, CancellationToken token)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1")
        {
            return Results.BadRequest();
        }

        var deleted = await database.BuildBenchmarks.Where(item => item.Id == id).ExecuteDeleteAsync(token);
        return deleted == 0 ? Results.NotFound() : Results.NoContent();
    }

    private static string BuildKey(IEnumerable<Product> products) => Convert.ToHexString(SHA256.HashData(
        JsonSerializer.SerializeToUtf8Bytes(products.OrderBy(product => product.Id)
            .Select(product => new { product.Id, product.PcSpecification }))));
}
