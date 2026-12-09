using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Accounts;

internal sealed class SavedAddress
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public required string CustomerId { get; init; }
    public string Label { get; set; } = "";
    public string Address { get; set; } = "";
    public string? Metro { get; set; }
    public string? Note { get; set; }
}

internal static class AddressEndpoints
{
    internal sealed record Input(
        [property: Required, StringLength(60)] string Label,
        [property: Required, StringLength(400)] string Address,
        [property: StringLength(100)] string? Metro,
        [property: StringLength(500)] string? Note);

    internal static void MapAddresses(this WebApplication app)
    {
        var addresses = app.MapGroup("/api/accounts/addresses").RequireAuthorization();
        addresses.AddEndpointFilter(async (context, next) =>
        {
            context.HttpContext.Response.Headers.CacheControl = "no-store";
            return await next(context);
        });
        addresses.MapGet("", ListAsync);
        addresses.MapGet("/{id:guid}", GetAsync);
        addresses.MapPost("", (Input input, HttpRequest request, ClaimsPrincipal user, AccountsDbContext database, CancellationToken token) =>
            SaveAsync(null, input, request, user, database, token)).RequireRateLimiting("basket-write");
        addresses.MapPut("/{id:guid}", (Guid id, Input input, HttpRequest request, ClaimsPrincipal user, AccountsDbContext database, CancellationToken token) =>
            SaveAsync(id, input, request, user, database, token)).RequireRateLimiting("basket-write");
        addresses.MapDelete("/{id:guid}", DeleteAsync).RequireRateLimiting("basket-write");
    }

    internal static IQueryable<SavedAddress> Owned(AccountsDbContext database, string customerId) =>
        database.SavedAddresses.Where(address => address.CustomerId == customerId);

    private static string CustomerId(ClaimsPrincipal user) => user.FindFirstValue(ClaimTypes.NameIdentifier)!;

    private static async Task<IResult> ListAsync(ClaimsPrincipal user, AccountsDbContext database, CancellationToken token)
    {
        var entries = await Owned(database, CustomerId(user)).AsNoTracking()
            .OrderBy(address => address.Label).ThenBy(address => address.Id).ToListAsync(token);
        return Results.Ok(entries.Select(View));
    }

    private static async Task<IResult> GetAsync(Guid id, ClaimsPrincipal user, AccountsDbContext database, CancellationToken token)
    {
        var address = await Owned(database, CustomerId(user)).AsNoTracking()
            .SingleOrDefaultAsync(address => address.Id == id, token);
        return address is null ? Results.NotFound() : Results.Ok(View(address));
    }

    private static async Task<IResult> SaveAsync(Guid? id, Input input, HttpRequest request, ClaimsPrincipal user,
        AccountsDbContext database, CancellationToken token)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1"
            || !Validator.TryValidateObject(input, new ValidationContext(input), null, true))
        {
            return Results.BadRequest();
        }

        var customerId = CustomerId(user);
        var label = input.Label.Trim();
        var address = input.Address.Trim();
        var metro = Optional(input.Metro);
        var note = Optional(input.Note);

        if (id is null)
        {
            // Serialize the limit check and insertion in SQLite.
            await using var transaction = await database.Database.BeginTransactionAsync(token);
            if (await Owned(database, customerId).CountAsync(token) >= 20)
            {
                return Results.Conflict(new { code = "address-limit" });
            }

            var entry = new SavedAddress { CustomerId = customerId, Label = label, Address = address, Metro = metro, Note = note };
            database.SavedAddresses.Add(entry);
            await database.SaveChangesAsync(token);
            await transaction.CommitAsync(token);
            return Results.Created($"/api/accounts/addresses/{entry.Id}", View(entry));
        }

        var changed = await Owned(database, customerId).Where(entry => entry.Id == id.Value)
            .ExecuteUpdateAsync(setters => setters.SetProperty(entry => entry.Label, label)
                .SetProperty(entry => entry.Address, address).SetProperty(entry => entry.Metro, metro)
                .SetProperty(entry => entry.Note, note), token);
        return changed == 0 ? Results.NotFound() : Results.NoContent();
    }

    private static async Task<IResult> DeleteAsync(Guid id, HttpRequest request, ClaimsPrincipal user,
        AccountsDbContext database, CancellationToken token)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1")
        {
            return Results.BadRequest();
        }

        var deleted = await Owned(database, CustomerId(user)).Where(entry => entry.Id == id).ExecuteDeleteAsync(token);
        return deleted == 0 ? Results.NotFound() : Results.NoContent();
    }

    private static object View(SavedAddress entry) => new { entry.Id, entry.Label, entry.Address, entry.Metro, entry.Note };

    private static string? Optional(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();
}
