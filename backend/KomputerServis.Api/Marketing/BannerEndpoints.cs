using System.ComponentModel.DataAnnotations;
using KomputerServis.Api.Accounts;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Marketing;

internal sealed class StoreBanner
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public string Title { get; set; } = "";
    public string ImageUrl { get; set; } = "";
    public string? LinkUrl { get; set; }
    public DateTime StartsUtc { get; set; }
    public DateTime EndsUtc { get; set; }
    public bool Enabled { get; set; }
    public int SortOrder { get; set; }
}

internal static class BannerEndpoints
{
    internal sealed record Input(
        [property: Required, StringLength(120)] string Title,
        [property: Required, StringLength(2048)] string ImageUrl,
        [property: StringLength(2048)] string? LinkUrl,
        DateTimeOffset StartsUtc, DateTimeOffset EndsUtc,
        bool Enabled, [property: Range(0, 10_000)] int SortOrder);

    internal static void MapBanners(this WebApplication app)
    {
        app.MapGet("/api/store/banners", ListPublicAsync).RequireRateLimiting("catalog-public");

        var admin = app.MapGroup("/api/admin/banners")
            .RequireAuthorization(policy => policy.RequireRole(AdministratorProvisioning.Role));
        admin.MapGet("", async (AccountsDbContext database, CancellationToken token) =>
            (await database.StoreBanners.AsNoTracking().OrderBy(item => item.SortOrder)
                .ThenBy(item => item.Id).Take(100).ToListAsync(token)).Select(View));
        admin.MapPost("", (Input input, HttpRequest request, AccountsDbContext database, CancellationToken token) =>
            SaveAsync(null, input, request, database, token));
        admin.MapPut("/{id:guid}", (Guid id, Input input, HttpRequest request, AccountsDbContext database, CancellationToken token) =>
            SaveAsync(id, input, request, database, token));
        admin.MapDelete("/{id:guid}", DeleteAsync);
    }

    private static async Task<IResult> ListPublicAsync(AccountsDbContext database, CancellationToken token)
    {
        var now = DateTime.UtcNow;
        var banners = await database.StoreBanners.AsNoTracking()
            .Where(item => item.Enabled && item.StartsUtc <= now && item.EndsUtc > now)
            .OrderBy(item => item.SortOrder).ThenBy(item => item.Id).Take(20).ToListAsync(token);
        return Results.Ok(banners.Select(View));
    }

    private static async Task<IResult> SaveAsync(Guid? id, Input input, HttpRequest request,
        AccountsDbContext database, CancellationToken token)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1"
            || !Validator.TryValidateObject(input, new ValidationContext(input), null, true)
            || input.StartsUtc == default || input.EndsUtc <= input.StartsUtc || !IsHttps(input.ImageUrl.Trim()))
        {
            return Results.BadRequest();
        }

        var link = string.IsNullOrWhiteSpace(input.LinkUrl) ? null : input.LinkUrl.Trim();
        if (link is not null && !IsHttps(link)
            && (!link.StartsWith('/') || link.StartsWith("//", StringComparison.Ordinal)
                || link.Contains('\\') || link.Any(char.IsControl)))
        {
            return Results.BadRequest();
        }

        var banner = id is null ? new StoreBanner() : await database.StoreBanners.FindAsync([id.Value], token);
        if (banner is null)
        {
            return Results.NotFound();
        }

        banner.Title = input.Title.Trim();
        banner.ImageUrl = input.ImageUrl.Trim();
        banner.LinkUrl = link;
        banner.StartsUtc = input.StartsUtc.UtcDateTime;
        banner.EndsUtc = input.EndsUtc.UtcDateTime;
        banner.Enabled = input.Enabled;
        banner.SortOrder = input.SortOrder;
        if (id is null)
        {
            database.StoreBanners.Add(banner);
        }

        try
        {
            await database.SaveChangesAsync(token);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Results.Conflict();
        }

        return id is null ? Results.Created($"/api/admin/banners/{banner.Id}", View(banner)) : Results.Ok(View(banner));
    }

    private static async Task<IResult> DeleteAsync(Guid id, HttpRequest request, AccountsDbContext database, CancellationToken token)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1")
        {
            return Results.BadRequest();
        }

        var deleted = await database.StoreBanners.Where(item => item.Id == id).ExecuteDeleteAsync(token);
        return deleted == 0 ? Results.NotFound() : Results.NoContent();
    }

    private static bool IsHttps(string value) => !value.Contains('\\') && !value.Any(char.IsControl)
        && Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps
        && uri.UserInfo.Length == 0 && uri.Host.Length > 0;

    private static object View(StoreBanner item) => new
    {
        item.Id, item.Title, item.ImageUrl, item.LinkUrl,
        StartsUtc = DateTime.SpecifyKind(item.StartsUtc, DateTimeKind.Utc),
        EndsUtc = DateTime.SpecifyKind(item.EndsUtc, DateTimeKind.Utc),
        item.Enabled, item.SortOrder
    };
}
