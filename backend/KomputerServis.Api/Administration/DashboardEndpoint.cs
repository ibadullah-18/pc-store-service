using KomputerServis.Api.Accounts;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace KomputerServis.Api.Administration;

internal static class DashboardEndpoint
{
    private static readonly TimeZoneInfo Baku = TimeZoneInfo.FindSystemTimeZoneById("Asia/Baku");

    internal static void MapDashboard(this WebApplication app) =>
        app.MapGet("/api/admin/dashboard", GetAsync).RequireStaffPermission(StaffPermissions.Dashboard);

    private static async Task<IResult> GetAsync(AccountsDbContext database, HealthCheckService checks,
        IConfiguration configuration, HttpResponse response, CancellationToken token)
    {
        response.Headers.CacheControl = "no-store";
        var now = DateTime.UtcNow;
        var local = TimeZoneInfo.ConvertTimeFromUtc(now, Baku).Date;
        var weekStart = local.AddDays(-((int)local.DayOfWeek + 6) % 7);
        var monthStart = new DateTime(local.Year, local.Month, 1);
        var day = await PeriodAsync(database, local, now, token);
        var week = await PeriodAsync(database, weekStart, now, token);
        var month = await PeriodAsync(database, monthStart, now, token);
        var repairCounts = await database.Repairs.AsNoTracking().GroupBy(repair => repair.Status)
            .Select(group => new { Status = group.Key, Count = group.Count() }).ToListAsync(token);
        var health = await checks.CheckHealthAsync(check => check.Tags.Contains("ready"), token);
        var analyticsProperty = configuration["Analytics:PropertyId"];

        return Results.Ok(new
        {
            asOfUtc = now, timezone = Baku.Id, currency = "AZN", day, week, month,
            siteStatus = health.Status.ToString().ToLowerInvariant(), repairs = repairCounts,
            analytics = new { endpoint = "/api/admin/dashboard/analytics", status = string.IsNullOrWhiteSpace(analyticsProperty) ? "not-configured" : "configured" }
        });
    }

    private static async Task<object> PeriodAsync(AccountsDbContext database, DateTime localStart, DateTime now, CancellationToken token)
    {
        var start = TimeZoneInfo.ConvertTimeToUtc(localStart, Baku);
        var orders = await database.Orders.CountAsync(order => order.CreatedUtc >= start && order.CreatedUtc <= now, token);
        var repairs = await database.Repairs.CountAsync(repair => repair.CreatedUtc >= start && repair.CreatedUtc <= now, token);
        var deliveredRevenueMinor = await database.Orders.Where(order => order.Status == "delivered"
            && order.UpdatedUtc >= start && order.UpdatedUtc <= now).SumAsync(order => order.TotalMinor, token);
        var cashReceivedMinor = await database.Orders.Where(order => order.CashReceivedUtc >= start
            && order.CashReceivedUtc <= now).SumAsync(order => order.TotalMinor, token);
        return new { startUtc = start, orders, repairs, deliveredRevenueMinor, cashReceivedMinor };
    }
}
