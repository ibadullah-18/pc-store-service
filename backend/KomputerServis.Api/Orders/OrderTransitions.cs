using KomputerServis.Api.Accounts;
using Microsoft.EntityFrameworkCore;

namespace KomputerServis.Api.Orders;

internal static class OrderTransitions
{
    internal static async Task<bool> TryApplyAsync(Order order, string target, DateTime now, AccountsDbContext database,
        CancellationToken token)
    {
        if ((order.Status, target) is not (("pending", "confirmed" or "cancelled" or "expired")
            or ("confirmed", "shipped" or "cancelled") or ("shipped", "delivered")))
        {
            return false;
        }

        if (target is "cancelled" or "expired")
        {
            if (order.CashReceivedUtc is not null)
            {
                return false;
            }

            var ids = order.Items.Select(item => item.ProductId).ToArray();
            var products = await database.Products.Where(product => ids.Contains(product.Id)).ToDictionaryAsync(product => product.Id, token);
            if (order.Items.Any(item => !products.TryGetValue(item.ProductId, out var product)
                || product.Stock > int.MaxValue - item.Quantity))
            {
                return false;
            }

            foreach (var item in order.Items)
            {
                var product = products[item.ProductId];
                product.Stock += item.Quantity;
                product.Version++;
            }
        }

        order.Status = target;
        order.UpdatedUtc = now;
        order.StatusChanges.Add(new OrderStatusChange { Status = target, ChangedUtc = now });
        await database.SaveChangesAsync(token);
        return true;
    }
}

internal sealed class ReservationExpiry(IServiceScopeFactory scopes, ILogger<ReservationExpiry> logger)
    : BackgroundService
{
    internal static async Task<int> ReleaseAsync(AccountsDbContext database, DateTime now, CancellationToken token)
    {
        var ids = await database.Orders.AsNoTracking()
            .Where(order => order.Status == "pending" && order.ReservationExpiresUtc <= now)
            .OrderBy(order => order.ReservationExpiresUtc).Select(order => order.Id).Take(25).ToListAsync(token);
        var released = 0;
        foreach (var id in ids)
        {
            var order = await database.Orders.Include(order => order.Items)
                .SingleOrDefaultAsync(order => order.Id == id && order.Status == "pending" && order.ReservationExpiresUtc <= now, token);
            if (order is null)
            {
                continue;
            }

            try
            {
                if (await OrderTransitions.TryApplyAsync(order, "expired", now, database, token))
                {
                    released++;
                }
            }
            catch (DbUpdateConcurrencyException)
            {
                // Another request confirmed, cancelled, or expired this order first.
            }
            finally
            {
                database.ChangeTracker.Clear();
            }
        }

        return released;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var released = await ReleaseAsync(scope.ServiceProvider.GetRequiredService<AccountsDbContext>(),
                    DateTime.UtcNow, stoppingToken);
                if (released > 0)
                {
                    logger.LogInformation("Released inventory for {OrderCount} expired reservations.", released);
                }
            }
            catch (Exception exception) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogError(exception, "Failed to release expired order reservations.");
            }
        }
    }
}
