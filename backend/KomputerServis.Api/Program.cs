using System.Threading.RateLimiting;
using KomputerServis.Api;
using KomputerServis.Api.Accounts;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using KomputerServis.Api.Catalog;
using KomputerServis.Api.Orders;
using KomputerServis.Api.PcBuilds;
using KomputerServis.Api.Repairs;
using KomputerServis.Api.Store;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

var grantAdministrator = args.Length > 0 && args[0] == "grant-admin";
if (grantAdministrator && (args.Length != 2 || string.IsNullOrWhiteSpace(args[1])))
{
    Console.Error.WriteLine("Usage: grant-admin <confirmed-email>");
    Environment.ExitCode = 2;
    return;
}

var migrate = args is ["migrate"];
var builder = WebApplication.CreateBuilder(grantAdministrator || migrate ? [] : args);

builder.Services.AddOpenApi();
builder.Services.AddHealthChecks()
    .AddCheck<DatabaseReadiness>("database", tags: ["ready"], timeout: TimeSpan.FromSeconds(3));
var dataProtection = builder.Services.AddDataProtection().SetApplicationName("KomputerServis");
if (builder.Configuration["DataProtection:KeyDirectory"] is { Length: > 0 } keyDirectory)
{
    dataProtection.PersistKeysToFileSystem(new DirectoryInfo(keyDirectory));
}
builder.Services.AddValidation();
builder.Services.Configure<AccountEmailOptions>(builder.Configuration.GetSection("AccountEmail"));
builder.Services.AddScoped<IEmailSender<CustomerAccount>, AccountEmailSender>();
builder.Services.AddScoped<AccountConfirmation>();
builder.Services.Configure<RepairAiOptions>(builder.Configuration.GetSection("RepairAi"));
builder.Services.AddHttpClient("repair-ai", client => client.Timeout = TimeSpan.FromSeconds(20));
builder.Services.AddScoped<RepairAssistant>();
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
}).AddRoles<IdentityRole>()
    .AddEntityFrameworkStores<AccountsDbContext>()
    .AddSignInManager()
    .AddDefaultTokenProviders();
builder.Services.Configure<DataProtectionTokenProviderOptions>(options =>
    options.TokenLifespan = TimeSpan.FromHours(2));
var authentication = builder.Services.AddAuthentication(IdentityConstants.ApplicationScheme);
authentication.AddIdentityCookies();
authentication.ConfigureGoogle(builder.Configuration);
builder.Services.Configure<Microsoft.AspNetCore.Authentication.Cookies.CookieAuthenticationOptions>(
    IdentityConstants.ExternalScheme, options =>
    {
        options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
        options.ExpireTimeSpan = TimeSpan.FromMinutes(5);
        options.SlidingExpiration = false;
    });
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

if (migrate)
{
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<AccountsDbContext>().Database.MigrateAsync();
    return;
}

if (grantAdministrator)
{
    await using var scope = app.Services.CreateAsyncScope();
    var result = await AdministratorProvisioning.GrantAsync(
        args[1],
        scope.ServiceProvider.GetRequiredService<UserManager<CustomerAccount>>(),
        scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>());
    if (!result.Succeeded)
    {
        Console.Error.WriteLine(string.Join(Environment.NewLine, result.Errors.Select(error => error.Description)));
        Environment.ExitCode = 1;
        return;
    }

    Console.WriteLine("Administrator access granted.");
    return;
}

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
app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = _ => false });
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Tags.Contains("ready") });
app.MapPut("/api/admin/store/settings", StoreSettingsEndpoints.UpdateAsync)
    .RequireAuthorization(policy => policy.RequireRole(AdministratorProvisioning.Role))
    .WithName("UpdateStoreSettings");
app.MapGet("/api/store/settings", StoreSettingsEndpoints.GetAsync)
    .WithName("GetStoreSettings");

app.MapGoogleAccounts();
app.MapCatalog();
app.MapOrders();
app.MapPcBuilds();
app.MapBenchmarks();
app.MapCustomerDevices();
app.MapDeviceModelImages();
app.MapRepairs();
app.Run();
