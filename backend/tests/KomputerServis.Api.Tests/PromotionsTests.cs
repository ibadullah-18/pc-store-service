using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KomputerServis.Api.Tests;

public sealed class PromotionsTests
{
    [Fact]
    public async Task Scheduled_campaign_and_limited_promo_use_server_prices_and_public_banners()
    {
        using var app = new AccountSessionTests.TestApi();
        using var client = app.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        using var visitor = app.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AccountsDbContext>().Database.MigrateAsync();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<CustomerAccount>>();
        const string email = "campaign-admin@example.com";
        const string password = "Test-only campaign password";
        Assert.True((await users.CreateAsync(new CustomerAccount
        {
            UserName = email, Email = email, EmailConfirmed = true,
            FirstName = "Əli", LastName = "Əliyev", Gender = "Kişi", Age = 29
        }, password)).Succeeded);
        Assert.True((await AdministratorProvisioning.GrantAsync(email, users,
            scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>())).Succeeded);
        Assert.Equal(HttpStatusCode.NoContent,
            (await client.PostAsJsonAsync("/api/accounts/login", new { email, password })).StatusCode);

        var product = await WriteAsync(client, "/api/admin/catalog/products",
            new { sku = "X1", name = "Ekran", category = "accessory", priceMinor = 10000, stock = 4, published = true });
        Assert.Equal(HttpStatusCode.Created, product.StatusCode);
        var productId = (await product.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        var now = DateTime.UtcNow;
        var startsUtc = now.AddHours(-1);
        var endsUtc = now.AddHours(1);
        var promo = new { title = "İlk sifariş", code = "SHOP20", percent = 20, maxUses = 1, startsUtc, endsUtc, enabled = true };
        Assert.Equal(HttpStatusCode.Unauthorized, (await WriteAsync(visitor, "/api/admin/promotions", promo)).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await WriteAsync(client, "/api/admin/promotions", promo)).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await WriteAsync(client, "/api/admin/promotions",
            new { title = "Dekabr", percent = 10, startsUtc, endsUtc, enabled = true })).StatusCode);

        var banner = new { title = "Dekabr kampaniyası", imageUrl = "https://shop.example.com/december.png",
            linkUrl = "/promokod", buttonLabel = "Kampaniyaya bax", width = 1440, height = 480, imageFit = "cover", focalX = 30, focalY = 60, startsUtc, endsUtc, enabled = true };
        Assert.Equal(HttpStatusCode.Created, (await WriteAsync(client, "/api/admin/banners", banner)).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await WriteAsync(client, "/api/admin/banners",
            banner with { startsUtc = now.AddHours(2), endsUtc = now.AddHours(3) })).StatusCode);
        var visibleBanner = Assert.Single((await visitor.GetFromJsonAsync<JsonElement>("/api/store/banners")).EnumerateArray());
        Assert.Equal("/promokod", visibleBanner.GetProperty("linkUrl").GetString());
        Assert.Equal(1440, visibleBanner.GetProperty("width").GetInt32());
        Assert.Equal(30, visibleBanner.GetProperty("focalX").GetInt32());
        Assert.Equal("Kampaniyaya bax", visibleBanner.GetProperty("buttonLabel").GetString());
        Assert.Equal(HttpStatusCode.BadRequest, (await WriteAsync(client, "/api/admin/banners",
            banner with { linkUrl = "//example.com" })).StatusCode);

        var order = new { requestId = Guid.NewGuid(), address = "Bakı, Nizami küçəsi 20",
            promoCode = "shop20", items = new[] { new { productId, quantity = 1 } } };
        using var basketWrite = new HttpRequestMessage(HttpMethod.Put, "/api/basket")
        {
            Content = JsonContent.Create(new { version = 0, order.items })
        };
        basketWrite.Headers.Add("X-KomputerServis-Request", "1");
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(basketWrite)).StatusCode);
        using var quote = await WriteAsync(client, "/api/basket/quote", new { promoCode = "shop20" });
        Assert.Equal(HttpStatusCode.OK, quote.StatusCode);
        Assert.Equal(8000, (await quote.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("totalMinor").GetInt64());

        using var first = await WriteAsync(client, "/api/orders", order);
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        var details = await first.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(10000, details.GetProperty("subtotalMinor").GetInt64());
        Assert.Equal(2000, details.GetProperty("discountMinor").GetInt64());
        Assert.Equal(8000, details.GetProperty("totalMinor").GetInt64());
        Assert.Equal(HttpStatusCode.OK, (await WriteAsync(client, "/api/orders", order)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,
            (await WriteAsync(client, "/api/orders", order with { requestId = Guid.NewGuid() })).StatusCode);

        using var automatic = await WriteAsync(client, "/api/orders",
            new { requestId = Guid.NewGuid(), order.address, order.items });
        Assert.Equal(HttpStatusCode.Created, automatic.StatusCode);
        Assert.Equal(9000, (await automatic.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("totalMinor").GetInt64());
    }

    private static async Task<HttpResponseMessage> WriteAsync(HttpClient client, string url, object body)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(body) };
        request.Headers.Add("X-KomputerServis-Request", "1");
        return await client.SendAsync(request);
    }
}
