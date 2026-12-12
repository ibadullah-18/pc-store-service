using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KomputerServis.Api.Accounts;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KomputerServis.Api.Tests;

public sealed class StaffTests
{
    [Fact]
    public async Task Employee_can_only_use_granted_modules_and_revocation_applies_to_an_active_session()
    {
        using var app = new AccountSessionTests.TestApi();
        var options = new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") };
        using var admin = app.CreateClient(options);
        using var employee = app.CreateClient(options);
        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AccountsDbContext>().Database.MigrateAsync();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<CustomerAccount>>();
        const string adminEmail = "staff-owner@example.com";
        const string staffEmail = "employee@example.com";
        const string password = "Test-only staffing password";
        foreach (var email in new[] { adminEmail, staffEmail })
        {
            Assert.True((await users.CreateAsync(new CustomerAccount
            {
                UserName = email, Email = email, EmailConfirmed = true,
                FirstName = "Əli", LastName = "Əliyev", Gender = "Kişi", Age = 29
            }, password)).Succeeded);
        }

        Assert.True((await AdministratorProvisioning.GrantAsync(adminEmail, users,
            scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>())).Succeeded);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsJsonAsync("/api/accounts/login", new { email = adminEmail, password })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await employee.PostAsJsonAsync("/api/accounts/login", new { email = staffEmail, password })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await employee.GetAsync("/api/admin/orders")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await employee.GetAsync("/api/admin/me")).StatusCode);
        var owner = await admin.GetFromJsonAsync<JsonElement>("/api/admin/me");
        Assert.True(owner.GetProperty("administrator").GetBoolean());
        Assert.Contains("cash-payments", owner.GetProperty("permissions").EnumerateArray().Select(item => item.GetString()));

        var body = new { email = staffEmail, permissions = new[] { "orders", "dashboard" } };
        using var request = new HttpRequestMessage(HttpMethod.Put, "/api/admin/staff") { Content = JsonContent.Create(body) };
        request.Headers.Add("X-KomputerServis-Request", "1");
        Assert.Equal(HttpStatusCode.NoContent, (await admin.SendAsync(request)).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await employee.GetAsync("/api/admin/orders")).StatusCode);
        var access = await employee.GetFromJsonAsync<JsonElement>("/api/admin/me");
        Assert.False(access.GetProperty("administrator").GetBoolean());
        Assert.Equal(["dashboard", "orders"], access.GetProperty("permissions").EnumerateArray().Select(item => item.GetString()!).ToArray());
        Assert.Equal(HttpStatusCode.Forbidden, (await employee.GetAsync("/api/admin/banners")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await employee.GetAsync("/api/admin/staff")).StatusCode);
        var dashboard = await employee.GetFromJsonAsync<JsonElement>("/api/admin/dashboard");
        Assert.Equal(0, dashboard.GetProperty("day").GetProperty("orders").GetInt32());
        Assert.Equal(0, dashboard.GetProperty("week").GetProperty("deliveredRevenueMinor").GetInt64());
        Assert.Equal("healthy", dashboard.GetProperty("siteStatus").GetString());
        Assert.Equal("not-configured", dashboard.GetProperty("analytics").GetProperty("status").GetString());

        Assert.Equal(HttpStatusCode.OK, (await employee.GetAsync("/api/admin/dashboard/analytics")).StatusCode);
        var traffic = await employee.GetFromJsonAsync<JsonElement>("/api/admin/dashboard/analytics");
        Assert.Equal("not-configured", traffic.GetProperty("status").GetString());

        var emptyFooter = await employee.GetFromJsonAsync<JsonElement>("/api/store/footer");
        Assert.Empty(emptyFooter.GetProperty("phones").EnumerateArray());
        var page = new { title = "İstifadə şərtləri", body = "Sınaq mətni", published = false };
        Assert.Equal(HttpStatusCode.Forbidden, await PutAsync(employee, "/api/admin/site/pages/sertler", page));
        Assert.Equal(HttpStatusCode.NoContent, await PutAsync(admin, "/api/admin/site/pages/sertler", page));
        Assert.Equal(HttpStatusCode.NotFound, (await employee.GetAsync("/api/store/pages/sertler")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, await PutAsync(admin, "/api/admin/site/pages/sertler", page with { published = true }));
        var published = await employee.GetFromJsonAsync<JsonElement>("/api/store/pages/sertler");
        Assert.Equal(page.body, published.GetProperty("body").GetString());
        Assert.Equal(HttpStatusCode.NoContent, await PutAsync(admin, "/api/admin/site/footer", new
        {
            phones = new[] { "0501234567" },
            socialLinks = new[] { new { label = "Instagram", url = "https://instagram.com/komputerservis.test" } },
            links = new[] { new { label = "Şərtlər", url = "/sertler" } }
        }));
        var footer = await employee.GetFromJsonAsync<JsonElement>("/api/store/footer");
        Assert.Equal("+994501234567", Assert.Single(footer.GetProperty("phones").EnumerateArray()).GetString());

        var staff = (await users.FindByEmailAsync(staffEmail))!;
        using var revoke = new HttpRequestMessage(HttpMethod.Delete, $"/api/admin/staff/{staff.Id}");
        revoke.Headers.Add("X-KomputerServis-Request", "1");
        Assert.Equal(HttpStatusCode.NoContent, (await admin.SendAsync(revoke)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await employee.GetAsync("/api/admin/orders")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await employee.GetAsync("/api/admin/me")).StatusCode);

        var audit = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/audit?entity=staff&entityId={staff.Id}");
        Assert.Equal(["deleted", "added"], audit.EnumerateArray().Select(item => item.GetProperty("action").GetString()!).ToArray());
        Assert.All(audit.EnumerateArray(), item => Assert.Equal(staffEmail, item.GetProperty("subjectEmail").GetString()));
        Assert.All(audit.EnumerateArray(), item => Assert.Equal(adminEmail, item.GetProperty("actorEmail").GetString()));
    }

    private static async Task<HttpStatusCode> PutAsync(HttpClient client, string path, object body)
    {
        using var request = new HttpRequestMessage(HttpMethod.Put, path) { Content = JsonContent.Create(body) };
        request.Headers.Add("X-KomputerServis-Request", "1");
        using var response = await client.SendAsync(request);
        return response.StatusCode;
    }
}