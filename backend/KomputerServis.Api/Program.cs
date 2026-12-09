using System.Threading.RateLimiting;
using KomputerServis.Api.Accounts;
using KomputerServis.Api.Store;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();
builder.Services.AddValidation();
builder.Services.Configure<AccountEmailOptions>(builder.Configuration.GetSection("AccountEmail"));
builder.Services.AddScoped<IEmailSender<CustomerAccount>, AccountEmailSender>();
builder.Services.AddScoped<AccountConfirmation>();
builder.Services.AddDbContext<AccountsDbContext>(options => options.UseSqlite(
    builder.Configuration.GetConnectionString("Accounts")
    ?? $"Data Source={Path.Combine(builder.Environment.ContentRootPath, "accounts.db")}"));
builder.Services.AddIdentityCore<CustomerAccount>(options =>
{
    options.User.RequireUniqueEmail = true;
    options.SignIn.RequireConfirmedEmail = true;
    options.Password.RequiredLength = RegistrationEndpoint.MinimumPasswordLength;
    options.Password.RequireDigit = false;
    options.Password.RequireLowercase = false;
    options.Password.RequireUppercase = false;
    options.Password.RequireNonAlphanumeric = false;
}).AddEntityFrameworkStores<AccountsDbContext>()
    .AddSignInManager()
    .AddDefaultTokenProviders();
builder.Services.Configure<DataProtectionTokenProviderOptions>(options =>
    options.TokenLifespan = TimeSpan.FromHours(2));
builder.Services.AddAuthentication(IdentityConstants.ApplicationScheme).AddIdentityCookies();
builder.Services.AddAuthorization();
builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.Name = "__Host-KomputerServis";
    options.Cookie.Path = "/";
    options.Cookie.HttpOnly = true;
    options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    options.Cookie.SameSite = SameSiteMode.Strict;
    options.ExpireTimeSpan = TimeSpan.FromHours(8);
    options.SlidingExpiration = false;
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = context =>
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    };
});
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("account-public", context => RateLimitPartition.GetFixedWindowLimiter(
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
    .RequireRateLimiting("account-public")
    .WithName("RegisterAccount");
app.MapPost("/api/accounts/confirm-email", AccountSessionEndpoints.ConfirmEmailAsync)
    .RequireRateLimiting("account-public")
    .WithName("ConfirmAccountEmail");
app.MapPost("/api/accounts/resend-confirmation", AccountConfirmation.ResendAsync)
    .RequireRateLimiting("account-public")
    .WithName("ResendAccountConfirmation");
app.MapPost("/api/accounts/login", AccountSessionEndpoints.LoginAsync)
    .RequireRateLimiting("account-public")
    .WithName("LoginAccount");
app.MapGet("/api/accounts/me", AccountSessionEndpoints.GetProfileAsync)
    .RequireAuthorization()
    .WithName("GetAccountProfile");
app.MapPost("/api/accounts/logout", AccountSessionEndpoints.LogoutAsync)
    .RequireAuthorization()
    .WithName("LogoutAccount");
app.MapHealthChecks("/health");
app.MapGet("/api/store/settings", (IOptionsMonitor<StoreSettings> settings) => settings.CurrentValue)
    .WithName("GetStoreSettings");

app.Run();
