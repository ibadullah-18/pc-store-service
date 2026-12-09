using System.Security.Claims;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Orders;

internal sealed class Basket
{
    public required string CustomerId { get; init; }
    public string ItemsJson { get; set; } = "[]";
    public long Version { get; set; }

    internal OrderEndpoints.LineInput[] Items() =>
        JsonSerializer.Deserialize<OrderEndpoints.LineInput[]>(ItemsJson)!;
}

internal static class BasketEndpoints
{
    internal sealed record Update(long? Version, OrderEndpoints.LineInput[] Items);

    internal static void MapBasket(this WebApplication app)
    {
        var basket = app.MapGroup("/api/basket").RequireAuthorization();
        basket.AddEndpointFilter(async (context, next) =>
        {
            context.HttpContext.Response.Headers.CacheControl = "no-store";
            return await next(context);
        });
        basket.MapGet("", GetAsync);
        basket.MapPut("", UpdateAsync).RequireRateLimiting("basket-write");
        basket.MapPost("/checkout", OrderEndpoints.CheckoutBasketAsync).RequireRateLimiting("order-write");
    }

    internal static bool ValidItems(OrderEndpoints.LineInput[]? items) =>
        items is { Length: <= 30 }
        && items.All(item => item is not null && item.ProductId != Guid.Empty && item.Quantity is >= 1 and <= 20)
        && items.Select(item => item.ProductId).Distinct().Count() == items.Length;

    private static async Task<IResult> GetAsync(ClaimsPrincipal user, AccountsDbContext database, CancellationToken token)
    {
        var customerId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
        var basket = await database.Baskets.AsNoTracking().SingleOrDefaultAsync(row => row.CustomerId == customerId, token);
        return Results.Ok(await ViewAsync(basket, database, token));
    }

    private static async Task<IResult> UpdateAsync(Update input, HttpRequest request, ClaimsPrincipal user,
        AccountsDbContext database, CancellationToken token)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1" || input.Version is null or < 0 || !ValidItems(input.Items))
        {
            return Results.BadRequest();
        }

        var customerId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
        var basket = await database.Baskets.FindAsync([customerId], token);
        if ((basket?.Version ?? 0) != input.Version)
        {
            return Results.Conflict();
        }

        var ids = input.Items.Select(item => item.ProductId).ToArray();
        if (await database.Products.CountAsync(product => product.Published && ids.Contains(product.Id), token) != ids.Length)
        {
            return Results.Conflict();
        }

        if (basket is null)
        {
            basket = new Basket { CustomerId = customerId };
            database.Baskets.Add(basket);
        }

        basket.Version++;
        basket.ItemsJson = JsonSerializer.Serialize(input.Items);
        try
        {
            await database.SaveChangesAsync(token);
        }
        catch (DbUpdateException exception) when (exception is DbUpdateConcurrencyException
            || exception.InnerException is SqliteException { SqliteExtendedErrorCode: 1555 or 2067 })
        {
            return Results.Conflict();
        }

        return Results.Ok(await ViewAsync(basket, database, token));
    }

    private static async Task<object> ViewAsync(Basket? basket, AccountsDbContext database, CancellationToken token)
    {
        var items = basket?.Items() ?? [];
        var ids = items.Select(item => item.ProductId).ToArray();
        var products = await database.Products.AsNoTracking().Where(product => product.Published && ids.Contains(product.Id))
            .ToDictionaryAsync(product => product.Id, token);
        var lines = items.Select(item =>
        {
            var product = products.GetValueOrDefault(item.ProductId);
            return new
            {
                item.ProductId, item.Quantity, Name = product?.Name, UnitPriceMinor = product?.PriceMinor,
                Available = product is not null && product.Stock >= item.Quantity,
                LineTotalMinor = item.Quantity * (long?)product?.PriceMinor
            };
        }).ToArray();

        return new { Version = basket?.Version ?? 0, Items = lines, SubtotalMinor = lines.Sum(line => line.LineTotalMinor ?? 0), Currency = "AZN" };
    }
}
