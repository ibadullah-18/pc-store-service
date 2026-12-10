using System.Globalization;
using System.Net.Http.Headers;
using System.Text;
using KomputerServis.Api.Accounts;
using Microsoft.Extensions.Options;

namespace KomputerServis.Api.Administration;

internal sealed class OffsiteBackupOptions
{
    public string? DirectoryUrl { get; init; }
    public string? Username { get; init; }
    public string? Password { get; init; }
    public string? BearerToken { get; init; }
    public string StateDirectory { get; init; } = Path.Combine(AppContext.BaseDirectory, "operational");
    public int IntervalHours { get; init; } = 24;
}

internal sealed class OffsiteBackup(
    IOptions<OffsiteBackupOptions> settings, IServiceScopeFactory scopes, IHttpClientFactory clients,
    OperationalAlerts alerts, ILogger<OffsiteBackup> logger) : BackgroundService
{
    private const string StateFile = "last-offsite-backup.txt";

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var options = settings.Value;
        if (string.IsNullOrWhiteSpace(options.DirectoryUrl))
        {
            return;
        }

        var retryAt = DateTimeOffset.MinValue;
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        do
        {
            var now = DateTimeOffset.UtcNow;
            if (now >= retryAt)
            {
                try
                {
                    await using var scope = scopes.CreateAsyncScope();
                    using var client = clients.CreateClient("offsite-backup");
                    if (await RunIfDueAsync(scope.ServiceProvider.GetRequiredService<AccountsDbContext>(),
                        options, client, now, stoppingToken))
                    {
                        logger.LogInformation("Verified SQLite backup uploaded to offsite storage.");
                    }
                }
                catch (Exception exception) when (!stoppingToken.IsCancellationRequested)
                {
                    retryAt = now.AddMinutes(15);
                    logger.LogError("Offsite database backup failed ({ErrorType}).", exception.GetType().Name);
                    alerts.Publish(new OperationalAlert("offsite-backup-failed", null, null, null, now));
                }
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    internal static async Task<bool> RunIfDueAsync(AccountsDbContext database, OffsiteBackupOptions options,
        HttpClient client, DateTimeOffset now, CancellationToken token)
    {
        if (!OperationalUrl.TryParse(options.DirectoryUrl, out var directory)
            || directory.Query.Length != 0 || directory.Fragment.Length != 0
            || !directory.AbsolutePath.EndsWith('/')
            || options.IntervalHours is < 1 or > 168
            || (!string.IsNullOrEmpty(options.BearerToken) && options.Username is not null)
            || (options.Username is null) != (options.Password is null)
            || options.Username?.Contains(':') == true
            || (string.IsNullOrWhiteSpace(options.BearerToken)
                && (string.IsNullOrWhiteSpace(options.Username) || string.IsNullOrWhiteSpace(options.Password))))
        {
            throw new InvalidOperationException("Invalid offsite backup configuration.");
        }

        var stateDirectory = Path.GetFullPath(options.StateDirectory);
        if (OperatingSystem.IsWindows())
        {
            Directory.CreateDirectory(stateDirectory);
        }
        else
        {
            Directory.CreateDirectory(stateDirectory, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        }

        var state = Path.Combine(stateDirectory, StateFile);
        if (File.Exists(state) && DateTimeOffset.TryParse(await File.ReadAllTextAsync(state, token),
            CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var lastSuccess)
            && lastSuccess <= now && now - lastSuccess < TimeSpan.FromHours(options.IntervalHours))
        {
            return false;
        }

        var name = $"pc-store-{now.UtcDateTime:yyyyMMddTHHmmssZ}-{Guid.NewGuid():N}.sqlite";
        var snapshot = Path.Combine(stateDirectory, name);
        var temporaryMarker = Path.Combine(stateDirectory, $"{Guid.NewGuid():N}.state");
        try
        {
            await Task.Run(() => DatabaseBackup.Create(database, snapshot), token);
            {
                await using var file = File.OpenRead(snapshot);
                using var message = new HttpRequestMessage(HttpMethod.Put, new Uri(directory, name))
                {
                    Content = new StreamContent(file)
                };
                message.Content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
                message.Headers.IfNoneMatch.Add(EntityTagHeaderValue.Any);
                if (!string.IsNullOrEmpty(options.BearerToken))
                {
                    message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", options.BearerToken);
                }
                else if (options.Username is not null)
                {
                    var encoded = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{options.Username}:{options.Password}"));
                    message.Headers.Authorization = new AuthenticationHeaderValue("Basic", encoded);
                }

                using var response = await client.SendAsync(message, HttpCompletionOption.ResponseHeadersRead, token);
                response.EnsureSuccessStatusCode();
                if (response.StatusCode is not (System.Net.HttpStatusCode.OK
                    or System.Net.HttpStatusCode.Created or System.Net.HttpStatusCode.NoContent))
                {
                    throw new InvalidOperationException("Offsite storage did not confirm the completed upload.");
                }
            }

            await File.WriteAllTextAsync(temporaryMarker, now.ToString("O", CultureInfo.InvariantCulture), token);
            File.Move(temporaryMarker, state, overwrite: true);
            return true;
        }
        finally
        {
            File.Delete(snapshot);
            File.Delete(temporaryMarker);
        }
    }
}

internal static class OperationalUrl
{
    internal static bool TryParse(string? value, out Uri uri)
    {
        if (Uri.TryCreate(value, UriKind.Absolute, out var parsed) && parsed.Scheme == Uri.UriSchemeHttps
            && parsed.UserInfo.Length == 0 && parsed.Host.Length > 0)
        {
            uri = parsed;
            return true;
        }

        uri = null!;
        return false;
    }
}
