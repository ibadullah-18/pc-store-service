using KomputerServis.Api.Administration;
using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using KomputerServis.Api.Accounts;
using KomputerServis.Api.Marketing;
using KomputerServis.Api.PcBuilds;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Orders;

internal static class OrderEndpoints
{
    internal sealed record Checkout(
        Guid RequestId,
        [property: Required, StringLength(400)] string Address,
        [property: StringLength(100)] string? Metro,
        [property: StringLength(500)] string? Note,
        LineInput[] Items,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingDefault)] bool IsPcBuild = false,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] long? BasketVersion = null,
        [property: StringLength(32), JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? PromoCode = null,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] Guid? SavedAddressId = null);

    internal sealed record LineInput(Guid ProductId, int Quantity);
    internal sealed record BasketCheckout(Guid RequestId, string? Address, string? Metro, string? Note, long Version, string? PromoCode, Guid? SavedAddressId);

    internal static async Task<IResult> CheckoutBasketAsync(BasketCheckout request, ClaimsPrincipal user, HttpRequest http,
        HttpResponse response, AccountsDbContext database, CancellationToken token)
    {
        if (http.Headers["X-KomputerServis-Request"] != "1" || request.RequestId == Guid.Empty || request.Version < 1
            || (request.SavedAddressId.HasValue && (request.Address is not null || request.Metro is not null)))
        {
            return Results.BadRequest();
        }

        var customerId = CustomerId(user);
        var existing = await FindRequestAsync(database, customerId, request.RequestId, token);
        var basket = existing is null ? await database.Baskets.FindAsync([customerId], token) : null;
        if (existing is null && (basket is null || basket.Version != request.Version))
        {
            existing = await FindRequestAsync(database, customerId, request.RequestId, token);
            if (existing is null)
            {
                return Results.Conflict();
            }

            basket = null;
        }

        var address = request.Address;
        var metro = request.Metro;
        var note = request.Note;
        if (request.SavedAddressId is Guid addressId)
        {
            if (existing is not null)
            {
                address = existing.Address;
                metro = existing.Metro;
                note ??= existing.Note;
            }
            else
            {
                var saved = await AddressEndpoints.Owned(database, customerId).AsNoTracking()
                    .SingleOrDefaultAsync(entry => entry.Id == addressId, token);
                if (saved is null)
                {
                    return Results.NotFound();
                }

                address = saved.Address;
                metro = saved.Metro;
                note ??= saved.Note;
            }
        }

        var items = existing?.Items.Select(line => new LineInput(line.ProductId, line.Quantity)).ToArray() ?? basket!.Items();
        return await CreateCoreAsync(new Checkout(request.RequestId, address!, metro, note, items,
            BasketVersion: request.Version, PromoCode: request.PromoCode, SavedAddressId: request.SavedAddressId),
            user, http, response, database, token, basket);
    }
    internal sealed record StatusInput(string Status);

    internal static void MapOrders(this WebApplication app)
    {
        var orders = app.MapGroup("/api/orders").RequireAuthorization();
        orders.MapPost("", CreateAsync).RequireRateLimiting("order-write");
        orders.MapGet("", (ClaimsPrincipal user, AccountsDbContext database, HttpResponse response,
            CancellationToken token) => ListAsync(database.Orders.Where(order => order.CustomerId == CustomerId(user)),
            response, token));
        orders.MapGet("/{id:guid}", (Guid id, ClaimsPrincipal user, AccountsDbContext database,
            HttpResponse response, CancellationToken token) =>
            GetAsync(database.Orders.Where(order => order.CustomerId == CustomerId(user)), id, response, token));

        var admin = app.MapGroup("/api/admin/orders")
            .RequireStaffPermission(StaffPermissions.Orders);
        admin.MapGet("", (string? status, int? page, int? pageSize, AccountsDbContext database,
            HttpResponse response, CancellationToken token) =>
            ListAsync(database.Orders, response, token, status, page, pageSize));
        admin.MapGet("/{id:guid}", GetAdminAsync);
        admin.MapPut("/{id:guid}/status", UpdateStatusAsync);
    }

    private static async Task<IResult> CreateAsync(Checkout input, ClaimsPrincipal user, HttpRequest request,
        HttpResponse response, AccountsDbContext database, CancellationToken cancellationToken) =>
        input is { BasketVersion: not null } or { SavedAddressId: not null } ? Results.BadRequest()
            : await CreateCoreAsync(input, user, request, response, database, cancellationToken);

    private static async Task<IResult> CreateCoreAsync(Checkout input, ClaimsPrincipal user, HttpRequest request,
        HttpResponse response, AccountsDbContext database, CancellationToken cancellationToken, Basket? basket = null)
    {
        response.Headers.CacheControl = "no-store";
        if (request.Headers["X-KomputerServis-Request"] != "1" || input.RequestId == Guid.Empty
            || !Validator.TryValidateObject(input, new ValidationContext(input), null, true)
            || input.Items is not { Length: > 0 } || !BasketEndpoints.ValidItems(input.Items))
        {
            return Results.BadRequest();
        }

        input = input with
        {
            Address = input.Address.Trim(), Metro = Optional(input.Metro), Note = Optional(input.Note),
            PromoCode = PromotionEndpoints.NormalizeCode(input.PromoCode),
            Items = input.Items.OrderBy(item => item.ProductId).ToArray()
        };
        var customerId = CustomerId(user);
        var hash = Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(input)));
        var existing = await FindRequestAsync(database, customerId, input.RequestId, cancellationToken);
        if (existing is not null)
        {
            return Replay(existing, hash);
        }

        var productIds = input.Items.Select(item => item.ProductId).ToArray();
        var products = await database.Products.Where(product => product.Published && productIds.Contains(product.Id))
            .ToDictionaryAsync(product => product.Id, cancellationToken);
        if (input.IsPcBuild && (products.Count != input.Items.Length || input.Items.Any(item => item.Quantity != 1)
            || products.Values.Any(product => product.Category != "component")))
        {
            return Results.Conflict();
        }

        if (input.IsPcBuild)
        {
            var issues = PcCompatibility.Check(products.Values);
            if (issues.Count != 0)
            {
                return Results.Conflict(new { issues });
            }
        }

        var items = new List<OrderLine>(input.Items.Length);

        foreach (var item in input.Items)
        {
            if (!products.TryGetValue(item.ProductId, out var product) || product.Stock < item.Quantity)
            {
                return Results.Conflict();
            }

            product.Stock -= item.Quantity;
            product.Version++;
            items.Add(new OrderLine
            {
                ProductId = product.Id, Sku = product.Sku, Name = product.Name,
                UnitPriceMinor = product.PriceMinor, Quantity = item.Quantity
            });
        }

        var subtotal = items.Sum(item => (long)item.UnitPriceMinor * item.Quantity);
        var promotion = await PromotionEndpoints.FindEligibleAsync(database, input.PromoCode, subtotal, cancellationToken);
        var discount = promotion?.Discount(subtotal) ?? 0;
        if (input.PromoCode is not null && discount == 0)
        {
            return Results.Conflict(new { code = "promo-unavailable" });
        }

        if (promotion is not null && discount > 0)
        {
            promotion.Uses++;
            promotion.Version++;
        }

        var reservationHours = request.HttpContext.RequestServices.GetRequiredService<IConfiguration>()
            .GetValue("Orders:ReservationHours", 24);
        var order = new Order
        {
            CustomerId = customerId, RequestId = input.RequestId, RequestHash = hash,
            Address = input.Address, Metro = input.Metro, Note = input.Note,
            ReservationExpiresUtc = DateTime.UtcNow.AddHours(Math.Clamp(reservationHours, 1, 168)),
            TotalMinor = subtotal - discount, DiscountMinor = discount,
            PromotionTitle = discount > 0 ? promotion!.Title : null, PromoCode = input.PromoCode, Items = items
        };
        database.Orders.Add(order);
        if (basket is not null)
        {
            basket.ItemsJson = "[]";
            basket.Version++;
        }

        try
        {
            // EF Core saves the order, its lines and every stock change in one transaction.
            await database.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception is DbUpdateConcurrencyException
            || exception.InnerException is SqliteException { SqliteExtendedErrorCode: 2067 })
        {
            var winner = await FindRequestAsync(database, customerId, input.RequestId, cancellationToken);
            return winner is null ? Results.Conflict() : Replay(winner, hash);
        }

        return Results.Created($"/api/orders/{order.Id}", View(order));
    }

    private static async Task<IResult> UpdateStatusAsync(Guid id, StatusInput input, HttpRequest request,
        AccountsDbContext database, CancellationToken cancellationToken)
    {
        if (input.Status == "completed")
        {
            input = input with { Status = "delivered" };
        }

        if (request.Headers["X-KomputerServis-Request"] != "1"
            || input.Status is not ("confirmed" or "shipped" or "delivered" or "cancelled"))
        {
            return Results.BadRequest();
        }

        var order = await database.Orders.Include(order => order.Items)
            .SingleOrDefaultAsync(order => order.Id == id, cancellationToken);
        if (order is null)
        {
            return Results.NotFound();
        }

        if (order.Status == input.Status)
        {
            return Results.NoContent();
        }

        var now = DateTime.UtcNow;
        if (input.Status == "confirmed" && order.ReservationExpiresUtc <= now)
        {
            return Results.Conflict(new { code = "reservation-expired" });
        }

        try
        {
            return await OrderTransitions.TryApplyAsync(order, input.Status, now, database, cancellationToken)
                ? Results.NoContent() : Results.Conflict();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Results.Conflict();
        }
    }

    private static async Task<IResult> ListAsync(IQueryable<Order> orders, HttpResponse response, CancellationToken token,
        string? status = null, int? page = null, int? pageSize = null)
    {
        response.Headers.CacheControl = "no-store";
        var currentPage = page ?? 1;
        var size = pageSize ?? 50;
        if (currentPage is < 1 or > 10_000 || size is < 1 or > 100
            || status is not (null or "pending" or "confirmed" or "shipped" or "delivered" or "completed" or "cancelled" or "expired"))
        {
            return Results.BadRequest();
        }

        if (status is not null)
        {
            var storedStatus = status == "completed" ? "delivered" : status;
            orders = orders.Where(order => order.Status == storedStatus);
        }

        return Results.Ok(await orders.AsNoTracking().OrderByDescending(order => order.CreatedUtc)
            .ThenByDescending(order => order.Id).Skip((currentPage - 1) * size).Take(size)
            .Select(order => new { order.Id, order.Status, order.TotalMinor, order.CreatedUtc, order.UpdatedUtc, PaymentStatus = order.TotalMinor == 0 ? "not-required" : order.CashReceivedUtc != null ? "received" : "pending", Currency = "AZN" })
            .ToListAsync(token));
    }

    private static async Task<IResult> GetAsync(IQueryable<Order> orders, Guid id, HttpResponse response, CancellationToken token)
    {
        response.Headers.CacheControl = "no-store";
        var order = await WithDetails(orders).SingleOrDefaultAsync(order => order.Id == id, token);
        return order is null ? Results.NotFound() : Results.Ok(View(order));
    }

    private static Task<Order?> FindRequestAsync(AccountsDbContext database, string customerId, Guid requestId,
        CancellationToken token) => WithDetails(database.Orders)
        .SingleOrDefaultAsync(order => order.CustomerId == customerId && order.RequestId == requestId, token);

    private static IResult Replay(Order order, string hash) =>
        order.RequestHash == hash ? Results.Ok(View(order)) : Results.Conflict();

    private static async Task<IResult> GetAdminAsync(Guid id, AccountsDbContext database, HttpResponse response,
        CancellationToken token)
    {
        response.Headers.CacheControl = "no-store";
        var order = await WithDetails(database.Orders).SingleOrDefaultAsync(row => row.Id == id, token);
        if (order is null)
        {
            return Results.NotFound();
        }

        var customer = await database.Users.AsNoTracking().Where(user => user.Id == order.CustomerId)
            .Select(user => new { user.FirstName, user.LastName, user.PhoneNumber }).SingleOrDefaultAsync(token);
        return Results.Ok(View(order) with
        {
            CustomerName = customer is null ? null : $"{customer.FirstName} {customer.LastName}",
            CustomerPhone = customer?.PhoneNumber,
            CashRecordedBy = order.CashRecordedBy
        });
    }

    private static IQueryable<Order> WithDetails(IQueryable<Order> orders) =>
        orders.AsNoTracking().Include(order => order.Items).Include(order => order.StatusChanges).AsSplitQuery();

    private sealed record TimelineEntry(string Status, DateTime ChangedUtc);
    private sealed record LineView(Guid ProductId, string Sku, string Name, int UnitPriceMinor, int Quantity);

    private sealed record OrderView(Guid Id, string Status, string Address, string? Metro, string? Note, long TotalMinor,
        DateTime CreatedUtc, DateTime UpdatedUtc, IEnumerable<LineView> Items, IEnumerable<TimelineEntry> Timeline)
    {
        public string Currency => "AZN";
        public long SubtotalMinor => TotalMinor + DiscountMinor;
        public string PaymentMethod => "cash";
        public string PaymentStatus => TotalMinor == 0 ? "not-required" : CashReceivedUtc is null ? "pending" : "received";
        public DateTime? CashReceivedUtc { get; init; }
        public DateTime? ReservationExpiresUtc { get; init; }
        public long CashReceivedMinor => CashReceivedUtc is null ? 0 : TotalMinor;
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? CashRecordedBy { get; init; }
        public long DiscountMinor { get; init; }
        public string? PromotionTitle { get; init; }
        public string? PromoCode { get; init; }

        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? CustomerName { get; init; }

        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? CustomerPhone { get; init; }
    }

    private static OrderView View(Order order)
    {
        var created = DateTime.SpecifyKind(order.CreatedUtc, DateTimeKind.Utc);
        var timeline = order.StatusChanges.OrderBy(change => change.Id)
            .Select(change => new TimelineEntry(change.Status, DateTime.SpecifyKind(change.ChangedUtc, DateTimeKind.Utc)))
            .Prepend(new TimelineEntry("pending", created));

        return new OrderView(order.Id, order.Status, order.Address, order.Metro, order.Note, order.TotalMinor,
            created, DateTime.SpecifyKind(order.UpdatedUtc, DateTimeKind.Utc),
            order.Items.Select(item => new LineView(item.ProductId, item.Sku, item.Name, item.UnitPriceMinor, item.Quantity)),
            timeline)
        {
            DiscountMinor = order.DiscountMinor, PromotionTitle = order.PromotionTitle, PromoCode = order.PromoCode,
            ReservationExpiresUtc = order.ReservationExpiresUtc is DateTime expiry ? DateTime.SpecifyKind(expiry, DateTimeKind.Utc) : null,
            CashReceivedUtc = order.CashReceivedUtc is DateTime utc ? DateTime.SpecifyKind(utc, DateTimeKind.Utc) : null
        };
    }

    private static string CustomerId(ClaimsPrincipal user) => user.FindFirstValue(ClaimTypes.NameIdentifier)!;

    private static string? Optional(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
