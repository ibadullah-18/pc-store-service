using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using KomputerServis.Api.Administration;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KomputerServis.Api.Tests;

public sealed class AnalyticsTests
{
    [Fact]
    public async Task Dashboard_uses_GA4_counts_and_source_breakdown()
    {
        using var factory = new AccountSessionTests.TestApi();
        using var app = factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Analytics:PropertyId", "123");
            builder.ConfigureServices(services =>
            {
                services.AddSingleton<IAnalyticsAccessToken, TestAccessToken>();
                services.AddHttpClient("ga4").ConfigurePrimaryHttpMessageHandler(() => new TestReports());
            });
        });
        using var client = app.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AccountsDbContext>().Database.MigrateAsync();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<CustomerAccount>>();
        const string email = "analytics@example.com";
        const string password = "Test-only analytics password";
        Assert.True((await users.CreateAsync(new CustomerAccount
        {
            UserName = email, Email = email, EmailConfirmed = true,
            FirstName = "Əli", LastName = "Əliyev", Gender = "Kişi", Age = 29
        }, password)).Succeeded);
        Assert.True((await AdministratorProvisioning.GrantAsync(email, users,
            scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>())).Succeeded);
        Assert.Equal(HttpStatusCode.NoContent,
            (await client.PostAsJsonAsync("/api/accounts/login", new { email, password })).StatusCode);

        var analytics = await client.GetFromJsonAsync<JsonElement>("/api/admin/dashboard/analytics");
        Assert.Equal("available", analytics.GetProperty("status").GetString());
        Assert.Equal(3, analytics.GetProperty("activeUsers").GetInt32());
        Assert.Equal(25, analytics.GetProperty("visitors").GetInt32());
        Assert.Equal(40, analytics.GetProperty("sessions").GetInt32());
        var source = Assert.Single(analytics.GetProperty("sources").EnumerateArray());
        Assert.Equal("google / organic", source.GetProperty("source").GetString());
        Assert.Equal(12, source.GetProperty("sessions").GetInt32());
    }

    private sealed class TestAccessToken : IAnalyticsAccessToken
    {
        public Task<string> GetAsync(CancellationToken cancellationToken) => Task.FromResult("test-token");
    }

    private sealed class TestReports : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Assert.Equal("analyticsdata.googleapis.com", request.RequestUri!.Host);
            Assert.Equal("test-token", request.Headers.Authorization?.Parameter);
            var input = await request.Content!.ReadFromJsonAsync<JsonElement>(cancellationToken);
            object[] rows;
            if (request.RequestUri.AbsolutePath.EndsWith(":runRealtimeReport", StringComparison.Ordinal))
            {
                rows = [new { metricValues = new[] { new { value = "3" } } }];
            }
            else if (input.TryGetProperty("dimensions", out _))
            {
                rows = [new { dimensionValues = new[] { new { value = "google / organic" } },
                    metricValues = new[] { new { value = "12" } } }];
            }
            else
            {
                rows = [new { metricValues = new[] { new { value = "25" }, new { value = "40" } } }];
            }

            return new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(new { rows }) };
        }
    }
}
