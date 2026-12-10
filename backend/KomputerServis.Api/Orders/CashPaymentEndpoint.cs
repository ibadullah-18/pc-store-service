using System.Security.Claims;
using KomputerServis.Api.Accounts;
using KomputerServis.Api.Administration;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Orders;

internal static class CashPaymentEndpoint
{
    internal sealed record Input(long? AmountMinor);

    internal static void MapCashPayment(this WebApplication app) =>
        app.MapPut("/api/admin/orders/{id:guid}/cash", RecordAsync)
            .RequireStaffPermission(StaffPermissions.CashPayments);

    private static async Task<IResult> RecordAsync(Guid id, Input input, HttpRequest request,
        ClaimsPrincipal user, AccountsDbContext database, CancellationToken token)
    {
        if (request.Headers["X-KomputerServis-Request"] != "1" || input.AmountMinor is null or <= 0)
        {
            return Results.BadRequest();
        }

        var order = await database.Orders.SingleOrDefaultAsync(item => item.Id == id, token);
        if (order is null)
        {
            return Results.NotFound();
        }

        if (input.AmountMinor != order.TotalMinor)
        {
            return Results.BadRequest(new { code = "amount-mismatch" });
        }

        if (order.CashReceivedUtc is not null)
        {
            return Results.NoContent();
        }

        if (order.Status is not ("shipped" or "delivered"))
        {
            return Results.Conflict(new { code = "order-not-ready-for-cash" });
        }

        order.CashReceivedUtc = DateTime.UtcNow;
        order.CashRecordedBy = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
        try
        {
            await database.SaveChangesAsync(token);
            return Results.NoContent();
        }
        catch (DbUpdateConcurrencyException)
        {
            var alreadyRecorded = await database.Orders.AsNoTracking()
                .AnyAsync(item => item.Id == id && item.CashReceivedUtc != null, token);
            return alreadyRecorded ? Results.NoContent() : Results.Conflict();
        }
    }
}
