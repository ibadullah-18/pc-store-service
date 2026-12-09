using System.Threading.RateLimiting;
using KomputerServis.Api.Accounts;
using KomputerServis.Api.Store;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();
builder.Services.AddValidation();
builder.Services.AddDbContext<AccountsDbContext>(options => options.UseSqlite(
    builder.Configuration.GetConnectionString("Accounts")
    ?? $"Data Source={Path.Combine(builder.Environment.ContentRootPath, "accounts.db")}"));
builder.Services.AddIdentityCore<CustomerAccount>(options =>
{
    options.User.RequireUniqueEmail = true;
    options.Password.RequiredLength = RegistrationEndpoint.MinimumPasswordLength;
    options.Password.RequireDigit = false;
    options.Password.RequireLowercase = false;
    options.Password.RequireUppercase = false;
    options.Password.RequireNonAlphanumeric = false;
}).AddEntityFrameworkStores<AccountsDbContext>();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("registration", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.MapToIPv6().ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
});
builder.Services.Configure<StoreSettings>(builder.Configuration.GetSection(StoreSettings.SectionName));

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();
app.UseRateLimiter();
app.MapPost("/api/accounts/register", RegistrationEndpoint.RegisterAsync)
    .RequireRateLimiting("registration")
    .WithName("RegisterAccount");
app.MapHealthChecks("/health");
app.MapGet("/api/store/settings", (IOptionsMonitor<StoreSettings> settings) => settings.CurrentValue)
    .WithName("GetStoreSettings");

app.Run();
