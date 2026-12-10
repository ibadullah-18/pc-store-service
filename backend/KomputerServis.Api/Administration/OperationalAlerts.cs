using System.Threading.Channels;
using Microsoft.Extensions.Options;

namespace KomputerServis.Api.Administration;

internal sealed class OperationalAlertOptions
{
    public string? WebhookUrl { get; init; }
    public string Format { get; init; } = "json";
}

internal sealed record OperationalAlert(string Kind, string? RequestId, string? Endpoint, int? StatusCode,
    DateTimeOffset OccurredUtc);

internal sealed class OperationalAlerts(
    IOptions<OperationalAlertOptions> settings, IHttpClientFactory clients, ILogger<OperationalAlerts> logger)
    : BackgroundService
{
    private readonly Channel<OperationalAlert> queue = Channel.CreateBounded<OperationalAlert>(new BoundedChannelOptions(128)
    {
        SingleReader = true,
        FullMode = BoundedChannelFullMode.DropOldest
    });

    internal void Publish(OperationalAlert alert)
    {
        if (!string.IsNullOrWhiteSpace(settings.Value.WebhookUrl))
        {
            queue.Writer.TryWrite(alert);
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var options = settings.Value;
        if (string.IsNullOrWhiteSpace(options.WebhookUrl))
        {
            return;
        }

        using var client = clients.CreateClient("operational-alerts");
        var sent = new Dictionary<(string, string?, int?), DateTimeOffset>();
        await foreach (var alert in queue.Reader.ReadAllAsync(stoppingToken))
        {
            var key = (alert.Kind, alert.Endpoint, alert.StatusCode);
            var now = DateTimeOffset.UtcNow;
            if (sent.TryGetValue(key, out var last) && now - last < TimeSpan.FromMinutes(5))
            {
                continue;
            }

            sent[key] = now;
            for (var attempt = 1; attempt <= 3; attempt++)
            {
                try
                {
                    await DeliverAsync(client, options, alert, stoppingToken);
                    break;
                }
                catch (Exception exception) when (!stoppingToken.IsCancellationRequested)
                {
                    var retry = attempt < 3 && (exception is OperationCanceledException
                        || exception is HttpRequestException { StatusCode: null or (System.Net.HttpStatusCode)429 or >= System.Net.HttpStatusCode.InternalServerError });
                    if (!retry)
                    {
                        logger.LogWarning("Operational alert delivery failed ({ErrorType}).", exception.GetType().Name);
                        break;
                    }

                    await Task.Delay(TimeSpan.FromSeconds(attempt * 2), stoppingToken);
                }
            }
        }
    }

    internal static async Task DeliverAsync(HttpClient client, OperationalAlertOptions options, OperationalAlert alert,
        CancellationToken token)
    {
        if (!OperationalUrl.TryParse(options.WebhookUrl, out var url) || url.Fragment.Length != 0)
        {
            throw new InvalidOperationException("The operational webhook must be an HTTPS URL.");
        }

        var summary = $"KomputerServis | {alert.Kind}";
        if (alert.StatusCode is int status)
        {
            summary += $" | HTTP {status} | {alert.Endpoint} | Request {alert.RequestId}";
        }

        object payload = options.Format.ToLowerInvariant() switch
        {
            "discord" => new { content = summary, allowed_mentions = new { parse = Array.Empty<string>() } },
            "slack" => new { text = summary, mrkdwn = false },
            "json" => new { service = "KomputerServis", alert.Kind, alert.RequestId, alert.Endpoint, alert.StatusCode, alert.OccurredUtc },
            _ => throw new InvalidOperationException("Unsupported operational webhook format.")
        };
        using var message = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(payload) };
        using var response = await client.SendAsync(message, HttpCompletionOption.ResponseHeadersRead, token);
        response.EnsureSuccessStatusCode();
    }
}
