using KomputerServis.Api.Administration;
using System.ComponentModel.DataAnnotations;
using KomputerServis.Api.Accounts;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Marketing;

internal sealed class Promotion
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public string Title { get; set; } = "";
    public string? Code { get; set; }
    public int Percent { get; set; }
    public long MinimumSubtotalMinor { get; set; }
    public int? MaxUses { get; set; }
    public int Uses { get; set; }
    public DateTime StartsUtc { get; set; }
    public DateTime EndsUtc { get; set; }
    public bool Enabled { get; set; }
    public long Version { get; set; }

    public long Discount(long subtotal) => subtotal * Percent / 100;
}

internal static class PromotionEndpoints
{
    internal sealed record Input(
        [property: Required, StringLength(120)] string Title,
        [property: StringLength(32), RegularExpression("[A-Za-z0-9][A-Za-z0-9_-]*")] string? Code,
        [property: Range(1, 100)] int Percent,
        [property: Range(0, int.MaxValue)] int MinimumSubtotalMinor,
        [property: Range(1, 1_000_000)] int? MaxUses,
        DateTimeOffset StartsUtc, DateTimeOffset EndsUtc,
        bool Enabled, long? Version);

    internal static void MapPromotions(this WebApplication app)
    {
        var admin = app.MapGroup("/api/admin/promotions")
            .RequireStaffPermission(StaffPermissions.Marketing);
        admin.MapGet("", async (AccountsDbContext database, CancellationToken token) =>
            (await database.Promotions.AsNoTracking().OrderByDescending(item => item.StartsUtc)
                .ThenBy(item => item.Id).Take(100).ToListAsync(token)).Select(View));
        admin.MapPost("", CreateAsync);
        admin.MapPut("/{id:guid}", UpdateAsync);
    }

    internal static string? NormalizeCode(string? code) =>
        string.IsNullOrWhiteSpace(code) ? null : code.Trim().ToUpperInvariant();

    internal static Task<Promotion?> FindEligibleAsync(AccountsDbContext database, string? code, long subtotal, CancellationToken token)
    {
        var now = DateTime.UtcNow;
        return database.Promotions.Where(item => item.Code == code && item.Enabled
            && item.StartsUtc <= now && item.EndsUtc > now && item.MinimumSubtotalMinor <= subtotal
            && (item.MaxUses == null || item.Uses < item.MaxUses))
            .OrderByDescending(item => item.Percent).ThenBy(item => item.Id).FirstOrDefaultAsync(token);
    }

    private static async Task<IResult> CreateAsync(Input input, HttpRequest request, AccountsDbContext database, CancellationToken token)
    {
        if (!Valid(input, request))
        {
            return Results.BadRequest();
        }

        var promotion = new Promotion();
        Apply(promotion, input);
        database.Promotions.Add(promotion);
        return await SaveAsync(database, token) ?? Results.Created($"/api/admin/promotions/{promotion.Id}", View(promotion));
    }

    private static async Task<IResult> UpdateAsync(Guid id, Input input, HttpRequest request, AccountsDbContext database, CancellationToken token)
    {
        if (!Valid(input, request) || input.Version is null or < 1)
        {
            return Results.BadRequest();
        }

        var promotion = await database.Promotions.FindAsync([id], token);
        if (promotion is null)
        {
            return Results.NotFound();
        }

        if (promotion.Version != input.Version || input.MaxUses < promotion.Uses)
        {
            return Results.Conflict();
        }

        Apply(promotion, input);
        return await SaveAsync(database, token) ?? Results.Ok(View(promotion));
    }

    private static bool Valid(Input input, HttpRequest request) =>
        request.Headers["X-KomputerServis-Request"] == "1"
        && Validator.TryValidateObject(input, new ValidationContext(input), null, true)
        && input.StartsUtc != default && input.EndsUtc > input.StartsUtc;

    private static void Apply(Promotion promotion, Input input)
    {
        promotion.Title = input.Title.Trim();
        promotion.Code = NormalizeCode(input.Code);
        promotion.Percent = input.Percent;
        promotion.MinimumSubtotalMinor = input.MinimumSubtotalMinor;
        promotion.MaxUses = input.MaxUses;
        promotion.StartsUtc = input.StartsUtc.UtcDateTime;
        promotion.EndsUtc = input.EndsUtc.UtcDateTime;
        promotion.Enabled = input.Enabled;
        promotion.Version++;
    }

    private static async Task<IResult?> SaveAsync(AccountsDbContext database, CancellationToken token)
    {
        try
        {
            await database.SaveChangesAsync(token);
            return null;
        }
        catch (DbUpdateException exception) when (exception is DbUpdateConcurrencyException
            || exception.InnerException is SqliteException { SqliteExtendedErrorCode: 2067 })
        {
            return Results.Conflict();
        }
    }

    private static object View(Promotion item) => new
    {
        item.Id, item.Title, item.Code, item.Percent, item.MinimumSubtotalMinor, item.Uses, item.MaxUses,
        StartsUtc = DateTime.SpecifyKind(item.StartsUtc, DateTimeKind.Utc),
        EndsUtc = DateTime.SpecifyKind(item.EndsUtc, DateTimeKind.Utc),
        item.Enabled, item.Version
    };
}
