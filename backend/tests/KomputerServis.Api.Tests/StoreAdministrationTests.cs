using System.Net;
using System.Net.Http.Json;
using KomputerServis.Api.Accounts;
using KomputerServis.Api.Store;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KomputerServis.Api.Tests;

public sealed class StoreAdministrationTests
{
    private const string Email = "owner@example.com";
    private const string Password = "Test-only password 42";

    [Fact]
    public async Task Store_settings_can_only_be_edited_by_an_admin_and_are_persisted()
    {
        using var app = new AccountSessionTests.TestApi();
        var options = new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false };
        using var admin = app.CreateClient(options);
        using var visitor = app.CreateClient(options);
        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AccountsDbContext>().Database.MigrateAsync();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<CustomerAccount>>();
        var account = new CustomerAccount
        {
            UserName = Email, Email = Email, EmailConfirmed = true,
            FirstName = "Əli", LastName = "Əliyev", Gender = "Kişi", Age = 29
        };
        Assert.True((await users.CreateAsync(account, Password)).Succeeded);

        var settings = new StoreSettings
        {
            StoreName = "KomputerServis Bakı",
            LogoUrl = "https://shop.example.com/logo.png",
            FaviconUrl = "https://shop.example.com/icon.png",
            WhatsAppNumber = "050 123 45 67"
        };

        Assert.Equal("KomputerServis", (await visitor.GetFromJsonAsync<StoreSettings>("/api/store/settings"))?.StoreName);
        Assert.Equal(HttpStatusCode.Unauthorized, await UpdateAsync(visitor, settings));
        Assert.Equal(HttpStatusCode.NoContent,
            (await admin.PostAsJsonAsync("/api/accounts/login", new { Email, Password })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, await UpdateAsync(admin, settings));

        var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
        Assert.False((await AdministratorProvisioning.GrantAsync("unknown@example.com", users, roles)).Succeeded);
        Assert.True((await AdministratorProvisioning.GrantAsync(Email, users, roles)).Succeeded);
        Assert.True((await AdministratorProvisioning.GrantAsync(Email, users, roles)).Succeeded);
        Assert.Equal(HttpStatusCode.NoContent,
            (await admin.PostAsJsonAsync("/api/accounts/login", new { Email, Password })).StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, await UpdateAsync(admin, new StoreSettings { LogoUrl = "http://example.com/logo.png" }));
        Assert.Equal(HttpStatusCode.BadRequest,
            (await admin.PutAsJsonAsync("/api/admin/store/settings", settings)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, await UpdateAsync(admin, settings));

        var stored = await visitor.GetFromJsonAsync<StoreSettings>("/api/store/settings");
        Assert.NotNull(stored);
        Assert.Equal(settings.StoreName, stored.StoreName);
        Assert.Equal(settings.LogoUrl, stored.LogoUrl);
        Assert.Equal(settings.FaviconUrl, stored.FaviconUrl);
        Assert.Equal("+994501234567", stored.WhatsAppNumber);

        Assert.Equal(HttpStatusCode.NoContent, await UpdateAsync(admin, new StoreSettings { StoreName = "Yeni mağaza adı" }));
        var replaced = await visitor.GetFromJsonAsync<StoreSettings>("/api/store/settings");
        Assert.NotNull(replaced);
        Assert.Equal("Yeni mağaza adı", replaced.StoreName);
        Assert.Null(replaced.LogoUrl);
        Assert.Null(replaced.FaviconUrl);
        Assert.Null(replaced.WhatsAppNumber);
    }

    private static async Task<HttpStatusCode> UpdateAsync(HttpClient client, StoreSettings settings)
    {
        using var request = new HttpRequestMessage(HttpMethod.Put, "/api/admin/store/settings")
        {
            Content = JsonContent.Create(settings)
        };
        request.Headers.Add("X-KomputerServis-Request", "1");
        using var response = await client.SendAsync(request);
        return response.StatusCode;
    }
}
