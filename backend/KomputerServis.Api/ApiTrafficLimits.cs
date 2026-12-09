using System.Globalization;
using System.Security.Claims;
using System.Threading.RateLimiting;

namespace KomputerServis.Api;

internal static class ApiTrafficLimits
{
    internal static void AddApiTrafficLimits(this IServiceCollection services)
    {
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = (context, _) =>
            {
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var delay))
                {
                    context.HttpContext.Response.Headers.RetryAfter =
                        Math.Ceiling(delay.TotalSeconds).ToString(CultureInfo.InvariantCulture);
                }

                return ValueTask.CompletedTask;
            };
            options.AddPolicy("account-public", context => PerMinute(ClientIp(context), 10));
            options.AddPolicy("catalog-assistant", context => PerMinute(ClientIp(context), 12));
            options.AddPolicy("dashboard-analytics", context => PerMinute(Customer(context), 12));
            options.AddPolicy("catalog-public", context => PerMinute(ClientIp(context), 120));
            options.AddPolicy("basket-write", context => PerMinute(Customer(context), 60));
            options.AddPolicy("order-write", context => PerMinute(Customer(context), 12));
            options.AddPolicy("repair-ai", context => PerMinute(Customer(context), 6));
        });
    }

    private static RateLimitPartition<string> PerMinute(string key, int permits) =>
        RateLimitPartition.GetFixedWindowLimiter(key,
            _ => new FixedWindowRateLimiterOptions { PermitLimit = permits, Window = TimeSpan.FromMinutes(1) });

    private static string Customer(HttpContext context) =>
        context.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? ClientIp(context);

    private static string ClientIp(HttpContext context) =>
        context.Connection.RemoteIpAddress?.MapToIPv6().ToString() ?? "unknown";
}
