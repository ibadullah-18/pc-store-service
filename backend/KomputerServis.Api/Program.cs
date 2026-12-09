using KomputerServis.Api.Store;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();
builder.Services.Configure<StoreSettings>(builder.Configuration.GetSection(StoreSettings.SectionName));

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();
app.MapHealthChecks("/health");
app.MapGet("/api/store/settings", (IOptionsMonitor<StoreSettings> settings) => settings.CurrentValue)
    .WithName("GetStoreSettings");

app.Run();
