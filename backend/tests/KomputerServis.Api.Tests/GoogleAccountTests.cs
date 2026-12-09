using System.Net;
using System.Net.Http.Json;
using KomputerServis.Api.Accounts;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KomputerServis.Api.Tests;

public sealed class GoogleAccountTests
{
    [Fact]
    public async Task Google_account_requires_profile_on_first_sign_in_then_reuses_the_link()
    {
        using var appFactory = new AccountSessionTests.TestApi();
        using var app = appFactory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Authentication:Google:ClientId", "test-client");
            builder.UseSetting("Authentication:Google:ClientSecret", "test-secret");
            builder.ConfigureServices(services =>
                services.PostConfigure<GoogleOptions>(GoogleDefaults.AuthenticationScheme, options =>
                    options.Backchannel = new HttpClient(new GoogleBackchannel())));
        });
        using var client = app.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false
        });

        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AccountsDbContext>().Database.MigrateAsync();

        Assert.Equal(HttpStatusCode.OK, await CompleteProviderRedirectAsync(client));
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/accounts/me")).StatusCode);

        using var complete = new HttpRequestMessage(HttpMethod.Post, "/api/accounts/google/complete")
        {
            Content = JsonContent.Create(new { firstName = "Əli", lastName = "Əliyev", gender = "Kişi", age = 29, phoneNumber = "0501234567" })
        };
        complete.Headers.Add("X-KomputerServis-Request", "1");
        Assert.Equal(HttpStatusCode.NoContent, (await client.SendAsync(complete)).StatusCode);
        var profile = await client.GetFromJsonAsync<AccountView>("/api/accounts/me");
        Assert.Equal("customer@gmail.com", profile?.Email);
        Assert.Equal("+994501234567", profile?.PhoneNumber);

        using var logout = new HttpRequestMessage(HttpMethod.Post, "/api/accounts/logout");
        logout.Headers.Add("X-KomputerServis-Request", "1");
        Assert.Equal(HttpStatusCode.NoContent, (await client.SendAsync(logout)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, await CompleteProviderRedirectAsync(client));
        Assert.Equal("customer@gmail.com", (await client.GetFromJsonAsync<AccountView>("/api/accounts/me"))?.Email);
    }

    private static async Task<HttpStatusCode> CompleteProviderRedirectAsync(HttpClient client)
    {
        using var challenge = await client.GetAsync("/api/accounts/google/start");
        Assert.Equal(HttpStatusCode.Redirect, challenge.StatusCode);
        var location = challenge.Headers.Location!;
        Assert.Equal("accounts.google.com", location.Host);
        var state = QueryHelpers.ParseQuery(location.Query)["state"].ToString();
        Assert.NotEmpty(state);
        using var callback = await client.GetAsync($"/signin-google?code=test-code&state={Uri.EscapeDataString(state)}");
        Assert.Equal(HttpStatusCode.Redirect, callback.StatusCode);
        using var finish = await client.GetAsync(callback.Headers.Location);
        return finish.StatusCode;
    }

    private sealed record AccountView(string Email, string PhoneNumber);

    private sealed class GoogleBackchannel : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            object body = request.Method == HttpMethod.Post
                ? new { access_token = "test-access", token_type = "Bearer" }
                : new { id = "google-test-user", sub = "google-test-user", email = "customer@gmail.com", verified_email = true, email_verified = true };

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(body) });
        }
    }
}
