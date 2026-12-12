using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using KomputerServis.Api.Orders;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KomputerServis.Api.Tests;

public sealed class OrderingTests
{
    [Fact]
    public async Task Ordering_reserves_stock_once_and_admin_cancellation_restores_it()
    {
        using var app = new AccountSessionTests.TestApi();
        var options = new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") };
        using var admin = app.CreateClient(options);
        using var buyer = app.CreateClient(options);
        using var stranger = app.CreateClient(options);
        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AccountsDbContext>().Database.MigrateAsync();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<CustomerAccount>>();
        const string password = "Test-only ordering password";
        foreach (var email in new[] { "admin@example.com", "buyer@example.com", "stranger@example.com" })
        {
            Assert.True((await users.CreateAsync(new CustomerAccount
            {
                UserName = email, Email = email, EmailConfirmed = true,
                FirstName = "Əli", LastName = "Əliyev", Gender = "Kişi", Age = 29, PhoneNumber = "+994501234567"
            }, password)).Succeeded);
        }

        Assert.True((await AdministratorProvisioning.GrantAsync("admin@example.com", users,
            scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>())).Succeeded);
        Assert.Equal(HttpStatusCode.NoContent, await LoginAsync(admin, "admin@example.com", password));
        Assert.Equal(HttpStatusCode.NoContent, await LoginAsync(buyer, "buyer@example.com", password));
        Assert.Equal(HttpStatusCode.NoContent, await LoginAsync(stranger, "stranger@example.com", password));

        for (var attempt = 0; attempt < 12; attempt++)
        {
            Assert.Equal(HttpStatusCode.BadRequest, (await WriteAsync(stranger, HttpMethod.Post, "/api/orders",
                new { requestId = Guid.Empty, address = "Bakı", items = Array.Empty<Line>() })).StatusCode);
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, (await WriteAsync(stranger, HttpMethod.Post, "/api/orders",
            new { requestId = Guid.Empty, address = "Bakı", items = Array.Empty<Line>() })).StatusCode);

        using var productResult = await WriteAsync(admin, HttpMethod.Post, "/api/admin/catalog/products",
            new { sku = "TEST-1", name = "Prosessor", category = "component", priceMinor = 45000, stock = 3, published = true });
        Assert.Equal(HttpStatusCode.Created, productResult.StatusCode);
        var product = (await productResult.Content.ReadFromJsonAsync<ProductView>())!;

        var checkout = new Checkout(Guid.NewGuid(), "Bakı, Nizami küçəsi 20", "28 May", null, [new(product.Id, 2)]);
        var emptyBasket = await buyer.GetFromJsonAsync<JsonElement>("/api/basket");
        Assert.Equal(0, emptyBasket.GetProperty("version").GetInt64());
        using var savedBasket = await WriteAsync(buyer, HttpMethod.Put, "/api/basket", new { version = 0, checkout.Items });
        Assert.Equal(HttpStatusCode.OK, savedBasket.StatusCode);
        var savedVersion = (await savedBasket.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("version").GetInt64();
        Assert.Equal(HttpStatusCode.Conflict,
            (await WriteAsync(buyer, HttpMethod.Put, "/api/basket", new { version = 0, checkout.Items })).StatusCode);

        using var savedAddress = await WriteAsync(buyer, HttpMethod.Post, "/api/accounts/addresses",
            new { label = "Ev", checkout.Address, checkout.Metro });
        Assert.Equal(HttpStatusCode.Created, savedAddress.StatusCode);
        var savedAddressId = (await savedAddress.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.NotFound, (await stranger.GetAsync($"/api/accounts/addresses/{savedAddressId}")).StatusCode);

        var basketCheckout = new { checkout.RequestId, savedAddressId, version = savedVersion };
        using var orderResult = await WriteAsync(buyer, HttpMethod.Post, "/api/basket/checkout", basketCheckout);
        Assert.Equal(HttpStatusCode.Created, orderResult.StatusCode);
        var order = (await orderResult.Content.ReadFromJsonAsync<OrderView>())!;
        Assert.Equal(90000, order.TotalMinor);
        Assert.Equal("pending", order.Status);
        var orderUrl = $"/api/orders/{order.Id}";
        Assert.Equal(HttpStatusCode.NotFound, (await stranger.GetAsync(orderUrl)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await buyer.GetAsync(orderUrl)).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await WriteAsync(buyer, HttpMethod.Delete,
            $"/api/accounts/addresses/{savedAddressId}", new { })).StatusCode);
        var snapshot = await buyer.GetFromJsonAsync<JsonElement>(orderUrl);
        Assert.Equal(checkout.Address, snapshot.GetProperty("address").GetString());
        Assert.Empty((await buyer.GetFromJsonAsync<JsonElement>("/api/basket")).GetProperty("items").EnumerateArray());
        using var replay = await WriteAsync(buyer, HttpMethod.Post, "/api/basket/checkout", basketCheckout);
        Assert.Equal(HttpStatusCode.OK, replay.StatusCode);
        Assert.Equal(order.Id, (await replay.Content.ReadFromJsonAsync<OrderView>())!.Id);
        Assert.Equal(HttpStatusCode.Conflict, (await WriteAsync(buyer, HttpMethod.Post, "/api/orders",
            checkout with { Address = "Başqa ünvan" })).StatusCode);

        Assert.Equal(1, (await buyer.GetFromJsonAsync<ProductView>($"/api/catalog/products/{product.Id}"))!.Stock);
        Assert.Equal(HttpStatusCode.Conflict, (await WriteAsync(buyer, HttpMethod.Post, "/api/orders",
            checkout with { RequestId = Guid.NewGuid() })).StatusCode);
        Assert.Equal(1, (await buyer.GetFromJsonAsync<ProductView>($"/api/catalog/products/{product.Id}"))!.Stock);

        var statusUrl = $"/api/admin/orders/{order.Id}/status";
        Assert.Equal(HttpStatusCode.Forbidden, (await WriteAsync(buyer, HttpMethod.Put, statusUrl, new { status = "cancelled" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await WriteAsync(admin, HttpMethod.Put, statusUrl, new { status = "delivered" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await WriteAsync(admin, HttpMethod.Put, statusUrl, new { status = "cancelled" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await WriteAsync(admin, HttpMethod.Put, statusUrl, new { status = "cancelled" })).StatusCode);
        Assert.Equal(3, (await buyer.GetFromJsonAsync<ProductView>($"/api/catalog/products/{product.Id}"))!.Stock);
        var cancelled = await buyer.GetFromJsonAsync<JsonElement>(orderUrl);
        Assert.Equal("cancelled", cancelled.GetProperty("status").GetString());
        Assert.Equal(new[] { "pending", "cancelled" }, cancelled.GetProperty("timeline").EnumerateArray()
            .Select(item => item.GetProperty("status").GetString()).ToArray());
        Assert.False(cancelled.TryGetProperty("customerPhone", out _));
        var fulfilment = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/orders/{order.Id}");
        Assert.Equal("+994501234567", fulfilment.GetProperty("customerPhone").GetString());

        var concurrent = await Task.WhenAll(
            WriteAsync(buyer, HttpMethod.Post, "/api/orders", checkout with { RequestId = Guid.NewGuid() }),
            WriteAsync(admin, HttpMethod.Post, "/api/orders", checkout with { RequestId = Guid.NewGuid() }));
        using var first = concurrent[0];
        using var second = concurrent[1];
        Assert.Equal(new[] { HttpStatusCode.Created, HttpStatusCode.Conflict },
            concurrent.Select(response => response.StatusCode).Order().ToArray());
        var accepted = concurrent.Single(response => response.StatusCode == HttpStatusCode.Created);
        var activeOrder = (await accepted.Content.ReadFromJsonAsync<OrderView>())!;
        foreach (var status in new[] { "confirmed", "shipped", "completed" })
        {
            Assert.Equal(HttpStatusCode.NoContent, (await WriteAsync(admin, HttpMethod.Put,
                $"/api/admin/orders/{activeOrder.Id}/status", new { status })).StatusCode);
        }

        var cashUrl = $"/api/admin/orders/{activeOrder.Id}/cash";
        Assert.Equal(HttpStatusCode.Forbidden, (await WriteAsync(buyer, HttpMethod.Put, cashUrl, new { amountMinor = 90000 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await WriteAsync(admin, HttpMethod.Put, cashUrl, new { amountMinor = 1 })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await WriteAsync(admin, HttpMethod.Put, cashUrl, new { amountMinor = 90000 })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await WriteAsync(admin, HttpMethod.Put, cashUrl, new { amountMinor = 90000 })).StatusCode);
        var paid = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/orders/{activeOrder.Id}");
        Assert.Equal("received", paid.GetProperty("paymentStatus").GetString());
        Assert.False(string.IsNullOrWhiteSpace(paid.GetProperty("cashRecordedBy").GetString()));
        var dashboard = await admin.GetFromJsonAsync<JsonElement>("/api/admin/dashboard");
        Assert.Equal(90000, dashboard.GetProperty("day").GetProperty("cashReceivedMinor").GetInt64());

        var audit = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/audit?entity=order&entityId={activeOrder.Id}");
        var cashEvent = Assert.Single(audit.EnumerateArray(), item => item.GetProperty("changes").TryGetProperty("CashReceivedUtc", out _));
        Assert.Contains("@", cashEvent.GetProperty("actorEmail").GetString());
        Assert.Equal(HttpStatusCode.Forbidden, (await buyer.GetAsync("/api/admin/audit")).StatusCode);

        using var last = await WriteAsync(buyer, HttpMethod.Post, "/api/orders",
            checkout with { RequestId = Guid.NewGuid(), Items = [new Line(product.Id, 1)] });
        Assert.Equal(HttpStatusCode.Created, last.StatusCode);
        var reservedOrder = (await last.Content.ReadFromJsonAsync<OrderView>())!;
        var database = scope.ServiceProvider.GetRequiredService<AccountsDbContext>();
        Assert.Equal(0, await ReservationExpiry.ReleaseAsync(database, DateTime.UtcNow, CancellationToken.None));
        var afterExpiry = DateTime.UtcNow.AddDays(8);
        Assert.Equal(1, await ReservationExpiry.ReleaseAsync(database, afterExpiry, CancellationToken.None));
        Assert.Equal(0, await ReservationExpiry.ReleaseAsync(database, afterExpiry, CancellationToken.None));
        var expired = await buyer.GetFromJsonAsync<OrderView>($"/api/orders/{reservedOrder.Id}");
        Assert.Equal("expired", expired!.Status);

        var completed = await admin.GetFromJsonAsync<OrderView[]>("/api/admin/orders?status=completed&page=1&pageSize=1");
        Assert.Equal(activeOrder.Id, Assert.Single(completed!).Id);
        Assert.Equal(1, (await buyer.GetFromJsonAsync<ProductView>($"/api/catalog/products/{product.Id}"))!.Stock);
    }

    private static async Task<HttpStatusCode> LoginAsync(HttpClient client, string email, string password)
    {
        using var response = await client.PostAsJsonAsync("/api/accounts/login", new { email, password });
        return response.StatusCode;
    }

    private static async Task<HttpResponseMessage> WriteAsync(HttpClient client, HttpMethod method, string url, object body)
    {
        using var request = new HttpRequestMessage(method, url) { Content = JsonContent.Create(body) };
        request.Headers.Add("X-KomputerServis-Request", "1");
        return await client.SendAsync(request);
    }

    private sealed record Checkout(Guid RequestId, string Address, string? Metro, string? Note, Line[] Items);
    private sealed record Line(Guid ProductId, int Quantity);
    private sealed record ProductView(Guid Id, int Stock);
    private sealed record OrderView(Guid Id, long TotalMinor, string Status);
}
