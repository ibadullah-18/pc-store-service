using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using KomputerServis.Api.Administration;
using KomputerServis.Api.Catalog;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Store;

internal sealed class SitePage
{
    public required string Slug { get; init; }
    public required string Title { get; init; }
    public required string Body { get; init; }
    public bool Published { get; init; }
    public DateTime UpdatedUtc { get; init; }
}

internal sealed class SiteFooter
{
    public int Id { get; init; }
    public required string Content { get; init; }
}

internal static class SiteContentEndpoints
{
    internal sealed record PageInput(
        [property: Required, StringLength(160)] string Title,
        [property: Required, StringLength(40_000)] string Body, bool Published);
    internal sealed record Link([property: Required, StringLength(80)] string Label,
        [property: Required, StringLength(2048)] string Url);
    internal sealed record Footer(string[]? Phones, Link[]? SocialLinks, Link[]? Links,
        [property: EmailAddress, StringLength(254)] string? Email,
        [property: StringLength(400)] string? Address);

    private const int FooterId = 1;

    internal static void MapSiteContent(this WebApplication app)
    {
        var store = app.MapGroup("/api/store").RequireRateLimiting("catalog-public");
        store.MapGet("/footer", ReadFooterAsync);
        store.MapGet("/pages", (AccountsDbContext db, CancellationToken token) =>
            ListPagesAsync(db.SitePages.Where(page => page.Published), token));
        store.MapGet("/pages/{slug}", (string slug, AccountsDbContext db, CancellationToken token) =>
            GetPageAsync(db.SitePages.Where(page => page.Published), slug, token));

        var admin = app.MapGroup("/api/admin/site").RequireStaffPermission(StaffPermissions.SiteContent);
        admin.MapGet("/footer", ReadFooterAsync);
        admin.MapPut("/footer", SaveFooterAsync);
        admin.MapGet("/pages", (AccountsDbContext db, CancellationToken token) => ListPagesAsync(db.SitePages, token));
        admin.MapGet("/pages/{slug}", (string slug, AccountsDbContext db, CancellationToken token) =>
            GetPageAsync(db.SitePages, slug, token));
        admin.MapPut("/pages/{slug}", SavePageAsync);
    }

    private static async Task<IResult> ReadFooterAsync(AccountsDbContext database, CancellationToken token)
    {
        var stored = await database.SiteFooters.AsNoTracking().Where(item => item.Id == FooterId)
            .Select(item => item.Content).SingleOrDefaultAsync(token);
        return Results.Ok(stored is null ? new Footer([], [], [], null, null) : JsonSerializer.Deserialize<Footer>(stored));
    }

    private static async Task<IResult> SaveFooterAsync(Footer input, HttpRequest request,
        AccountsDbContext database, CancellationToken token)
    {
        if (!CanWrite(request) || !Valid(input) || input.Phones?.Length > 10
            || !ValidLinks(input.SocialLinks, externalOnly: true) || !ValidLinks(input.Links, externalOnly: false))
        {
            return Results.BadRequest();
        }

        var phones = (input.Phones ?? []).Select(RegistrationProfile.NormalizePhone).ToArray();
        if (phones.Any(number => number is null))
        {
            return Results.BadRequest();
        }

        var normalized = input with
        {
            Phones = phones.OfType<string>().Distinct().ToArray(), SocialLinks = Clean(input.SocialLinks),
            Links = Clean(input.Links), Email = input.Email?.Trim(), Address = input.Address?.Trim()
        };
        var json = JsonSerializer.Serialize(normalized);
        await database.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO SiteFooters (Id, Content) VALUES ({FooterId}, {json})
            ON CONFLICT (Id) DO UPDATE SET Content = excluded.Content
            """, token);
        return Results.NoContent();
    }

    private static async Task<IResult> ListPagesAsync(IQueryable<SitePage> pages, CancellationToken token) =>
        Results.Ok(await pages.AsNoTracking().OrderBy(page => page.Slug).Take(100)
            .Select(page => new { page.Slug, page.Title, page.Published }).ToListAsync(token));

    private static async Task<IResult> GetPageAsync(IQueryable<SitePage> pages, string slug, CancellationToken token)
    {
        if (!CatalogContentEndpoints.ValidSlug(slug))
        {
            return Results.BadRequest();
        }

        var page = await pages.AsNoTracking().SingleOrDefaultAsync(item => item.Slug == slug, token);
        return page is null ? Results.NotFound()
            : Results.Ok(new { page.Slug, page.Title, page.Body, page.Published, updatedUtc = DateTime.SpecifyKind(page.UpdatedUtc, DateTimeKind.Utc) });
    }

    private static async Task<IResult> SavePageAsync(string slug, PageInput input, HttpRequest request,
        AccountsDbContext database, CancellationToken token)
    {
        if (!CanWrite(request) || !CatalogContentEndpoints.ValidSlug(slug) || !Valid(input))
        {
            return Results.BadRequest();
        }

        var title = input.Title.Trim();
        await database.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO SitePages (Slug, Title, Body, Published, UpdatedUtc)
            VALUES ({slug}, {title}, {input.Body}, {input.Published}, {DateTime.UtcNow})
            ON CONFLICT (Slug) DO UPDATE SET Title = excluded.Title, Body = excluded.Body,
                Published = excluded.Published, UpdatedUtc = excluded.UpdatedUtc
            """, token);
        return Results.NoContent();
    }

    private static Link[] Clean(Link[]? links) =>
        (links ?? []).Select(link => new Link(link.Label.Trim(), link.Url.Trim())).ToArray();

    private static bool ValidLinks(Link[]? links, bool externalOnly) =>
        links is null || links.Length <= 30 && links.All(link => link is not null && Valid(link)
            && AllowedUrl(link.Url.Trim(), externalOnly));

    private static bool AllowedUrl(string value, bool externalOnly)
    {
        if (value.Contains('\\') || value.Any(char.IsControl))
        {
            return false;
        }

        if (!externalOnly && value.StartsWith('/') && !value.StartsWith("//", StringComparison.Ordinal))
        {
            return true;
        }

        return Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps
            && uri.UserInfo.Length == 0 && uri.Host.Length > 0;
    }

    private static bool Valid(object input) => Validator.TryValidateObject(input, new ValidationContext(input), null, true);

    private static bool CanWrite(HttpRequest request) => request.Headers["X-KomputerServis-Request"] == "1";
}
