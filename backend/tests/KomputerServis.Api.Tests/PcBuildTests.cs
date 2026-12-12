using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KomputerServis.Api.Tests;

public sealed class PcBuildTests
{
    [Fact]
    public async Task Build_check_reports_socket_and_memory_mismatches_using_catalog_prices()
    {
        using var app = new AccountSessionTests.TestApi();
        using var client = app.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AccountsDbContext>().Database.MigrateAsync();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<CustomerAccount>>();
        const string email = "builder-owner@example.com";
        const string password = "Test-only PC builder password";
        Assert.True((await users.CreateAsync(new CustomerAccount
        {
            UserName = email, Email = email, EmailConfirmed = true,
            FirstName = "Əli", LastName = "Əliyev", Gender = "Kişi", Age = 29
        }, password)).Succeeded);
        Assert.True((await AdministratorProvisioning.GrantAsync(email, users,
            scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>())).Succeeded);
        Assert.Equal(HttpStatusCode.NoContent,
            (await client.PostAsJsonAsync("/api/accounts/login", new { email, password })).StatusCode);

        var cpu = await AddPartAsync(client, "CPU", new { kind = "cpu", socket = "AM5", powerWatts = 105 });
        var board = await AddPartAsync(client, "BOARD", new { kind = "motherboard", socket = "LGA1700",
            memoryStandard = "DDR4", formFactor = "ATX" });
        var ram = await AddPartAsync(client, "RAM", new { kind = "memory", memoryStandard = "DDR5" });

        using var response = await client.PostAsJsonAsync("/api/pc-builds/check", new { productIds = new[] { cpu, board, ram } });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var result = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(30000, result.GetProperty("totalMinor").GetInt64());
        Assert.False(result.GetProperty("canOrder").GetBoolean());
        var issues = result.GetProperty("issues").EnumerateArray().Select(issue => issue.GetProperty("code").GetString()).ToArray();
        Assert.Contains("cpu-socket-mismatch", issues);
        Assert.Contains("memory-standard-mismatch", issues);
        Assert.Contains("missing-parts", issues);

        var compatibleBoard = await AddPartAsync(client, "BOARD-2", new { kind = "motherboard", socket = "AM5",
            memoryStandard = "DDR5", formFactor = "ATX", supportedCpuProductIds = new[] { cpu } });
        var gpu = await AddPartAsync(client, "GPU", new { kind = "gpu", lengthMm = 270, powerWatts = 220 });
        var psu = await AddPartAsync(client, "PSU", new { kind = "psu", powerWatts = 650 });
        var chassis = await AddPartAsync(client, "CASE", new { kind = "case", maxGpuLengthMm = 320,
            supportedFormFactors = new[] { "ATX" } });
        var storage = await AddPartAsync(client, "SSD", new { kind = "storage" });
        var cooler = await AddPartAsync(client, "COOLER", new { kind = "cooler", socket = "AM5" });
        var compatibleParts = new[] { cpu, compatibleBoard, ram, gpu, psu, chassis, storage, cooler };

        using var compatible = await client.PostAsJsonAsync("/api/pc-builds/check", new { productIds = compatibleParts });
        Assert.Equal(HttpStatusCode.OK, compatible.StatusCode);
        var preview = await compatible.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(preview.GetProperty("canOrder").GetBoolean());
        Assert.Empty(preview.GetProperty("benchmarks").EnumerateArray());

        using var measurement = new HttpRequestMessage(HttpMethod.Post, "/api/admin/pc-builds/benchmarks")
        {
            Content = JsonContent.Create(new
            {
                productIds = compatibleParts, title = "Test oyun", resolution = "1920x1080",
                preset = "High", averageFps = 144, sourceUrl = "https://benchmarks.example.com/build-1"
            })
        };
        measurement.Headers.Add("X-KomputerServis-Request", "1");
        Assert.Equal(HttpStatusCode.Created, (await client.SendAsync(measurement)).StatusCode);
        using var withBenchmark = await client.PostAsJsonAsync("/api/pc-builds/check", new { productIds = compatibleParts.Reverse().ToArray() });
        var measured = await withBenchmark.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(144, Assert.Single(measured.GetProperty("benchmarks").EnumerateArray())
            .GetProperty("averageFps").GetInt32());

        Assert.Equal(HttpStatusCode.Conflict, await OrderBuildAsync(client, [cpu, board, ram]));
        Assert.Equal(HttpStatusCode.Created, await OrderBuildAsync(client, compatibleParts));
    }

    private static async Task<HttpStatusCode> OrderBuildAsync(HttpClient client, Guid[] parts)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/orders")
        {
            Content = JsonContent.Create(new
            {
                requestId = Guid.NewGuid(), address = "Bakı, Nizami küçəsi 20", isPcBuild = true,
                items = parts.Select(productId => new { productId, quantity = 1 })
            })
        };
        request.Headers.Add("X-KomputerServis-Request", "1");
        using var response = await client.SendAsync(request);
        return response.StatusCode;
    }

    private static async Task<Guid> AddPartAsync(HttpClient client, string sku, object spec)
    {
        using var create = new HttpRequestMessage(HttpMethod.Post, "/api/admin/catalog/products")
        {
            Content = JsonContent.Create(new { sku, name = sku, category = "component", priceMinor = 10000, stock = 2, published = true })
        };
        create.Headers.Add("X-KomputerServis-Request", "1");
        using var response = await client.SendAsync(create);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var id = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        using var update = new HttpRequestMessage(HttpMethod.Put, $"/api/admin/catalog/products/{id}/pc-spec")
        {
            Content = JsonContent.Create(spec)
        };
        update.Headers.Add("X-KomputerServis-Request", "1");
        Assert.Equal(HttpStatusCode.NoContent, (await client.SendAsync(update)).StatusCode);

        // Staff read back the stored specification; shoppers never see it on the product view.
        var stored = await client.GetFromJsonAsync<JsonElement>($"/api/admin/catalog/products/{id}");
        Assert.Equal(JsonSerializer.SerializeToElement(spec).GetProperty("kind").GetString(),
            stored.GetProperty("pcSpec").GetProperty("kind").GetString());
        var shown = await client.GetFromJsonAsync<JsonElement>($"/api/catalog/products/{id}");
        Assert.False(shown.TryGetProperty("pcSpec", out _));
        return id;
    }
}
