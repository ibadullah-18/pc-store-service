using System.Net;
using System.Net.Http.Json;
using KomputerServis.Api.Accounts;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KomputerServis.Api.Tests;

public sealed class AccountSessionTests
{
    private const string Email = "customer@example.com";
    private const string Password = "Test-only password 42";

    [Fact]
    public async Task Valid_confirmation_enables_sign_in_and_sign_out_ends_session()
    {
        using var app = new TestApi();
        using var client = app.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });

        using var scope = app.Services.CreateScope();
        var database = scope.ServiceProvider.GetRequiredService<AccountsDbContext>();
        await database.Database.MigrateAsync();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<CustomerAccount>>();
        using var registration = await client.PostAsJsonAsync("/api/accounts/register", new
        {
            Email, Password, Profile = new { FirstName = "Əli", LastName = "Əliyev", Gender = "Kişi", Age = 29, PhoneNumber = "0501234567" }
        });
        Assert.Equal(HttpStatusCode.NoContent, registration.StatusCode);
        var account = await users.FindByEmailAsync(Email);
        Assert.NotNull(account);
        Assert.Equal("+994501234567", account.PhoneNumber);

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/accounts/me")).StatusCode);
        var credentials = new { Email, Password };
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync("/api/accounts/login", credentials)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync("/api/accounts/confirm-email", new { account.Id, Token = "invalid" })).StatusCode);

        var token = await users.GenerateEmailConfirmationTokenAsync(account);
        Assert.Equal(HttpStatusCode.NoContent,
            (await client.PostAsJsonAsync("/api/accounts/confirm-email", new { account.Id, Token = token })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await client.PostAsJsonAsync("/api/accounts/login", new { Email, Password = "incorrect password" })).StatusCode);

        using var login = await client.PostAsJsonAsync("/api/accounts/login", credentials);
        Assert.Equal(HttpStatusCode.NoContent, login.StatusCode);
        var cookie = Assert.Single(login.Headers.GetValues("Set-Cookie"));
        Assert.Contains("secure", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=strict", cookie, StringComparison.OrdinalIgnoreCase);

        Assert.Equal(Email, (await client.GetFromJsonAsync<AccountResponse>("/api/accounts/me"))?.Email);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsync("/api/accounts/logout", null)).StatusCode);
        using var logout = new HttpRequestMessage(HttpMethod.Post, "/api/accounts/logout");
        logout.Headers.Add("X-KomputerServis-Request", "1");
        Assert.Equal(HttpStatusCode.NoContent, (await client.SendAsync(logout)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/accounts/me")).StatusCode);
    }

    private sealed record AccountResponse(string Email);

    private sealed class TestApi : WebApplicationFactory<CustomerAccount>
    {
        private readonly string _databasePath = Path.Combine(Path.GetTempPath(), $"komputer-servis-tests-{Guid.NewGuid():N}.db");

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseSetting("ConnectionStrings:Accounts", $"Data Source={_databasePath};Pooling=False");
        }

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);
            if (disposing)
            {
                File.Delete(_databasePath);
                File.Delete(_databasePath + "-wal");
                File.Delete(_databasePath + "-shm");
            }
        }
    }
}
