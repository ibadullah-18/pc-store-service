using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KomputerServis.Api.Tests;

public sealed class RepairTests
{
    [Fact]
    public async Task Repair_request_keeps_a_snapshot_when_the_customer_deletes_the_device()
    {
        using var app = new AccountSessionTests.TestApi();
        var options = new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") };
        using var owner = app.CreateClient(options);
        using var admin = app.CreateClient(options);
        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AccountsDbContext>().Database.MigrateAsync();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<CustomerAccount>>();
        const string password = "Test-only repairs password";
        foreach (var email in new[] { "owner@example.com", "repair-admin@example.com" })
        {
            Assert.True((await users.CreateAsync(new CustomerAccount
            {
                UserName = email, Email = email, EmailConfirmed = true, PhoneNumber = "+994501234567",
                FirstName = "Əli", LastName = "Əliyev", Gender = "Kişi", Age = 29
            }, password)).Succeeded);
        }

        Assert.True((await AdministratorProvisioning.GrantAsync("repair-admin@example.com", users,
            scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>())).Succeeded);
        Assert.Equal(HttpStatusCode.NoContent, (await owner.PostAsJsonAsync("/api/accounts/login",
            new { email = "owner@example.com", password })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsJsonAsync("/api/accounts/login",
            new { email = "repair-admin@example.com", password })).StatusCode);

        using var device = await WriteAsync(owner, HttpMethod.Post, "/api/accounts/devices",
            new { type = "desktop", model = "Ev kompüteri", cpu = "Ryzen 7", ram = "32 GB", gpu = "RTX 4070" });
        Assert.Equal(HttpStatusCode.Created, device.StatusCode);
        var deviceId = (await device.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        var picture = new { type = "desktop", model = "Ev kompüteri", imageUrl = "https://manufacturer.example.com/model.png" };
        Assert.Equal(HttpStatusCode.Forbidden,
            (await WriteAsync(owner, HttpMethod.Put, "/api/admin/device-model-images", picture)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,
            (await WriteAsync(admin, HttpMethod.Put, "/api/admin/device-model-images", picture)).StatusCode);
        var savedDevice = await owner.GetFromJsonAsync<JsonElement>($"/api/accounts/devices/{deviceId}");
        Assert.Equal(picture.imageUrl, savedDevice.GetProperty("imageUrl").GetString());

        using var request = await WriteAsync(owner, HttpMethod.Post, "/api/repairs",
            new { deviceId, problem = "Kompüter işə düşəndə ekran qara qalır." });
        Assert.Equal(HttpStatusCode.Created, request.StatusCode);
        var repairId = (await request.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        var aiUrl = $"/api/repairs/{repairId}/messages";
        Assert.Equal(HttpStatusCode.BadRequest, (await WriteAsync(owner, HttpMethod.Post, aiUrl,
            new { text = "Ekran qaradır.", allowAiProcessing = false })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await WriteAsync(owner, HttpMethod.Post, aiUrl,
            new { text = "Ekran qaradır.", allowAiProcessing = true })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await WriteAsync(owner, HttpMethod.Post,
            $"/api/repairs/{repairId}/handoff", new { allowAiProcessing = true })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await WriteAsync(owner, HttpMethod.Delete,
            $"/api/accounts/devices/{deviceId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await owner.GetAsync($"/api/accounts/devices/{deviceId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/api/repairs/{repairId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await owner.GetAsync($"/api/admin/repairs/{repairId}")).StatusCode);

        var repair = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/repairs/{repairId}");
        Assert.Equal("Ryzen 7", repair.GetProperty("device").GetProperty("cpu").GetString());
        Assert.Equal("+994501234567", repair.GetProperty("customerPhone").GetString());
        Assert.Equal(2, repair.GetProperty("messages").GetArrayLength());
        Assert.Equal("AI test cavabı", repair.GetProperty("aiSummary").GetString());
        Assert.Equal(HttpStatusCode.NoContent, (await WriteAsync(admin, HttpMethod.Put,
            $"/api/admin/repairs/{repairId}/status", new { status = "in-review" })).StatusCode);
        var customerView = await owner.GetFromJsonAsync<JsonElement>($"/api/repairs/{repairId}");
        Assert.Equal("in-review", customerView.GetProperty("status").GetString());
    }

    private static async Task<HttpResponseMessage> WriteAsync(HttpClient client, HttpMethod method, string url, object? body = null)
    {
        using var request = new HttpRequestMessage(method, url);
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        request.Headers.Add("X-KomputerServis-Request", "1");
        return await client.SendAsync(request);
    }
}
