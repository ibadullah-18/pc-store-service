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

        Assert.Single(app.Email.Messages);
        Assert.Equal(HttpStatusCode.NoContent,
            (await client.PostAsJsonAsync("/api/accounts/resend-confirmation", new { Email })).StatusCode);
        Assert.Equal(2, app.Email.Messages.Count);
        Assert.Equal(HttpStatusCode.NoContent,
            (await client.PostAsJsonAsync("/api/accounts/resend-confirmation", new { Email = "absent@example.com" })).StatusCode);
        Assert.Equal(2, app.Email.Messages.Count);
        var link = new Uri(app.Email.Messages.Last());
        Assert.Equal("/confirm-email", link.AbsolutePath);
        var parameters = Microsoft.AspNetCore.WebUtilities.QueryHelpers.ParseQuery(link.Fragment.TrimStart('#'));
        Assert.Equal(account.Id, parameters["id"].ToString());
        var token = parameters["token"].ToString();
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

        Assert.Equal(HttpStatusCode.NoContent,
            (await client.PostAsJsonAsync("/api/accounts/resend-confirmation", new { Email })).StatusCode);
        Assert.Equal(2, app.Email.Messages.Count);
        Assert.Equal(Email, (await client.GetFromJsonAsync<AccountResponse>("/api/accounts/me"))?.Email);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsync("/api/accounts/logout", null)).StatusCode);
        using var logout = new HttpRequestMessage(HttpMethod.Post, "/api/accounts/logout");
        logout.Headers.Add("X-KomputerServis-Request", "1");
        Assert.Equal(HttpStatusCode.NoContent, (await client.SendAsync(logout)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/accounts/me")).StatusCode);
    }

    private sealed record AccountResponse(string Email);

    internal sealed class TestApi : WebApplicationFactory<CustomerAccount>
    {
        private readonly string _databasePath = Path.Combine(Path.GetTempPath(), $"komputer-servis-tests-{Guid.NewGuid():N}.db");

        public RecordingEmailSender Email { get; } = new();

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseSetting("CatalogAi:ApiKey", "test-key");
            builder.UseSetting("CatalogAi:Model", "test-model");
            builder.ConfigureServices(services => services.AddHttpClient("catalog-ai")
                .ConfigurePrimaryHttpMessageHandler(() => new FakeRepairAi("AMD")));
            builder.UseSetting("RepairAi:ApiKey", "test-key");
            builder.UseSetting("RepairAi:Model", "test-model");
            builder.ConfigureServices(services => services.AddHttpClient("repair-ai")
                .ConfigurePrimaryHttpMessageHandler(() => new FakeRepairAi()));
            builder.UseSetting("AccountEmail:PasswordResetPage", "https://shop.example.com/reset-password");
            builder.UseSetting("AccountEmail:ConfirmationPage", "https://shop.example.com/confirm-email");
            builder.ConfigureServices(services => services.AddSingleton<IEmailSender<CustomerAccount>>(Email));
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

internal sealed class RecordingEmailSender : IEmailSender<CustomerAccount>
{
    public List<string> Messages { get; } = [];
    public List<string> ResetLinks { get; } = [];

    public Task SendConfirmationLinkAsync(CustomerAccount user, string email, string confirmationLink)
    {
        Messages.Add(confirmationLink);
        return Task.CompletedTask;
    }

    public Task SendPasswordResetLinkAsync(CustomerAccount user, string email, string resetLink)
    {
        ResetLinks.Add(resetLink);
        return Task.CompletedTask;
    }

    public Task SendPasswordResetCodeAsync(CustomerAccount user, string email, string resetCode) =>
        throw new NotSupportedException();
}
internal sealed class FakeRepairAi(string answer = "AI test cavabı") : HttpMessageHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var payload = await request.Content!.ReadAsStringAsync(cancellationToken);
        Assert.DoesNotContain("+994501234567", payload, StringComparison.Ordinal);
        Assert.DoesNotContain("owner@example.com", payload, StringComparison.Ordinal);
        return new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = JsonContent.Create(new
            {
                status = "completed",
                output = new[] { new { type = "message", content = new[] { new { type = "output_text", text = answer } } } }
            })
        };
    }
}