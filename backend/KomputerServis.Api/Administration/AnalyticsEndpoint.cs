using System.Net.Http.Headers;
using Google.Apis.Auth.OAuth2;
using Google.Apis.Auth.OAuth2.Responses;

namespace KomputerServis.Api.Administration;

public interface IAnalyticsAccessToken
{
    Task<string> GetAsync(CancellationToken cancellationToken);
}

internal sealed class GoogleAnalyticsAccessToken : IAnalyticsAccessToken
{
    public async Task<string> GetAsync(CancellationToken cancellationToken)
    {
        var credential = await GoogleCredential.GetApplicationDefaultAsync(cancellationToken);
        credential = credential.CreateScoped("https://www.googleapis.com/auth/analytics.readonly");
        return await credential.UnderlyingCredential.GetAccessTokenForRequestAsync(cancellationToken: cancellationToken);
    }
}

internal static class AnalyticsEndpoint
{
    private sealed record Value
    {
        [System.Text.Json.Serialization.JsonPropertyName("value")]
        public string Raw { get; init; } = "";
    }

    private sealed record Row(Value[]? DimensionValues, Value[]? MetricValues);
    private sealed record Report(Row[]? Rows);

    internal static void MapAnalytics(this WebApplication app) =>
        app.MapGet("/api/admin/dashboard/analytics", GetAsync)
            .RequireStaffPermission(StaffPermissions.Dashboard).RequireRateLimiting("dashboard-analytics");

    private static async Task<IResult> GetAsync(IConfiguration configuration, HttpResponse response, IHttpClientFactory clients,
        IAnalyticsAccessToken access, ILoggerFactory loggerFactory, CancellationToken cancellationToken)
    {
        response.Headers.CacheControl = "no-store";
        var property = configuration["Analytics:PropertyId"];
        if (string.IsNullOrEmpty(property))
        {
            return Results.Ok(new { status = "not-configured" });
        }

        if (property.Length > 20 || !property.All(char.IsAsciiDigit) || property.All(character => character == '0'))
        {
            return Results.Ok(new { status = "invalid-configuration" });
        }

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromSeconds(8));
        try
        {
            var token = await access.GetAsync(timeout.Token);
            using var client = clients.CreateClient("ga4");
            var dates = new[] { new { startDate = "29daysAgo", endDate = "today" } };
            var realtime = ReadReportAsync(client, property, "runRealtimeReport", token,
                new { metrics = new[] { new { name = "activeUsers" } } }, timeout.Token);
            var totals = ReadReportAsync(client, property, "runReport", token,
                new { dateRanges = dates, metrics = new[] { new { name = "totalUsers" }, new { name = "sessions" } } }, timeout.Token);
            var sources = ReadReportAsync(client, property, "runReport", token,
                new
                {
                    dateRanges = dates,
                    dimensions = new[] { new { name = "sessionSourceMedium" } },
                    metrics = new[] { new { name = "sessions" } },
                    orderBys = new[] { new { metric = new { metricName = "sessions" }, desc = true } },
                    limit = 10
                }, timeout.Token);

            await Task.WhenAll(realtime, totals, sources);
            var totalsRow = (await totals).Rows?.FirstOrDefault();
            return Results.Ok(new
            {
                status = "available", asOfUtc = DateTime.UtcNow, windowDays = 30, realtimeWindowMinutes = 30,
                activeUsers = Metric((await realtime).Rows?.FirstOrDefault(), 0),
                visitors = Metric(totalsRow, 0), sessions = Metric(totalsRow, 1),
                sources = ((await sources).Rows ?? []).Select(row => new
                {
                    source = row.DimensionValues?.FirstOrDefault()?.Raw,
                    sessions = Metric(row, 0)
                })
            });
        }
        catch (Exception exception) when (!cancellationToken.IsCancellationRequested
            && exception is HttpRequestException or InvalidOperationException or IOException
                or System.Text.Json.JsonException or TokenResponseException or UnauthorizedAccessException or OperationCanceledException)
        {
            loggerFactory.CreateLogger("GoogleAnalytics").LogWarning("GA4 reporting unavailable ({ErrorType}).", exception.GetType().Name);
            return Results.Ok(new { status = "unavailable" });
        }
    }

    private static async Task<Report> ReadReportAsync(HttpClient client, string property, string method,
        string token, object body, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post,
            $"https://analyticsdata.googleapis.com/v1beta/properties/{property}:{method}") { Content = JsonContent.Create(body) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var response = await client.SendAsync(request, cancellationToken);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<Report>(cancellationToken)
            ?? throw new InvalidOperationException("Expected a GA4 report.");
    }

    private static long Metric(Row? row, int index) =>
        long.TryParse(row?.MetricValues?.ElementAtOrDefault(index)?.Raw,
            System.Globalization.CultureInfo.InvariantCulture, out var number) ? number : 0;
}
