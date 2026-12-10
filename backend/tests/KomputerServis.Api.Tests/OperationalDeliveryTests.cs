using System.Net;
using KomputerServis.Api.Accounts;
using KomputerServis.Api.Administration;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace KomputerServis.Api.Tests;

public sealed class OperationalDeliveryTests
{
    [Fact]
    public async Task Scheduled_backup_uploads_a_restorable_copy_and_persists_its_success()
    {
        using var app = new AccountSessionTests.TestApi();
        using var scope = app.Services.CreateScope();
        var database = scope.ServiceProvider.GetRequiredService<AccountsDbContext>();
        await database.Database.MigrateAsync();
        var directory = Directory.CreateTempSubdirectory("pc-offsite-test-");
        try
        {
            var uploadedPath = Path.Combine(directory.FullName, "downloaded.db");
            using var transport = new CaptureUpload(uploadedPath);
            using var client = new HttpClient(transport);
            var options = new OffsiteBackupOptions
            {
                DirectoryUrl = "https://backup.example.test/archives/", StateDirectory = directory.FullName,
                Username = "test-user", Password = "test-password"
            };
            var now = DateTimeOffset.UtcNow;
            await Assert.ThrowsAsync<HttpRequestException>(() =>
                OffsiteBackup.RunIfDueAsync(database, options, client, now, CancellationToken.None));
            Assert.False(File.Exists(Path.Combine(directory.FullName, "last-offsite-backup.txt")));
            Assert.True(await OffsiteBackup.RunIfDueAsync(database, options, client, now, CancellationToken.None));
            DatabaseBackup.Verify(uploadedPath);
            Assert.False(await OffsiteBackup.RunIfDueAsync(database, options, client, now.AddHours(2), CancellationToken.None));
            Assert.Equal(2, transport.Calls);
        }
        finally
        {
            directory.Delete(recursive: true);
        }
    }

    [Fact]
    public async Task Error_alert_sends_only_operational_metadata()
    {
        using var transport = new CaptureAlert();
        using var client = new HttpClient(transport);
        await OperationalAlerts.DeliverAsync(client,
            new OperationalAlertOptions { WebhookUrl = "https://alerts.example.test/hook", Format = "discord" },
            new OperationalAlert("http-5xx", "req-test", "GET /api/orders/{id}", 503, DateTimeOffset.UtcNow),
            CancellationToken.None);
        Assert.Contains("req-test", transport.Payload, StringComparison.Ordinal);
        Assert.Contains("503", transport.Payload, StringComparison.Ordinal);
        Assert.Contains("\"content\"", transport.Payload, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Unhealthy_http_request_enqueues_an_alert_without_the_query_string()
    {
        var sent = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
        using var root = new AccountSessionTests.TestApi();
        using var app = root.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("OperationalAlerts:WebhookUrl", "https://alerts.example.test/hook");
            builder.ConfigureServices(services => services.AddHttpClient("operational-alerts")
                .ConfigurePrimaryHttpMessageHandler(() => new CaptureAlert(sent)));
        });
        using var client = app.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        using var response = await client.GetAsync("/health/ready?private=not-for-alerts");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        var payload = await sent.Task.WaitAsync(TimeSpan.FromSeconds(10));
        Assert.Contains(response.Headers.GetValues("X-Request-ID").Single(), payload, StringComparison.Ordinal);
        Assert.Contains("503", payload, StringComparison.Ordinal);
        Assert.DoesNotContain("not-for-alerts", payload, StringComparison.Ordinal);
    }

    private sealed class CaptureUpload(string path) : HttpMessageHandler
    {
        public int Calls { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            Calls++;
            Assert.Equal(HttpMethod.Put, request.Method);
            Assert.Equal("backup.example.test", request.RequestUri!.Host);
            Assert.Equal("Basic", request.Headers.Authorization?.Scheme);
            if (Calls == 1)
            {
                return new HttpResponseMessage(HttpStatusCode.ServiceUnavailable);
            }
            await using var target = File.Create(path);
            await request.Content!.CopyToAsync(target, token);
            return new HttpResponseMessage(HttpStatusCode.Created);
        }
    }

    private sealed class CaptureAlert(TaskCompletionSource<string>? sent = null) : HttpMessageHandler
    {
        public string Payload { get; private set; } = "";

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            Assert.Equal(HttpMethod.Post, request.Method);
            Payload = await request.Content!.ReadAsStringAsync(token);
            sent?.TrySetResult(Payload);
            return new HttpResponseMessage(HttpStatusCode.NoContent);
        }
    }
}
