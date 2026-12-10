using System.Net;
using KomputerServis.Api;
using KomputerServis.Api.Accounts;
using KomputerServis.Api.Administration;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using KomputerServis.Api.Catalog;
using KomputerServis.Api.Marketing;
using KomputerServis.Api.Orders;
using KomputerServis.Api.PcBuilds;
using KomputerServis.Api.Repairs;
using KomputerServis.Api.Store;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

var grantAdministrator = args.Length > 0 && args[0] == "grant-admin";
if (grantAdministrator && (args.Length != 2 || string.IsNullOrWhiteSpace(args[1])))
{
    Console.Error.WriteLine("Usage: grant-admin <confirmed-email>");
    Environment.ExitCode = 2;
    return;
}

var backupOperation = args.FirstOrDefault() is "backup-db" or "verify-backup";
if (backupOperation && (args.Length != 2 || string.IsNullOrWhiteSpace(args[1])))
{
    Console.Error.WriteLine("Usage: backup-db <file> or verify-backup <file>");
    Environment.ExitCode = 2;
    return;
}

var migrate = args is ["migrate"];
var seedDemoCatalog = args is ["seed-demo-catalog"];
var builder = WebApplication.CreateBuilder(grantAdministrator || migrate || seedDemoCatalog || backupOperation ? [] : args);

builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 128 * 1024);
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails(options => options.CustomizeProblemDetails = context =>
    context.ProblemDetails.Extensions["requestId"] = context.HttpContext.TraceIdentifier);
var trustedProxy = builder.Configuration["ReverseProxy:KnownProxy"];
if (!string.IsNullOrWhiteSpace(trustedProxy))
{
    if (!IPAddress.TryParse(trustedProxy, out var proxyAddress))
    {
        throw new InvalidOperationException("ReverseProxy:KnownProxy must be an IP address.");
    }

    builder.Services.Configure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        options.ForwardLimit = 1;
        options.RequireHeaderSymmetry = true;
        options.KnownProxies.Clear();
        options.KnownIPNetworks.Clear();
        options.KnownProxies.Add(proxyAddress);
    });
}
builder.Services.AddHealthChecks()
    .AddCheck<DatabaseReadiness>("database", tags: ["ready"], timeout: TimeSpan.FromSeconds(3));
var dataProtection = builder.Services.AddDataProtection().SetApplicationName("KomputerServis");
if (builder.Configuration["DataProtection:KeyDirectory"] is { Length: > 0 } keyDirectory)
{
    dataProtection.PersistKeysToFileSystem(new DirectoryInfo(keyDirectory));
}
builder.Services.AddValidation();
builder.Services.AddHostedService<ReservationExpiry>();
builder.Services.Configure<OperationalAlertOptions>(builder.Configuration.GetSection("OperationalAlerts"));
builder.Services.Configure<OffsiteBackupOptions>(builder.Configuration.GetSection("OffsiteBackup"));
builder.Services.AddHttpClient("offsite-backup", client => client.Timeout = TimeSpan.FromMinutes(5))
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false })
    .RemoveAllLoggers();
builder.Services.AddHttpClient("operational-alerts", client => client.Timeout = TimeSpan.FromSeconds(10))
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false })
    .RemoveAllLoggers();
builder.Services.AddSingleton<OperationalAlerts>();
builder.Services.AddHostedService(services => services.GetRequiredService<OperationalAlerts>());
builder.Services.AddHostedService<OffsiteBackup>();
builder.Services.Configure<AccountEmailOptions>(builder.Configuration.GetSection("AccountEmail"));
builder.Services.AddScoped<IEmailSender<CustomerAccount>, AccountEmailSender>();
builder.Services.AddScoped<AccountConfirmation>();
builder.Services.Configure<RepairAiOptions>(builder.Configuration.GetSection("RepairAi"));
builder.Services.AddHttpClient("repair-ai", client => client.Timeout = TimeSpan.FromSeconds(20));
builder.Services.AddScoped<RepairAssistant>();
builder.Services.AddHttpClient("catalog-ai", client => client.Timeout = TimeSpan.FromSeconds(5));
builder.Services.AddHttpClient("ga4");
builder.Services.AddSingleton<IAnalyticsAccessToken, GoogleAnalyticsAccessToken>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<AuditInterceptor>();
builder.Services.AddDbContext<AccountsDbContext>((services, options) => options
    .AddInterceptors(services.GetRequiredService<AuditInterceptor>()).UseSqlite(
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
builder.Services.Configure<SecurityStampValidatorOptions>(options =>
    options.ValidationInterval = TimeSpan.FromMinutes(1));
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
builder.Services.AddApiTrafficLimits();
builder.Services.Configure<StoreSettings>(builder.Configuration.GetSection(StoreSettings.SectionName));

var app = builder.Build();

if (backupOperation)
{
    if (args[0] == "backup-db")
    {
        await using var scope = app.Services.CreateAsyncScope();
        DatabaseBackup.Create(scope.ServiceProvider.GetRequiredService<AccountsDbContext>(), args[1]);
        Console.WriteLine("Database backup created and verified.");
    }
    else
    {
        DatabaseBackup.Verify(args[1]);
        Console.WriteLine("Database backup verified.");
    }

    return;
}

if (seedDemoCatalog)
{
    if (!builder.Configuration.GetValue<bool>("DemoCatalog:Enabled"))
    {
        Console.Error.WriteLine("Enable demo data explicitly with DemoCatalog__Enabled=true.");
        Environment.ExitCode = 2;
        return;
    }

    await using var scope = app.Services.CreateAsyncScope();
    var inserted = await DemoCatalog.SeedAsync(scope.ServiceProvider.GetRequiredService<AccountsDbContext>());
    Console.WriteLine($"Demo products added: {inserted}");
    return;
}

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

if (!string.IsNullOrWhiteSpace(trustedProxy))
{
    app.UseForwardedHeaders();
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}
else
{
    app.UseExceptionHandler();
    app.UseHsts();
}

var operationalAlerts = app.Services.GetRequiredService<OperationalAlerts>();
app.Use(async (context, next) =>
{
    context.Response.OnStarting(() =>
    {
        context.Response.Headers["X-Request-ID"] = context.TraceIdentifier;
        return Task.CompletedTask;
    });
    context.Response.OnCompleted(() =>
    {
        if (context.Response.StatusCode >= 500)
        {
            app.Logger.LogWarning("Request {RequestId} at {Endpoint} returned HTTP {StatusCode}.",
                context.TraceIdentifier, context.GetEndpoint()?.DisplayName, context.Response.StatusCode);
            var route = (context.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText;
            operationalAlerts.Publish(new OperationalAlert("http-5xx", context.TraceIdentifier, route,
                context.Response.StatusCode, DateTimeOffset.UtcNow));
        }

        return Task.CompletedTask;
    });
    await next(context);
});

app.UseHttpsRedirection();
app.UseRouting();
app.UseAuthentication();
app.UseAuthorization();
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
    .RequireStaffPermission(StaffPermissions.SiteContent)
    .WithName("UpdateStoreSettings");
app.MapGet("/api/store/settings", StoreSettingsEndpoints.GetAsync)
    .WithName("GetStoreSettings");

app.MapGoogleAccounts();
app.MapPasswordRecovery();
app.MapCatalog();
app.MapCatalogContent();
app.MapCatalogSearch();
app.MapOrders();
app.MapCashPayment();
app.MapBasket();
app.MapAddresses();
app.MapPromotions();
app.MapBanners();
app.MapStaff();
app.MapAudit();
app.MapDashboard();
app.MapAnalytics();
app.MapSiteContent();
app.MapPcBuilds();
app.MapBenchmarks();
app.MapCustomerDevices();
app.MapDeviceModelImages();
app.MapRepairs();
app.Run();
