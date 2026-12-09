using System.Net;
using System.Net.Http.Json;
using KomputerServis.Api.Accounts;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KomputerServis.Api.Tests;

public sealed class CatalogTests
{
    [Fact]
    public async Task Admin_manages_stock_and_only_published_products_appear_in_catalog()
    {
        using var app = new AccountSessionTests.TestApi();
        var options = new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") };
        using var admin = app.CreateClient(options);
        using var visitor = app.CreateClient(options);
        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AccountsDbContext>().Database.MigrateAsync();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<CustomerAccount>>();
        const string email = "catalog-owner@example.com";
        const string password = "Test-only catalog password";
        Assert.True((await users.CreateAsync(new CustomerAccount
        {
            UserName = email, Email = email, EmailConfirmed = true,
            FirstName = "Əli", LastName = "Əliyev", Gender = "Kişi", Age = 29
        }, password)).Succeeded);
        Assert.True((await AdministratorProvisioning.GrantAsync(email, users,
            scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>())).Succeeded);

        var draft = new ProductInput("CPU-001", "Ryzen prosessor", "component", 49990, 4, false, null);
        Assert.Equal(HttpStatusCode.Unauthorized, (await WriteAsync(visitor, HttpMethod.Post, "/api/admin/catalog/products", draft)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,
            (await admin.PostAsJsonAsync("/api/accounts/login", new { email, password })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await WriteAsync(admin, HttpMethod.Post, "/api/admin/catalog/products", draft with { Stock = -1 })).StatusCode);
        using var created = await WriteAsync(admin, HttpMethod.Post, "/api/admin/catalog/products", draft);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var product = await created.Content.ReadFromJsonAsync<ProductOutput>();
        Assert.NotNull(product);
        var publicUrl = $"/api/catalog/products/{product.Id}";
        var adminUrl = $"/api/admin/catalog/products/{product.Id}";
        Assert.Equal(HttpStatusCode.NotFound, (await visitor.GetAsync(publicUrl)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,
            (await WriteAsync(admin, HttpMethod.Post, "/api/admin/catalog/products", draft with { Sku = "cpu-001" })).StatusCode);

        var published = draft with { Published = true, Stock = 3, Version = product.Version };
        Assert.Equal(HttpStatusCode.NoContent, (await WriteAsync(admin, HttpMethod.Put, adminUrl, published)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await WriteAsync(admin, HttpMethod.Put, adminUrl, published)).StatusCode);

        var visible = await visitor.GetFromJsonAsync<ProductOutput>(publicUrl);
        Assert.NotNull(visible);
        Assert.Equal(3, visible.Stock);
        Assert.Equal(49990, visible.PriceMinor);
        Assert.Single((await visitor.GetFromJsonAsync<ProductPage>("/api/catalog/products?category=component&q=ryzen"))!.Items);
        Assert.Empty((await visitor.GetFromJsonAsync<ProductPage>("/api/catalog/products?category=accessory"))!.Items);

        Assert.Equal(HttpStatusCode.NoContent, (await WriteAsync(admin, HttpMethod.Put, adminUrl,
            published with { Published = false, Version = visible.Version })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await visitor.GetAsync(publicUrl)).StatusCode);
    }

    private static Task<HttpResponseMessage> WriteAsync(HttpClient client, HttpMethod method, string url, ProductInput body)
    {
        var request = new HttpRequestMessage(method, url) { Content = JsonContent.Create(body) };
        request.Headers.Add("X-KomputerServis-Request", "1");
        return client.SendAsync(request);
    }

    private sealed record ProductInput(string Sku, string Name, string Category, int PriceMinor, int Stock, bool Published, long? Version);
    private sealed record ProductOutput(Guid Id, int PriceMinor, int Stock, long Version);
    private sealed record ProductPage(ProductOutput[] Items);
}
