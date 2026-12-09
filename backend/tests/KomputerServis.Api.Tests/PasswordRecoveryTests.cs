using System.Net;
using System.Net.Http.Json;
using KomputerServis.Api.Accounts;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KomputerServis.Api.Tests;

public sealed class PasswordRecoveryTests
{
    [Fact]
    public async Task Confirmed_account_can_reset_password_once()
    {
        using var app = new AccountSessionTests.TestApi();
        using var client = app.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AccountsDbContext>().Database.MigrateAsync();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<CustomerAccount>>();
        const string email = "password@example.com";
        const string oldPassword = "Test-only old password";
        const string newPassword = "Test-only new password";
        Assert.True((await users.CreateAsync(new CustomerAccount
        {
            UserName = email, Email = email, EmailConfirmed = true,
            FirstName = "Əli", LastName = "Əliyev", Gender = "Kişi", Age = 29
        }, oldPassword)).Succeeded);

        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync("/api/accounts/forgot-password",
            new { email = "missing@example.com" })).StatusCode);
        Assert.Empty(app.Email.ResetLinks);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync("/api/accounts/forgot-password",
            new { email })).StatusCode);
        var url = new Uri(Assert.Single(app.Email.ResetLinks));
        Assert.Equal("/reset-password", url.AbsolutePath);
        var values = QueryHelpers.ParseQuery(url.Fragment.TrimStart('#'));

        var reset = new { id = values["id"].ToString(), token = values["token"].ToString(), password = newPassword };
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/accounts/reset-password",
            reset with { token = "invalid" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync("/api/accounts/reset-password", reset)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/accounts/reset-password", reset)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/accounts/login",
            new { email, password = oldPassword })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync("/api/accounts/login",
            new { email, password = newPassword })).StatusCode);
    }
}
